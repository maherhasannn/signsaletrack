import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/* Platform-wide (super-admin) queries. All cross-org; callers must be super-admins. */

const ATT_HOURS = sql.raw(
  `extract(epoch from (coalesce(a.adjusted_out_at, a.clock_out_at) - coalesce(a.adjusted_in_at, a.clock_in_at))) / 3600`,
);

export type OrgOverview = {
  id: string; name: string; slug: string; status: "active" | "suspended"; created_at: string;
  owners: string | null; regionals: number; assistants: number; liquidators: number;
  workers: number; pending_applicants: number; on_post: number; hours7: number; live_deals: number; deals: number;
};

export async function orgOverviews(): Promise<OrgOverview[]> {
  const r = await db.execute(sql`
    select o.id, o.name, o.slug, o.status, o.created_at,
      (select string_agg(m.name, ', ' order by m.name) from members m where m.org_id = o.id and m.role = 'owner' and not m.hidden) as owners,
      (select count(*)::int from members m where m.org_id = o.id and m.role = 'regional' and m.status <> 'disabled') as regionals,
      (select count(*)::int from members m where m.org_id = o.id and m.role = 'assistant' and m.status <> 'disabled') as assistants,
      (select count(*)::int from members m where m.org_id = o.id and m.role = 'liquidator' and m.status <> 'disabled') as liquidators,
      (select count(*)::int from workers w where w.org_id = o.id and w.status = 'active') as workers,
      (select count(*)::int from workers w where w.org_id = o.id and w.status = 'pending') as pending_applicants,
      (select count(*)::int from attendance a join deal_stores ds on ds.id = a.deal_store_id join deals d on d.id = ds.deal_id
         where d.org_id = o.id and a.clock_out_at is null and a.adjusted_out_at is null and a.status <> 'rejected' and a.clock_in_at > now() - interval '16 hours') as on_post,
      (select coalesce(sum(${ATT_HOURS}), 0)::float from attendance a join deal_stores ds on ds.id = a.deal_store_id join deals d on d.id = ds.deal_id
         where d.org_id = o.id and a.status = 'approved' and coalesce(a.adjusted_out_at, a.clock_out_at) is not null and a.clock_in_at > now() - interval '7 days') as hours7,
      (select count(*)::int from deals d where d.org_id = o.id and d.status = 'published' and current_date between d.start_date and d.end_date) as live_deals,
      (select count(*)::int from deals d where d.org_id = o.id and d.status <> 'draft') as deals
    from orgs o
    order by o.created_at
  `);
  return r.rows as OrgOverview[];
}

export type GroupStat = {
  id: string; name: string; email: string; phone: string | null; status: "invited" | "active" | "disabled";
  notify_prefs: Record<string, string>; workers: number; on_post: number; hours7: number;
  assigned30: number; noshow30: number; assistants: { id: string; name: string; status: string }[] | null;
  delegate_counts: { delegate: string | null; n: number }[] | null;
};

/** Regional-manager teams ("groups") in an org with stats. */
export async function groupStats(orgId: string, noShowMinutes: number): Promise<GroupStat[]> {
  const r = await db.execute(sql`
    with g as (
      select m.id, m.name, m.email, m.phone, m.status, m.notify_prefs from members m
      where m.org_id = ${orgId} and m.role = 'regional' and not m.hidden
    ), gw as (
      select wm.member_id, wm.worker_id, wm.delegate_member_id from worker_managers wm join g on g.id = wm.member_id
    )
    select g.*,
      (select count(*)::int from gw join workers w on w.id = gw.worker_id where gw.member_id = g.id and w.status = 'active') as workers,
      (select count(*)::int from attendance a where a.worker_id in (select worker_id from gw where member_id = g.id)
         and a.clock_out_at is null and a.adjusted_out_at is null and a.status <> 'rejected' and a.clock_in_at > now() - interval '16 hours') as on_post,
      (select coalesce(sum(${ATT_HOURS}), 0)::float from attendance a where a.worker_id in (select worker_id from gw where member_id = g.id)
         and a.status = 'approved' and coalesce(a.adjusted_out_at, a.clock_out_at) is not null and a.clock_in_at > now() - interval '7 days') as hours7,
      (select count(*)::int from slots s where s.worker_id in (select worker_id from gw where member_id = g.id)
         and s.starts_at between now() - interval '30 days' and now() - make_interval(mins => ${noShowMinutes})) as assigned30,
      (select count(*)::int from slots s left join attendance a on a.slot_id = s.id where s.worker_id in (select worker_id from gw where member_id = g.id)
         and s.starts_at between now() - interval '30 days' and now() - make_interval(mins => ${noShowMinutes}) and a.id is null) as noshow30,
      (select json_agg(json_build_object('id', a.id, 'name', a.name, 'status', a.status) order by a.name) from members a where a.parent_member_id = g.id and a.role = 'assistant') as assistants,
      (select json_agg(json_build_object('delegate', x.d, 'n', x.n)) from (select delegate_member_id as d, count(*)::int as n from gw where member_id = g.id group by delegate_member_id) x) as delegate_counts
    from g
    order by g.name
  `);
  return r.rows as GroupStat[];
}

export async function unassignedCount(orgId: string) {
  const r = await db.execute(sql`
    select count(*)::int as n from workers w where w.org_id = ${orgId} and w.status <> 'pending'
      and not exists (select 1 from worker_managers wm where wm.worker_id = w.id)
  `);
  return (r.rows[0] as { n: number }).n;
}

export type AdminWorkerRow = {
  id: string; name: string; phone: string | null; email: string | null; city: string | null; state: string | null;
  status: string; language: string; created_at: string; groups: string | null; shifts: number; hours30: number; last_shift: string | null;
};

/** Workers in an org, filtered by group ("all" | "unassigned" | regional member id). */
export async function adminWorkers(orgId: string, group: string, q: string, page: number, perPage = 100) {
  const term = `%${q.trim()}%`;
  const groupCond =
    group === "unassigned"
      ? sql`and not exists (select 1 from worker_managers wm where wm.worker_id = w.id)`
      : group !== "all"
        ? sql`and exists (select 1 from worker_managers wm where wm.worker_id = w.id and wm.member_id = ${group})`
        : sql``;
  const search = q.trim()
    ? sql`and (w.name ilike ${term} or w.phone ilike ${term} or w.email ilike ${term} or w.city ilike ${term} or w.state ilike ${term})`
    : sql``;
  const where = sql`w.org_id = ${orgId} and w.status <> 'pending' ${groupCond} ${search}`;
  const [count, rows] = await Promise.all([
    db.execute(sql`select count(*)::int as n from workers w where ${where}`),
    db.execute(sql`
      select w.id, w.name, w.phone, w.email, w.city, w.state, w.status, w.language, w.created_at,
        (select string_agg(m.name, ', ' order by m.name) from worker_managers wm join members m on m.id = wm.member_id where wm.worker_id = w.id) as groups,
        (select count(*)::int from attendance a where a.worker_id = w.id) as shifts,
        (select coalesce(sum(${ATT_HOURS}), 0)::float from attendance a where a.worker_id = w.id and a.status = 'approved'
           and coalesce(a.adjusted_out_at, a.clock_out_at) is not null and a.clock_in_at > now() - interval '30 days') as hours30,
        (select max(s.date)::text from slots s where s.worker_id = w.id) as last_shift
      from workers w where ${where}
      order by w.name
      limit ${perPage} offset ${(page - 1) * perPage}
    `),
  ]);
  return { total: (count.rows[0] as { n: number }).n, rows: rows.rows as AdminWorkerRow[] };
}
