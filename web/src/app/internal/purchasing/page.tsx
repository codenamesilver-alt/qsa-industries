import { EmptyState, MetricCard } from "../../../components/data-panel";
import { CollapsiblePanel, PanelStack } from "../../../components/panel-stack";
import { PortalShell } from "../../../components/portal-shell";
import { PurchaseOrderForm } from "../../../components/purchase-order-form";
import { PurchaseInvoiceForm } from "../../../components/purchase-invoice-form";
import { PurchaseOrderReceiveForm } from "../../../components/purchase-order-receive-form";
import { PurchaseOrderRegister } from "../../../components/purchasing-lists";
import { RecordPicker, type PickerItem } from "../../../components/record-picker";
import { requireProfile } from "../../../lib/auth";
import { getPurchaseOrders, getRawMaterialProducts } from "../../../lib/data";
import { formatDate, formatNumber, poTone, statusLabel } from "../../../lib/format";

// purchase_orders and purchase_order_lines are readable by admin, inventory,
// production and finance, but only admin and inventory_manager can write. The
// two RPCs that raise and receive a purchase order both refuse any other role, so
// the forms are gated here rather than left to fail on submit.
const readRoles = ["admin", "inventory_manager", "production_manager", "finance"] as const;

export default async function PurchasingPage() {
  const profile = await requireProfile(readRoles);
  const canWrite = profile.role === "admin" || profile.role === "inventory_manager";
  const [purchaseOrders, rawMaterials] = await Promise.all([getPurchaseOrders(), getRawMaterialProducts()]);

  const open = purchaseOrders.filter((order) => order.status !== "received" && order.status !== "cancelled");
  const awaitingReceipt = open.filter((order) => order.status === "ordered" || order.status === "partially_received");
  const committed = open.reduce((sum, order) => sum + Number(order.total_amount), 0);

  // One receipt form per waiting order used to be mounted all at once, which is where
  // the twenty-plus forms on this screen came from. Receiving is now one open order at
  // a time; the row carries the PO number, supplier, dates and status, which is
  // everything you need to decide which order to receive against.
  const receiptItems: PickerItem[] = awaitingReceipt.map((order) => ({
    id: order.id,
    summary: order.po_number,
    detail: `${order.supplier_name} · ordered ${formatDate(order.order_date)}${
      order.expected_date ? ` · expected ${formatDate(order.expected_date)}` : ""
    }`,
    tags: (
      <span className={`rounded-full border px-3 py-1 text-xs font-bold ${poTone(order.status)}`}>
        {statusLabel(order.status)}
      </span>
    ),
    tagText: `${statusLabel(order.status)} ${order.supplier_name}`,
    searchKeys: [
      order.po_number,
      order.supplier_name,
      order.supplier_gstin ?? "",
      statusLabel(order.status),
      formatNumber(order.total_amount),
    ],
    body: canWrite ? (
      <PurchaseOrderReceiveForm order={order} />
    ) : (
      <p className="text-sm text-[#718075]">Receipts are limited to inventory and admin.</p>
    ),
  }));

  return (
    <PortalShell
      description="Raise purchase orders against raw materials and receive stock against them, so production never has to guess what is on the way."
      eyebrow="Internal operations / purchasing"
      highlights={[
        "1 Create purchase order — choose raw materials, supplier and expected date",
        "2 Receive delivery — post a full or partial delivery into stock",
        "3 Add supplier bill — record the invoice with GST, linked to a PO where relevant",
        "4 Review orders — see every PO and what has arrived against it",
      ]}
      profile={profile}
      title="Buy what production will ask for."
    >
      <section className="grid gap-4 sm:grid-cols-3">
        <MetricCard detail="Raised and not yet complete" label="Open orders" value={String(open.length).padStart(2, "0")} />
        <MetricCard detail="Ordered or partly received" label="Awaiting receipt" value={String(awaitingReceipt.length).padStart(2, "0")} />
        <MetricCard detail="Value of open orders" label="Committed" value={`₹${formatNumber(committed)}`} />
      </section>

      {!canWrite ? (
        <div className="mt-6 rounded-2xl border border-[#d6e1ce] bg-[#f5f7f2] p-4 text-sm leading-6 text-[#5d6b60]">
          <p className="font-semibold text-[#15221b]">Read-only view</p>
          <p className="mt-1">
            Creating purchase orders, receiving delivery and adding supplier bills are limited to admin and inventory
            manager. Your role can review all four steps and their outputs, but the write forms are not available here.
          </p>
        </div>
      ) : null}

      <div className="mt-6 space-y-6">
        <PanelStack defaultOpenId="receive">
          {canWrite ? (
            <CollapsiblePanel
              description="Raw materials only, with supplier and expected date."
              id="raise"
              title="1 Create purchase order"
            >
              {rawMaterials.length ? (
                <PurchaseOrderForm products={rawMaterials} />
              ) : (
                <EmptyState message="No active raw materials are set up to buy." />
              )}
            </CollapsiblePanel>
          ) : (
            <CollapsiblePanel
              description="Raw materials only, with supplier and expected date."
              id="raise"
              title="1 Create purchase order"
            >
              <p className="text-sm text-[#718075]">
                Creating purchase orders is limited to admin and inventory manager. This page is read-only for your role.
              </p>
            </CollapsiblePanel>
          )}

          <CollapsiblePanel
            description="Post into stock, full or part, for one order at a time. Search, then open the order you are receiving against."
            id="receive"
            summary={`${awaitingReceipt.length} waiting`}
            title="2 Receive delivery"
          >
            <RecordPicker
              collapseAfter={15}
              emptyMessage="No purchase orders are waiting to be received."
              items={receiptItems}
              noMatchMessage="No purchase order matches that. Try a PO number or a supplier."
              placeholder="Search by PO number or supplier"
              searchLabel="Search purchase orders awaiting receipt"
            />
          </CollapsiblePanel>

          <CollapsiblePanel
            description="Taxable amount, GST and total, linked to a PO where relevant."
            id="invoice"
            title="3 Add supplier bill"
          >
            {canWrite ? (
              <PurchaseInvoiceForm pos={purchaseOrders.map((p) => ({ id: p.id, po_number: p.po_number }))} products={rawMaterials} />
            ) : (
              <p className="text-sm text-[#718075]">Adding supplier bills is limited to admin and inventory manager.</p>
            )}
          </CollapsiblePanel>

          <CollapsiblePanel
            description="Every raised order and how much of it has arrived."
            id="register"
            summary={`${purchaseOrders.length} orders`}
            title="4 Review orders"
          >
            <PurchaseOrderRegister rows={purchaseOrders} />
          </CollapsiblePanel>
        </PanelStack>
      </div>
    </PortalShell>
  );
}
