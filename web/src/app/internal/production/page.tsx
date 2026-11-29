import { DataPanel, EmptyState, MetricCard } from "../../../components/data-panel";
import { PortalShell } from "../../../components/portal-shell";
import { ProductionQcActions } from "../../../components/production-qc-actions";
import { ProductionRunForm } from "../../../components/production-run-form";
import { requireProfile } from "../../../lib/auth";
import { getProducts, getProductionRuns, getProductionSummary, getRawMaterials } from "../../../lib/data";
import { formatDate, formatNumber } from "../../../lib/format";

const roles = ["admin", "production_manager"] as const;

function StepHeading({ label, purpose }: { label: string; purpose: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-lg font-semibold tracking-[-0.03em] text-[#27312d]">{label}</h2>
      <p className="mt-1 text-sm text-[#718075]">{purpose}</p>
    </div>
  );
}

export default async function ProductionPage() {
  const profile = await requireProfile(roles);
  const [products, rawMaterials, summary, runs] = await Promise.all([
    getProducts(),
    getRawMaterials(),
    getProductionSummary(),
    getProductionRuns(),
  ]);
  const totalOutput = summary.reduce((sum, row) => sum + Number(row.total_output), 0);
  const totalRaw = summary.reduce((sum, row) => sum + Number(row.total_raw_material_input), 0);
  const averageYield = totalRaw ? totalOutput / totalRaw : 0;
  const hasSellableProduct = products.some((product) => product.is_sellable);

  return (
    <PortalShell
      description="Log continuous feed production, quality status, and raw-material consumption against live stock."
      eyebrow="Internal operations / production"
      highlights={[
        "Record a production run against live raw-material stock",
        "Log output quantity and the raw materials consumed for that run",
        "Yield report by run date and by product",
        "Update the QC status of a run, as admin or as the person who created it",
      ]}
      profile={profile}
      title="Make every batch count."
    >
      <section className="grid gap-4 sm:grid-cols-3">
        <MetricCard detail="Visible passed output groups" label="Output groups" value={String(summary.length).padStart(2, "0")} />
        <MetricCard detail="Finished goods produced" label="Total output" value={formatNumber(totalOutput)} />
        <MetricCard detail="Output divided by raw input" label="Average yield" value={averageYield ? averageYield.toFixed(3) : "—"} />
      </section>

      <section className="mt-8">
        <StepHeading label="1 Record the run" purpose="Log the finished output and the raw materials this run consumed." />
        <DataPanel description="Saving a run consumes raw materials; passed QC also creates finished-goods stock-in." title="Record production run">
          {hasSellableProduct ? (
            <ProductionRunForm products={products} rawMaterials={rawMaterials} />
          ) : (
            <EmptyState message="Add a sellable product first, then come back to record a production run." />
          )}
        </DataPanel>
      </section>

      <section className="mt-8">
        <StepHeading label="2 Check the yield" purpose="Compare output with raw input to see how the run converted." />
        <DataPanel description="Output, raw-material input, and yield by run date and product." title="Yield report">
          {summary.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#e8ede6] text-xs uppercase tracking-[0.16em] text-[#819083]">
                  <tr>
                    <th className="pb-3 pr-4 font-bold">Date / product</th>
                    <th className="pb-3 pr-4 font-bold">Output</th>
                    <th className="pb-3 pr-4 font-bold">Raw input</th>
                    <th className="pb-3 font-bold">Yield</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e8ede6]">
                  {summary.map((row) => (
                    <tr key={`${row.run_date}-${row.product_id}`}>
                      <td className="py-4 pr-4">
                        <p className="font-semibold">{row.product_name}</p>
                        <p className="mt-1 text-xs text-[#819083]">{formatDate(row.run_date)}</p>
                      </td>
                      <td className="py-4 pr-4 font-semibold">{formatNumber(row.total_output)}</td>
                      <td className="py-4 pr-4 text-[#5d6b60]">{formatNumber(row.total_raw_material_input)}</td>
                      <td className="py-4 font-semibold text-[#4e741d]">{row.yield_ratio ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState message="No production summary visible." />
          )}
        </DataPanel>
      </section>

      <section className="mt-8">
        <StepHeading label="3 Record the QC verdict" purpose="Decide pass or fail for a pending run here or on the Quality page." />
        <DataPanel description="Only admin or original run creator can update QC fields." title="Update QC status">
          <ProductionQcActions currentUserId={profile.id} role={profile.role} runs={runs} />
        </DataPanel>
      </section>
    </PortalShell>
  );
}
