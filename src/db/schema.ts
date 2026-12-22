import {
  pgTable,
  pgEnum,
  text,
  timestamp,
  boolean,
  uuid,
  integer,
  doublePrecision,
  date,
  jsonb,
  bigserial,
  uniqueIndex,
  index,
  primaryKey,
} from "drizzle-orm/pg-core";

/* ───────────────────────── Auth (Better Auth core tables) ───────────────────────── */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ───────────────────────── Organization & members ───────────────────────── */

export type OrgSettings = {
  noShowMinutes: number; // minutes after shift start → no-show
  longShiftHours: number; // hours after shift start with no clock-out → flag
  geofenceMeters: number;
  pingIntervalMinutes: number;
  liquidatorHistoryDays: number;
  shiftRulesEn: string;
  shiftRulesEs: string;
  canadaConsentEn: string;
  canadaConsentEs: string;
  smsEnabled: boolean;
  /** Recently used "Send to finance" addresses (most recent first). */
  financeRecipients?: string[];
};

export const orgStatus = pgEnum("org_status", ["active", "suspended"]);

export const orgs = pgTable("orgs", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** URL-safe identifier, e.g. for the public /join/<slug> link. */
  slug: text("slug").notNull().unique(),
  status: orgStatus("status").notNull().default("active"),
  settings: jsonb("settings").$type<OrgSettings>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const memberRole = pgEnum("member_role", ["owner", "regional", "assistant", "liquidator"]);
export const memberStatus = pgEnum("member_status", ["invited", "active", "disabled"]);

export type NotifyChannel = "email" | "sms" | "none";
export type NotifyEvent =
  | "checkin_submitted"
  | "checkin_approved"
  | "checkin_rejected"
  | "clock_out"
  | "no_show"
  | "long_shift"
  | "flagged";
export type NotifyPrefs = Partial<Record<NotifyEvent, NotifyChannel>>;

export const members = pgTable(
  "members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    email: text("email").notNull(), // lower-cased; the approved email
    name: text("name").notNull(),
    phone: text("phone"),
    role: memberRole("role").notNull(),
    status: memberStatus("status").notNull().default("invited"),
    // assistant → their regional manager
    parentMemberId: uuid("parent_member_id"),
    // liquidator contact → company
    liquidatorCompanyId: uuid("liquidator_company_id"),
    inviteTokenHash: text("invite_token_hash"),
    invitedByMemberId: uuid("invited_by_member_id"),
    notifyPrefs: jsonb("notify_prefs").$type<NotifyPrefs>().notNull().default({}),
    /** Platform super-admin access membership: hidden from team lists, pickers and alerts. */
    hidden: boolean("hidden").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("members_org_email").on(t.orgId, t.email),
    index("members_user").on(t.userId),
    index("members_parent").on(t.parentMemberId),
  ],
);

/** Spreadsheet REP values ("DP", "LUKE", "P DUNK") → member. Owner-editable. */
export const repAliases = pgTable(
  "rep_aliases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    alias: text("alias").notNull(), // normalized upper-case
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("rep_alias_org_alias").on(t.orgId, t.alias)],
);

export const liquidatorCompanies = pgTable(
  "liquidator_companies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    code: text("code").notNull(), // GA, GB, SB360
    name: text("name").notNull(),
  },
  (t) => [uniqueIndex("liq_company_org_code").on(t.orgId, t.code)],
);

/* ───────────────────────── Stores, deals, slots ───────────────────────── */

