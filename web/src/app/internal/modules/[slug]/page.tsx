import { DataPanel, EmptyState } from "../../../../components/data-panel";
import { QuickCreateForm } from "../../../../components/quick-create-form";
import { PortalShell } from "../../../../components/portal-shell";
import { requireProfile } from "../../../../lib/auth";
import { getModule } from "../../../../lib/modules-config";
import { query } from "../../../../lib/db";
import { notFound } from "next/navigation";

const roles = ["admin"] as const;

function itemLabel(title: string) {
  if (title.endsWith("ies")) return `${title.slice(0, -3)}y`;
  if (title.endsWith("sses") || title.endsWith("uses")) return title;
  if (title.endsWith("s") && !/(ss|us|is)$/i.test(title)) return title.slice(0, -1);
  return title;
}

export default async function ModulePage({ params }: { params: Promise<{ slug: string }> }) {
  const profile = await requireProfile(roles);
  const { slug } = await params;
  const mod = getModule(slug);
  if (!mod) notFound();
  const item = itemLabel(mod.title);

  let rows: Record<string, unknown>[] = [];
  try {
    rows = await query<Record<string, unknown>>(`SELECT * FROM ${mod.table} ORDER BY created_at DESC`);
  } catch {
    rows = await query<Record<string, unknown>>(`SELECT * FROM ${mod.table}`);
  }

  return (
    <PortalShell description={`Manage ${mod.title.toLowerCase()}.`} eyebrow="Internal operations / modules" highlights={[`Create and view ${mod.title.toLowerCase()} records.`]} profile={profile} title={mod.title}>
      <div className="space-y-6">
        <p className="text-sm text-[#66766a]">Add a new {item.toLowerCase()} here, then use the register below to review what is already recorded.</p>
        <DataPanel title={`Add ${item}`}>
          <QuickCreateForm endpoint={mod.endpoint} fields={mod.fields} title={`Add ${item}`} />
        </DataPanel>
        <DataPanel title={`${mod.title} register (${rows.length})`}>
          {rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#e8ede6] text-xs uppercase tracking-[0.16em] text-[#819083]">
                  <tr>{mod.columns.map((c) => <th className="pb-3 pr-4 font-bold" key={c}>{c}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-[#e8ede6]">
                  {rows.map((r) => (
                    <tr key={r.id != null ? String(r.id) : JSON.stringify(r)}>
                      {mod.columns.map((c) => <td className="py-3 pr-4" key={c}>{String(r[c] ?? "—")}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState message={`No ${mod.title.toLowerCase()} records yet. Add the first ${item.toLowerCase()} above.`} />}
        </DataPanel>
      </div>
    </PortalShell>
  );
}
