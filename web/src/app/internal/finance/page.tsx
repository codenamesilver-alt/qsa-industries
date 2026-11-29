import Link from "next/link";
import { MetricCard } from "../../../components/data-panel";
import { DealerCreditForm } from "../../../components/dealer-credit-form";
import { DealerPaymentForm, PaymentForm } from "../../../components/finance-actions";
import {
  DealerExposureBars,
  ExpenseRegister,
  ExpenseTotalsTable,
  InvoiceAgeingTable,
  InvoiceQueue,
  PaymentRegister,
} from "../../../components/finance-lists";
import { ExpenseForm, ExpenseHeadManager } from "../../../components/expense-actions";
import { FinanceSettingsForm } from "../../../components/finance-settings-form";
import { ManualInvoiceForm } from "../../../components/manual-invoice-form";
import { CollapsiblePanel, PanelStack } from "../../../components/panel-stack";
import { PortalShell } from "../../../components/portal-shell";
import { RecordPicker, type PickerItem } from "../../../components/record-picker";
import { requireProfile } from "../../../lib/auth";
import {
  getDealerExposure,
  getDealerInvoiceAgeing,
  getDealerLedger,
  getExpenseHeads,
  getExpenseLedger,
  getExpenseTotals,
  getFinanceSettings,
  getInvoices,
  getOrders,
  getPayments,
  getDealers,
  getSalesReps,
} from "../../../lib/data";
import { formatDate, formatNumber } from "../../../lib/format";

const roles = ["admin", "finance"] as const;

