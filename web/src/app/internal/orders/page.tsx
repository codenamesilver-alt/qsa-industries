import { DataPanel, EmptyState, MetricCard } from "../../../components/data-panel";
import { OrderActions } from "../../../components/order-actions";
import { PortalShell } from "../../../components/portal-shell";
import { requireProfile } from "../../../lib/auth";
import { getOrders } from "../../../lib/data";
import { formatDate, formatNumber, statusLabel, statusTone } from "../../../lib/format";

const roles = ["admin", "logistics"] as const;

export default async function DispatchQueuePage() {
  const profile = await requireProfile(roles);
  const orders = await getOrders();
  const ready = orders.filter((order) => order.status === "approved");
  const dispatched = orders.filter((order) => order.status === "dispatched");

  return (
    <PortalShell
      description="Review approved orders, record dispatch dates, and keep dealer status progression current."
      eyebrow="Internal operations / dispatch"
      highlights={[
        "Approved orders only: an order appears here once it clears approval",
        "Mark an order dispatched with a dispatch date",
        "Dispatched history with delivery dates and tracking notes",
      ]}
      profile={profile}
      title="Move product forward."
    >
      <section className="grid gap-3 sm:grid-cols-3" aria-label="Dispatch workflow">
        <div className="rounded-2xl border border-[#e8ede6] p-4">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#6f8c3b]">1 Review approved orders</p>
          <p className="mt-2 text-sm leading-6 text-[#718075]">Check the dealer, amount and PDF before moving the order.</p>
        </div>
        <div className="rounded-2xl border border-[#e8ede6] p-4">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#6f8c3b]">2 Mark dispatched</p>
          <p className="mt-2 text-sm leading-6 text-[#718075]">Record the dispatch in one primary action on the chosen order.</p>
        </div>
        <div className="rounded-2xl border border-[#e8ede6] p-4">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#6f8c3b]">3 Check history</p>
          <p className="mt-2 text-sm leading-6 text-[#718075]">Look up dispatched orders by date and tracking note.</p>
        </div>
      </section>
      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        <MetricCard detail="Approved and ready" label="Dispatch queue" value={String(ready.length).padStart(2, "0")} />
        <MetricCard detail="Visible dispatched orders" label="Dispatched" value={String(dispatched.length).padStart(2, "0")} />
      </section>
      <div className="mt-6">
        <DataPanel
          description="Queue: only approved orders appear here. Mark dispatched is the single primary action; PDF links stay secondary."
          title="Ready to dispatch"
        >
          {ready.length ? (
            <div className="space-y-4">
              {ready.map((order) => (
                <div className="rounded-2xl border border-[#e8ede6] p-5" key={order.id}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold">{order.dealer?.name ?? "Dealer"}</p>
                      <p className="mt-1 text-xs text-[#819083]">Created {formatDate(order.created_at)} · ₹{formatNumber(order.total_amount)}</p>
                    </div>
                    <span className={`rounded-full border px-3 py-1 text-xs font-bold ${statusTone(order.status)}`}>{statusLabel(order.status)}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-3 text-xs font-bold text-[#4f6254]">
                    <a
                      className="hover:text-[#15221b] hover:underline"
                      href={`/api/documents/sales-order/${order.id}`}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      View PDF
                    </a>
                    <a
                      className="hover:text-[#15221b] hover:underline"
                      href={`/api/documents/sales-order/${order.id}?download=1`}
                    >
                      Download PDF
                    </a>
                  </div>
                  <OrderActions orderId={order.id} role={profile.role} status={order.status} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="Nothing is waiting to be dispatched. Orders appear here after the approval step is complete." />
          )}
        </DataPanel>
      </div>
      <div className="mt-6">
        <DataPanel description="History: recent delivery records, dates and tracking notes." title="Dispatched history">
          {dispatched.length ? (
            <div className="divide-y divide-[#e8ede6]">
              {dispatched.map((order) => (
                <div className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0" key={order.id}>
                  <div>
                    <p className="font-semibold">{order.dealer?.name ?? "Dealer"}</p>
                    <p className="mt-1 text-xs text-[#819083]">Dispatch date {formatDate(order.dispatch_date)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-[#5d6b60]">{order.tracking_note ?? "No tracking note"}</p>
                    <div className="mt-2 flex flex-wrap justify-end gap-3 text-xs font-bold text-[#4f6254]">
                      <a
                        className="hover:text-[#15221b] hover:underline"
                        href={`/api/documents/sales-order/${order.id}`}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        View PDF
                      </a>
                      <a
                        className="hover:text-[#15221b] hover:underline"
                        href={`/api/documents/sales-order/${order.id}?download=1`}
                      >
                        Download PDF
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="No dispatched orders yet." />
          )}
        </DataPanel>
      </div>
    </PortalShell>
  );
}