export const stores = pgTable(
  "stores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    brand: text("brand").notNull(),
    storeNumber: text("store_number").notNull(),
    locationName: text("location_name"),
    address: text("address").notNull(),
    city: text("city").notNull(),
    state: text("state").notNull(),
    zip: text("zip"),
    country: text("country").notNull().default("US"),
    timezone: text("timezone").notNull(),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    geocodedAt: timestamp("geocoded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("stores_org_brand_number").on(t.orgId, t.brand, t.storeNumber)],
);

export const dealStatus = pgEnum("deal_status", ["draft", "published", "archived"]);

export const deals = pgTable(
  "deals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    brand: text("brand").notNull(),
    startDate: date("start_date"),
    endDate: date("end_date"),
    status: dealStatus("status").notNull().default("draft"),
    sourceFileName: text("source_file_name"),
    /** Draft import grid edited on the preview screen; cleared on publish. */
    draft: jsonb("draft"),
    createdByMemberId: uuid("created_by_member_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (t) => [index("deals_org_status").on(t.orgId, t.status)],
);

export const dealStores = pgTable(
  "deal_stores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    dealId: uuid("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id),
    liquidatorCompanyId: uuid("liquidator_company_id").references(() => liquidatorCompanies.id),
    /** Consultant (view-only) who may see this store. */
    liquidatorMemberId: uuid("liquidator_member_id").references(() => members.id, {
      onDelete: "set null",
    }),
    consultantName: text("consultant_name"),
    consultantEmail: text("consultant_email"),
    consultantPhone: text("consultant_phone"),
    repRaw: text("rep_raw"),
    /** Regional manager responsible (resolved from REP alias). */
    repMemberId: uuid("rep_member_id").references(() => members.id, { onDelete: "set null" }),
    /** Optional assistant the RM delegated approvals for this store to. */
    approverMemberId: uuid("approver_member_id").references(() => members.id, {
      onDelete: "set null",
    }),
    discountMessage: text("discount_message"),
    banner: text("banner"),
    notes: text("notes"),
  },
  (t) => [
    uniqueIndex("deal_stores_deal_store").on(t.dealId, t.storeId),
    index("deal_stores_rep").on(t.repMemberId),
    index("deal_stores_liq").on(t.liquidatorMemberId),
  ],
);

export const slots = pgTable(
  "slots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    dealStoreId: uuid("deal_store_id")
      .notNull()
      .references(() => dealStores.id, { onDelete: "cascade" }),
    date: date("date").notNull(), // store-local date
    startTime: text("start_time").notNull(), // "11:00" store-local
    endTime: text("end_time").notNull(), // "16:00"
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    position: integer("position").notNull(), // 1..walkers
    workerId: uuid("worker_id").references(() => workers.id, { onDelete: "set null" }),
    assignedByMemberId: uuid("assigned_by_member_id"),
    noShowAt: timestamp("no_show_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("slots_unique").on(t.dealStoreId, t.date, t.position),
    index("slots_worker").on(t.workerId),
    index("slots_starts").on(t.startsAt),
  ],
);

/* ───────────────────────── Workers ───────────────────────── */

export const workerStatus = pgEnum("worker_status", ["pending", "active", "blocked"]);

export const workers = pgTable(
  "workers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => orgs.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone"), // E.164
    email: text("email"),
    city: text("city"),
    state: text("state"),
    country: text("country").default("US"),
    language: text("language").notNull().default("en"), // en | es
    status: workerStatus("status").notNull().default("active"),
    source: text("source").notNull().default("manual"), // manual | self
    requestedManagerMemberId: uuid("requested_manager_member_id"),
    firstShiftStoreId: uuid("first_shift_store_id").references(() => stores.id),
    smsConsentAt: timestamp("sms_consent_at", { withTimezone: true }),
    notes: text("notes"),
    createdByMemberId: uuid("created_by_member_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("workers_org").on(t.orgId),
    index("workers_phone").on(t.orgId, t.phone),
    index("workers_email").on(t.orgId, t.email),
  ],
);

/** Which regional managers have this worker in their database, and optional assistant delegate. */
export const workerManagers = pgTable(
  "worker_managers",
  {
    workerId: uuid("worker_id")
      .notNull()
      .references(() => workers.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    delegateMemberId: uuid("delegate_member_id").references(() => members.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.workerId, t.memberId] }), index("wm_member").on(t.memberId)],
);

/** One personal link per worker per deal (deal week). Only the hash is stored. */
export const workerLinks = pgTable(
  "worker_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workerId: uuid("worker_id")
      .notNull()
      .references(() => workers.id, { onDelete: "cascade" }),
    dealId: uuid("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
    sendCount: integer("send_count").notNull().default(0),
    rulesAcceptedAt: timestamp("rules_accepted_at", { withTimezone: true }),
    /** Walker ticked the locked private-contractor acknowledgment. */
    contractorAckAt: timestamp("contractor_ack_at", { withTimezone: true }),
    consentAt: timestamp("consent_at", { withTimezone: true }),
  },
  (t) => [index("worker_links_worker_deal").on(t.workerId, t.dealId)],
);

/* ───────────────────────── Attendance ───────────────────────── */

export const approvalStatus = pgEnum("approval_status", ["pending", "approved", "rejected"]);
export type AttendanceFlag = "no_gps" | "far" | "missed_ping" | "long_shift" | "late";

