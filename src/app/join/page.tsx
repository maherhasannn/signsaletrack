import { publicManagers } from "./actions";
import { JoinForm } from "./form";

export const metadata = { title: "Apply to work" };
export const dynamic = "force-dynamic";

export default async function JoinPage() {
  const managers = await publicManagers();
  return (
    <main className="mx-auto max-w-md px-4 py-8">
      <div className="mb-6 text-center text-2xl font-bold">Sign<span className="text-brand-600">Sale</span>Track</div>
      <JoinForm managers={managers} />
    </main>
  );
}
