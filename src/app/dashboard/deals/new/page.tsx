import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { UploadForm } from "./upload";

export const metadata = { title: "Import deal" };

export default async function NewDealPage() {
  await requireCtx(["owner"]);
  return (
    <div className="max-w-xl">
      <PageHeader title="Import a deal" subtitle="Upload the weekly store list (.xlsx). You'll review every store and day before anything is published." />
      <div className="card p-6">
        <UploadForm />
        <ul className="mt-6 list-disc space-y-1 pl-5 text-xs text-slate-500">
          <li>Columns are recognized by name: Store #, Address, City, ST, ZIP, Co, Consultant/Supervisor, Phone, Email, Number of Walkers, day columns (e.g. &quot;Friday 11/27&quot;), Discount Message, REP.</li>
          <li>Deal dates are read from the sheet title or file name (e.g. &quot;NOVEMBER 23-29, 2026&quot;).</li>
          <li>Nothing is assumed: missing times, walker counts or liquidators are highlighted for you to fill in.</li>
        </ul>
      </div>
    </div>
  );
}
