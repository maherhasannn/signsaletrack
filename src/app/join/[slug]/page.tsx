import { notFound } from "next/navigation";
import { publicManagers, publicOrg } from "../actions";
import { JoinForm } from "../form";

export const metadata = { title: "Apply to work" };
export const dynamic = "force-dynamic";

export default async function JoinPage({ params }: PageProps<"/join/[slug]">) {
  const { slug } = await params;
  const org = await publicOrg(slug);
  if (!org) notFound();
  const managers = await publicManagers(org.id);
  return (
    <main className="mx-auto max-w-md px-4 py-8">
      <div className="mb-1 text-center text-2xl font-bold">Sign<span className="text-brand-600">Sale</span>Track</div>
      <div className="mb-6 text-center text-sm text-slate-500">{org.name}</div>
      <JoinForm managers={managers} orgSlug={org.slug} />
    </main>
  );
}