// Two halves of the same page, because the lists are not all the same shape.
//
// Anything with a form or a set of controls behind it is a RecordPicker: one line per
// record, one record open at a time. That is the invoice register, the dealer account
// payments and the dealer credit editor. Between them these used to mount one
// PaymentForm, one DealerPaymentForm and one DealerCreditForm per record on a single
// screen, which is where most of the 20,000-pixel height came from.
//
// Anything read-mostly is a RecordFilter inside a client component, which searches in
// the browser without turning the row into a disclosure: the invoice queue, the credit
// exposure bars, the ageing table and the payment register.
export default async function FinancePage() {
  const profile = await requireProfile(roles);
  const isAdmin = profile.role === "admin";
  const [orders, invoices, payments, ledger, exposure, ageing, settings, dealers, expenseHeads, expenseLedger, expenseTotals] =
    await Promise.all([
      getOrders(),
      getInvoices(),
      getPayments(),
      getDealerLedger(),
      getDealerExposure(),
      getDealerInvoiceAgeing(),
      getFinanceSettings(),
      getDealers(),
      getExpenseHeads(),
      getExpenseLedger(),
      getExpenseTotals(),
    ]);
  // private.can_view_user returns true for an admin and only self for everyone
  // else, so the rep picker is read here rather than letting the query fail for
  // finance, who can manage commercial columns but never reassign a rep.
  const salesReps = isAdmin ? await getSalesReps() : [];
  const invoiceQueue = orders.filter((order) => order.status === "dispatched");
  const ledgerByInvoice = new Map(ledger.map((row) => [row.invoice_id, row]));
  const invoicedTotal = invoices.reduce((sum, invoice) => sum + Number(invoice.total_amount), 0);
  const paidTotal = payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const outstanding = ledger.reduce((sum, row) => sum + Number(row.outstanding_amount), 0);
  // Net of voids, matching public.expense_ledger's own arithmetic rather than
  // re-deriving it here: the view is the single place that decides what a void is worth,
  // and a card that disagreed with it would be a worse bug than a duplicate calculation.
  const expenseGross = expenseLedger.reduce((sum, row) => sum + Number(row.amount), 0);
  const expenseNet = expenseLedger.reduce((sum, row) => sum + Number(row.net_amount), 0);
  const expenseVoided = expenseLedger.filter((row) => row.is_void).length;

  const accountPaymentItems: PickerItem[] = exposure.map((row) => ({
    id: row.dealer_id,
    summary: row.dealer_name,
    detail: `Available credit ₹${formatNumber(row.available_credit)}`,
    tags: <ExposurePill creditLimit={row.credit_limit} exposure={row.exposure} />,
    tagText: exposureLabel(row.credit_limit, row.exposure),
    searchKeys: [row.dealer_name, formatNumber(row.exposure), formatNumber(row.available_credit)],
    body: <DealerPaymentForm dealerId={row.dealer_id} />,
  }));

  const invoiceItems: PickerItem[] = invoices.map((invoice) => {
    const invoiceLedger = ledgerByInvoice.get(invoice.id);
    const invoiceOutstanding = Number(invoiceLedger?.outstanding_amount ?? invoice.total_amount);
    return {
      id: invoice.id,
      summary: invoice.invoice_number,
      detail: `${invoice.dealer?.name ?? "Dealer"} · ${formatDate(invoice.invoice_date)} · ₹${formatNumber(invoice.total_amount)}`,
      tags: invoiceOutstanding > 0 ? <OutstandingPill amount={invoiceOutstanding} /> : null,
      tagText: invoiceOutstanding > 0 ? `outstanding ₹${formatNumber(invoiceOutstanding)}` : "paid in full",
      searchKeys: [
        invoice.invoice_number,
        invoice.dealer?.name ?? "",
        formatDate(invoice.invoice_date),
        formatNumber(invoice.total_amount),
        formatNumber(invoiceOutstanding),
      ],
      body: (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-4">
              <Link
                className="inline-flex items-center rounded-full border border-[#d6e1ce] bg-white px-4 py-2 text-xs font-bold text-[#4f6254] transition hover:border-[#9db56a] hover:text-[#15221b]"
                href={`/internal/finance/invoices/${invoice.id}`}
              >
                View document
              </Link>
              <span className="flex flex-wrap gap-3 text-xs font-bold text-[#4f6254]">
                <Link
                  className="hover:text-[#15221b] hover:underline"
                  href={`/api/documents/invoice/${invoice.id}`}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  View PDF
                </Link>
                <Link
                  className="hover:text-[#15221b] hover:underline"
                  href={`/api/documents/invoice/${invoice.id}?download=1`}
                >
                  Download PDF
                </Link>
              </span>
            </div>
            <PaymentForm invoiceId={invoice.id} />
          </>
        ),
    };
  });

  const dealerCreditItems: PickerItem[] = dealers.map((dealer) => ({
    id: dealer.id,
    summary: dealer.name,
    detail: [dealer.city ?? null, dealer.state, dealer.region ? `${dealer.region} region` : "no region"]
      .filter(Boolean)
      .join(", "),
    tags: <StatusPill status={dealer.status} />,
    tagText: dealer.status,
    searchKeys: [dealer.name, dealer.city ?? "", dealer.state ?? "", dealer.region ?? "", dealer.email ?? "", dealer.phone ?? ""],
    body: (
      <DealerCreditForm
        canAssignRep={isAdmin}
        canManageCommercial
        dealer={dealer}
        salesReps={salesReps}
      />
    ),
  }));

  return (
    <PortalShell
      description="Generate GST invoices, record partial payments, and monitor dealer credit exposure against open orders and invoice balances."
      eyebrow="Internal operations / finance"
      highlights={[
        "Generate GST invoices against delivered orders",
        "Record an invoice payment or a dealer account payment, partial amounts supported",
        "Record expenses against a head catalogue, with an optional tax split",
        "Append-only expense register — corrections are voids with a reason, never edits",
        "Expense totals by head, net of written-off entries",
        "Invoice register with each invoice, its status and the amount still outstanding",
        "Invoice ageing by bucket, and credit exposure ranked by dealer",
        "Ageing and credit settings that drive the finance calculations",
        "Dealer credit limits and regions, editable in place",
        "Payment register across invoice and account payments",
      ]}
      profile={profile}
      title="Know where every rupee stands."
    >
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard detail="Ready for manual invoicing" label="Dispatch queue" value={String(invoiceQueue.length).padStart(2, "0")} />
        <MetricCard detail="Issued invoice value" label="Invoiced" value={`₹${formatNumber(invoicedTotal)}`} />
        <MetricCard detail="All recorded receipts" label="Payments" value={`₹${formatNumber(paidTotal)}`} />
        <MetricCard detail="Invoice value less allocated receipts" label="Outstanding" value={`₹${formatNumber(outstanding)}`} />
        <MetricCard
          detail={expenseVoided > 0 ? `Net of ${expenseVoided} written off` : "Nothing written off yet"}
          label="Expense spend"
          value={`₹${formatNumber(expenseNet)}`}
        />
        <MetricCard detail="Recorded, before voids" label="Expense entries" value={String(expenseLedger.length).padStart(2, "0")} />
      </section>

      <div className="mt-6 flex justify-end">
        <Link
          className="rounded-2xl border border-[#d6e1ce] bg-white px-4 py-3 text-sm font-bold text-[#4f6254] hover:border-[#9db56a]"
          href="/api/tally/export"
        >
          Download Tally CSV
        </Link>
      </div>

      <div className="mt-6 space-y-6">
        <PanelStack defaultOpenId="register">
          <FinanceGroup
            description="Create an invoice, collect against it, and find dispatched orders still waiting."
            id="invoice"
            title="Invoice and collect"
          >
            <CollapsiblePanel
              description="Create an invoice for an existing dealer, with taxable amount, GST and total. Not tied to an order."
              id="manual-invoice"
              title="Create invoice"
              helpGuide="29-manual-invoices"
            >
              <ManualInvoiceForm dealers={dealers} />
            </CollapsiblePanel>

            <CollapsiblePanel
              description="Record a payment against an invoice. Partial payments remain supported. Search by invoice number or dealer, then open the invoice you mean."
              id="register"
              summary={`${invoices.length} invoices`}
              title="Invoices — record a payment"
            >
              <RecordPicker
                collapseAfter={15}
                emptyMessage="No invoices have been generated."
                items={invoiceItems}
                noMatchMessage="No invoice matches that. Try an invoice number or a dealer name."
                placeholder="Search by invoice number, dealer or amount"
                searchLabel="Search the invoice register"
              />
            </CollapsiblePanel>

            <CollapsiblePanel
              description="Dispatched orders waiting to be invoiced. Invoice creation is manual and sequential."
              id="queue"
              summary={`${invoiceQueue.length} waiting`}
              title="Orders ready to invoice"
            >
              <InvoiceQueue orders={invoiceQueue} />
            </CollapsiblePanel>
          </FinanceGroup>

          <FinanceGroup
            description="Record, classify and review money that left the bank."
            id="payout"
            title="Pay out"
          >
            <CollapsiblePanel
              description="What money left the bank, and under which head? A recorded expense is final — there is no edit, so a correction means voiding with a reason and filing again, which keeps the original visible instead of leaving a gap."
              id="expense-entry"
              summary={`${expenseHeads.filter((row) => row.is_active).length} active heads`}
              title="Record an expense"
            >
              <ExpenseForm heads={expenseHeads} />
            </CollapsiblePanel>

            <CollapsiblePanel
              description="What can an expense be filed under, and which heads are still active? Finance maintains this too — an officer who cannot name a head files rent under Miscellaneous, and a Miscellaneous bucket is how a register stops being readable by December. Retiring a head takes it out of the picker and leaves everything already filed under it alone."
              id="expense-heads"
              summary={`${expenseHeads.length} heads`}
              title="Expense heads"
            >
              <ExpenseHeadManager heads={expenseHeads} />
            </CollapsiblePanel>

            <CollapsiblePanel
              description="Which expenses were recorded, and were any voided rather than silently edited? Every expense recorded, newest first. Voided rows stay in place struck through, because the first question after spotting a duplicate is whether it was paid twice, and a register that quietly drops what it retracted cannot answer that."
              id="expense-register"
              summary={`${expenseLedger.length} entries`}
              title="Expense register"
            >
              <ExpenseRegister rows={expenseLedger} />
            </CollapsiblePanel>

            <CollapsiblePanel
              description="How much was spent under each head, net of voids? A head with nothing filed under it still appears — it is still a head somebody is about to use."
              id="expense-totals"
              summary={`₹${formatNumber(expenseGross)} gross`}
              title="Expense totals by head"
            >
              <ExpenseTotalsTable rows={expenseTotals} />
            </CollapsiblePanel>
          </FinanceGroup>

          <FinanceGroup
            description="See who owes what, how long it has been due, and where credit is close to its limit."
            id="credit"
            title="Watch credit"
          >
            <CollapsiblePanel
              description="Which dealer needs an advance receipt for later invoice allocation or account credit?"
              id="account-payments"
              summary={`${exposure.length} dealers`}
              title="Dealer account payments"
            >
              <RecordPicker
                collapseAfter={15}
                emptyMessage="No dealer accounts visible."
                items={accountPaymentItems}
                noMatchMessage="No dealer matches that. Try a dealer name or an available credit figure."
                placeholder="Search dealers to record an account payment"
                searchLabel="Search dealers for an account payment"
              />
            </CollapsiblePanel>

            <CollapsiblePanel
              description="Which invoices have passed their grace period and by how long? Buckets are driven by the grace period and thresholds set in the settings section."
              id="ageing"
              summary={`${ageing.length} dealers`}
              title="Invoice ageing"
            >
              <InvoiceAgeingTable rows={ageing} />
            </CollapsiblePanel>

            <CollapsiblePanel
              description="What receipts have arrived, by dealer and invoice, newest first?"
              id="payments"
              summary={`${payments.length} receipts`}
              title="Payment register"
            >
              <PaymentRegister payments={payments} />
            </CollapsiblePanel>

            <CollapsiblePanel
              description={
                isAdmin
                  ? "What credit limit, region and commercial terms does each dealer have? You can change commercial columns and reassign the sales rep."
                  : "What credit limit, region and commercial terms does each dealer have? You can change commercial columns. Reassigning a sales rep is an admin-only decision."
              }
              id="dealer-credit"
              summary={`${dealers.length} dealers`}
              title="Dealer credit and region"
            >
              <RecordPicker
                collapseAfter={15}
                emptyMessage="No dealer accounts are visible."
                items={dealerCreditItems}
                noMatchMessage="No dealer matches that. Try a dealer name, city, region or phone."
                placeholder="Search dealers to edit credit or region"
                searchLabel="Search dealers for credit or region"
              />
            </CollapsiblePanel>

            <CollapsiblePanel
              description="Which dealers are near or over their credit limit? Open orders plus unpaid invoice balances within role scope."
              id="exposure"
              summary={`${exposure.length} dealers`}
              title="Dealer credit exposure"
            >
              <DealerExposureBars rows={exposure} />
            </CollapsiblePanel>
          </FinanceGroup>

          <FinanceGroup
            description="Ageing and credit rules that the figures above use."
            id="settings-group"
            title="Settings"
          >
            <CollapsiblePanel
              description="Ageing thresholds and whether credit exposure counts invoices that are not yet due. Everything else on this screen ages by these numbers."
              id="settings"
              title="Ageing and credit settings"
            >
              <FinanceSettingsForm settings={settings} />
            </CollapsiblePanel>
          </FinanceGroup>
        </PanelStack>
      </div>
    </PortalShell>
  );
}