export const attendance = pgTable(
  "attendance",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slotId: uuid("slot_id")
      .notNull()
      .unique()
      .references(() => slots.id, { onDelete: "cascade" }),
    workerId: uuid("worker_id")
      .notNull()
      .references(() => workers.id),
    dealStoreId: uuid("deal_store_id")
      .notNull()
      .references(() => dealStores.id, { onDelete: "cascade" }),
    attempt: integer("attempt").notNull().default(1),
    status: approvalStatus("status").notNull().default("pending"),
    nameEntered: text("name_entered").notNull(),
    clockInAt: timestamp("clock_in_at", { withTimezone: true }).notNull(),
    clockOutAt: timestamp("clock_out_at", { withTimezone: true }),
    adjustedInAt: timestamp("adjusted_in_at", { withTimezone: true }),
    adjustedOutAt: timestamp("adjusted_out_at", { withTimezone: true }),
    adjustReason: text("adjust_reason"),
    adjustedByMemberId: uuid("adjusted_by_member_id"),
    reviewedByMemberId: uuid("reviewed_by_member_id"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectReason: text("reject_reason"),
    checkinLat: doublePrecision("checkin_lat"),
    checkinLng: doublePrecision("checkin_lng"),
    checkinAccuracy: doublePrecision("checkin_accuracy"),
    checkinDistanceM: doublePrecision("checkin_distance_m"),
    clockoutLat: doublePrecision("clockout_lat"),
    clockoutLng: doublePrecision("clockout_lng"),
    clockoutAccuracy: doublePrecision("clockout_accuracy"),
    clockoutDistanceM: doublePrecision("clockout_distance_m"),
    flags: text("flags").array().$type<AttendanceFlag[]>().notNull().default([]),
    lastPingAt: timestamp("last_ping_at", { withTimezone: true }),
    longShiftAlertedAt: timestamp("long_shift_alerted_at", { withTimezone: true }),
    locationPurgedAt: timestamp("location_purged_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("attendance_worker").on(t.workerId),
    index("attendance_deal_store").on(t.dealStoreId),
    index("attendance_status").on(t.status),
    index("attendance_clock_in").on(t.clockInAt),
  ],
);

export const photoKind = pgEnum("photo_kind", ["signin_sheet", "signs", "signout_sheet"]);

export const photos = pgTable(
  "photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    attendanceId: uuid("attendance_id")
      .notNull()
      .references(() => attendance.id, { onDelete: "cascade" }),
    attempt: integer("attempt").notNull().default(1),
    kind: photoKind("kind").notNull(),
    blobPath: text("blob_path"), // null once purged
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    accuracy: doublePrecision("accuracy"),
    distanceM: doublePrecision("distance_m"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    purgedAt: timestamp("purged_at", { withTimezone: true }),
  },
  (t) => [index("photos_attendance").on(t.attendanceId), index("photos_created").on(t.createdAt)],
);

export const pings = pgTable(
  "pings",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    attendanceId: uuid("attendance_id")
      .notNull()
      .references(() => attendance.id, { onDelete: "cascade" }),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    accuracy: doublePrecision("accuracy"),
    distanceM: doublePrecision("distance_m"),
  },
  (t) => [index("pings_attendance").on(t.attendanceId), index("pings_at").on(t.at)],
);

/* ───────────────────────── Notifications & audit ───────────────────────── */

export const notificationLog = pgTable(
  "notification_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    orgId: uuid("org_id").notNull(),
    channel: text("channel").notNull(), // email | sms
    to: text("to").notNull(),
    event: text("event").notNull(),
    subject: text("subject"),
    body: text("body").notNull(),
    status: text("status").notNull(), // sent | delivered | failed | skipped | received
    error: text("error"),
    /** Provider message id (Surge msg_...), used to match delivery webhooks. */
    providerId: text("provider_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notif_org_created").on(t.orgId, t.createdAt), index("notif_provider_id").on(t.providerId)],
);

/** Phone numbers that replied STOP. Global (one sending number serves every org). */
export const smsOptOuts = pgTable("sms_opt_outs", {
  phone: text("phone").primaryKey(), // E.164
  optedOutAt: timestamp("opted_out_at", { withTimezone: true }).notNull().defaultNow(),
  source: text("source").notNull().default("stop"), // stop | api_error
});

export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    orgId: uuid("org_id").notNull(),
    actorMemberId: uuid("actor_member_id"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    data: jsonb("data"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_org_created").on(t.orgId, t.createdAt), index("audit_entity").on(t.entityType, t.entityId)],
);