function FinanceGroup({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const headingId = `finance-group-${id}`;
  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div className="px-1 sm:px-2">
        <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-[#4f6254]" id={headingId}>
          {title}
        </h2>
        <p className="mt-1 text-sm text-[#718075]">{description}</p>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function exposureLabel(creditLimit: number | string, exposure: number | string) {
  const limit = Number(creditLimit) || 0;
  const used = Number(exposure) || 0;
  if (limit <= 0) return "no limit set";
  const share = Math.round((used / limit) * 100);
  if (share >= 100) return "over limit";
  if (share >= 75) return "near limit";
  return "within limit";
}

function ExposurePill({ creditLimit, exposure }: { creditLimit: number | string; exposure: number | string }) {
  const label = exposureLabel(creditLimit, exposure);
  const tone =
    label === "over limit"
      ? "border-[#f2b8ad] bg-[#fff0ed] text-[#a33a2b]"
      : label === "near limit"
        ? "border-[#f0d79a] bg-[#fff7df] text-[#8b6412]"
        : "border-[#b9d98a] bg-[#eff8df] text-[#4e741d]";

  return <span className={`rounded-full border px-3 py-1 text-xs font-bold ${tone}`}>{label}</span>;
}

function OutstandingPill({ amount }: { amount: number }) {
  return (
    <span className="rounded-full border border-[#f0d79a] bg-[#fff7df] px-3 py-1 text-xs font-bold text-[#8b6412]">
      ₹{formatNumber(amount)} due
    </span>
  );
}

function StatusPill({ status }: { status: string }) {
  const active = status === "active";
  return (
    <span
      className={`rounded-full border px-3 py-1 text-xs font-bold ${
        active
          ? "border-[#b9d98a] bg-[#eff8df] text-[#4e741d]"
          : "border-[#f2b8ad] bg-[#fff0ed] text-[#a33a2b]"
      }`}
    >
      {status}
    </span>
  );
}
