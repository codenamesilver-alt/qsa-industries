import Link from "next/link";
import { DataPanel, EmptyState } from "./data-panel";
import { formatNumber } from "../lib/format";
import { parsePayslipSnapshot, type ComponentRow, type PayslipSnapshot } from "../lib/payslip";

const MISSING = "—";
const LEGACY_NOTICE = "Detailed slip not available — regenerate to create the full slip";

export type PayslipRecord = {
  id: string | null;
  employee_name: string | null;
  period_name: string | null;
  gross: number | string | null;
  deductions: number | string | null;
  net: number | string | null;
  slip_data: string | null;
};

// Kept in the component rather than global CSS so the print rules live with the
// markup they scope. Each slip card becomes its own printed page; dashboard
// chrome and action links never reach paper.
const PRINT_STYLES = `
@media print {
  @page { size: A4; margin: 12mm; }
  body * { visibility: hidden !important; }
  .payslip-dashboard, .payslip-dashboard * { visibility: visible !important; }
  .payslip-dashboard { position: absolute; left: 0; top: 0; width: 100%; }
  .payslip-no-print { display: none !important; }
  .payslip-card {
    break-inside: avoid;
    break-after: page;
    page-break-after: always;
    border: 1px solid #999 !important;
    box-shadow: none !important;
  }
  .payslip-card:last-child { break-after: auto; page-break-after: auto; }
  .payslip-card a { display: none !important; }
}
`;

function text(value: unknown): string {
  return typeof value === "string" && value.trim() ? value.trim() : MISSING;
}

function money(value: unknown): string {
  const amount = typeof value === "number" || typeof value === "string" ? Number(value) : 0;
  return `₹${formatNumber(Number.isFinite(amount) ? amount : 0)}`;
}

function Field({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="min-w-[120px]">
      <dt className="text-[10px] font-bold tracking-[0.14em] text-[#819083]">{label}</dt>
      <dd className="mt-1 break-words text-xs font-semibold text-[#27312d]">{text(value)}</dd>
    </div>
  );
}

function ComponentTable({ title, rows }: { title: string; rows: ComponentRow[] }) {
  return (
    <section className="rounded-2xl border border-[#e8ede6] bg-white p-4">
      <h4 className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-[#6f8c3b]">{title}</h4>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[#e8ede6] text-left text-xs text-[#819083]">
            <th className="py-2 font-medium">{title === "Earnings" ? "Head" : "Deduction"}</th>
            <th className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row, index) => (
              <tr className="border-b border-[#f1f4ee] last:border-b-0" key={`${row.label}-${index}`}>
                <td className="py-2 pr-3">{text(row.label)}</td>
                <td className="py-2 text-right font-medium tabular-nums">{money(row.amount)}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td className="py-3 text-[#819083]" colSpan={2}>{MISSING}</td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

function FullSlip({ slip, snapshot }: { slip: PayslipRecord; snapshot: PayslipSnapshot }) {
  const employee = snapshot.employee;
  const totals = snapshot.totals;
  const slipId = typeof slip.id === "string" ? slip.id : "";
  const viewHref = `/api/payslips/${slipId}/pdf`;
  const downloadHref = `${viewHref}?download=1`;

  return (
    <article
      className="payslip-card rounded-[1.5rem] border border-[#dfe6dc] bg-white p-5 sm:p-7"
      data-payslip-card
    >
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e8ede6] pb-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#6f8c3b]">Salary slip</p>
          <h3 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">{text(employee.name)}</h3>
          <p className="mt-1 text-sm text-[#5d6b60]">{text(employee.designation)} · {text(employee.department)}</p>
          <p className="mt-2 text-xs text-[#819083]">{text(snapshot.period)} · Slip no. {text(snapshot.slipNumber)}</p>
        </div>
        {slipId ? (
          <div className="payslip-no-print flex flex-wrap gap-2">
            <Link
              className="rounded-xl border border-[#dfe6dc] px-4 py-2 text-xs font-bold text-[#385d19]"
              href={viewHref}
              prefetch={false}
            >
              View PDF
            </Link>
            <Link
              className="rounded-xl bg-white/55 backdrop-blur-md border border-white/70 text-[#27312d] shadow-[0_8px_24px_rgba(39,49,45,0.08)] hover:bg-white/75 hover:shadow-[0_10px_28px_rgba(39,49,45,0.12)] px-4 py-2 text-xs font-bold "
              href={downloadHref}
              prefetch={false}
            >
              Download PDF
            </Link>
          </div>
        ) : null}
      </header>

      <section className="mt-5 flex flex-wrap items-end justify-between gap-5 rounded-2xl bg-[#f5f7f2] p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#819083]">Net pay</p>
          <p className="mt-2 text-4xl font-semibold tracking-[-0.06em] text-[#385d19]">{money(totals.net)}</p>
        </div>
        <div className="flex gap-6 text-sm">
          <p>Gross <strong className="ml-1">{money(totals.gross)}</strong></p>
          <p>Deductions <strong className="ml-1">{money(totals.deductions)}</strong></p>
        </div>
      </section>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <ComponentTable rows={snapshot.earnings} title="Earnings" />
        <ComponentTable rows={snapshot.deductions} title="Deductions" />
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4 rounded-2xl border border-[#e8ede6] p-4 sm:grid-cols-4">
        <Field label="UAN" value={employee.uan} />
        <Field label="PAN" value={employee.pan} />
        <Field label="EPF" value={employee.pfNumber} />
        <Field label="ESI" value={employee.esiNumber} />
        <Field label="Bank" value={employee.bankName} />
        <Field label="Account" value={employee.bankAccountMasked} />
        <Field label="IFSC" value={employee.ifsc} />
        <Field label="Aadhaar" value={employee.aadhaarMasked} />
      </dl>

      <p className="mt-4 text-sm text-[#5d6b60]">
        Paid days / working days: <strong className="text-[#27312d]">{text(String(snapshot.attendance.paidDays))}/{text(String(snapshot.attendance.workingDays))}</strong>
        {" · "}Paid leave {text(String(snapshot.attendance.paidLeave))}
        {" · "}LWP {text(String(snapshot.attendance.lwp))}
      </p>
      <p className="mt-2 text-sm text-[#5d6b60]">
        Amount in words: <strong className="text-[#27312d]">{text(totals.netInWords)}</strong>
      </p>

      <section className="mt-5 grid gap-4 border-t border-[#e8ede6] pt-5 sm:grid-cols-2">
        <div>
          <h4 className="text-base font-semibold">{text(snapshot.employer.name)}</h4>
          <p className="mt-1 text-xs text-[#819083]">{text(snapshot.employer.tagline)}</p>
          <p className="mt-2 text-xs leading-5 text-[#5d6b60]">{text(snapshot.employer.address)}</p>
          <p className="mt-2 text-xs text-[#5d6b60]">
            GSTIN {text(snapshot.employer.gstin)} · PAN {text(snapshot.employer.pan)} · TAN {text(snapshot.employer.tan)}
          </p>
          <p className="mt-1 text-xs text-[#5d6b60]">
            PF {text(snapshot.employer.pfCode)} · ESI {text(snapshot.employer.esiCode)} · {text(snapshot.employer.phone)} · {text(snapshot.employer.email)}
          </p>
        </div>
        <div>
          <h4 className="text-xs font-bold uppercase tracking-[0.16em] text-[#819083]">Employee</h4>
          <p className="mt-2 text-sm">{text(employee.name)} · {text(employee.id)}</p>
          <p className="mt-1 text-xs text-[#5d6b60]">{text(employee.address)}</p>
          <p className="mt-1 text-xs text-[#5d6b60]">Joined {text(employee.joiningDate)} · {text(employee.employmentType)}</p>
          {snapshot.employerContributions.length ? (
            <p className="mt-2 text-xs text-[#5d6b60]">
              Employer contribution: {snapshot.employerContributions
                .map((row) => `${text(row.label)} ${money(row.amount)}`)
                .join(" · ")}
            </p>
          ) : null}
        </div>
      </section>

      <footer className="mt-5 flex flex-wrap gap-x-10 gap-y-3 border-t border-[#e8ede6] pt-5 text-sm">
        <p>Pay date <strong>{text(snapshot.payDate)}</strong></p>
        <p>Place <strong>{text(snapshot.place)}</strong></p>
        <p>Signatory <strong>{text(snapshot.signatory)}</strong></p>
      </footer>
    </article>
  );
}

function LegacySlip({ slip }: { slip: PayslipRecord }) {
  return (
    <article className="payslip-card rounded-[1.5rem] border border-[#e8ede6] bg-white p-5 sm:p-7" data-payslip-card>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-xl font-semibold tracking-[-0.04em]">{text(slip?.employee_name)}</h3>
          <p className="mt-1 text-xs text-[#819083]">{text(slip?.period_name)}</p>
        </div>
        <div className="flex gap-5 text-sm">
          <p>Gross <strong>{money(slip?.gross)}</strong></p>
          <p>Deductions <strong>{money(slip?.deductions)}</strong></p>
          <p>Net <strong className="text-[#385d19]">{money(slip?.net)}</strong></p>
        </div>
      </header>
      <p className="mt-4 rounded-xl bg-[#f5f7f2] px-4 py-3 text-sm text-[#718075]">{LEGACY_NOTICE}</p>
    </article>
  );
}

export function PayslipDashboard({ slips, runId }: { slips: PayslipRecord[]; runId?: string }): React.ReactElement {
  const rows = Array.isArray(slips) ? slips : [];

  return (
    <div className="payslip-dashboard space-y-5">
      <style>{PRINT_STYLES}</style>
      {runId ? (
        <div className="payslip-no-print flex justify-end">
          <Link
            className="rounded-2xl bg-white/55 backdrop-blur-md border border-white/70 text-[#27312d] shadow-[0_8px_24px_rgba(39,49,45,0.08)] hover:bg-white/75 hover:shadow-[0_10px_28px_rgba(39,49,45,0.12)] px-5 py-3 text-sm font-bold "
            href={`/internal/payslips/build?run_id=${encodeURIComponent(runId)}`}
          >
            Build &amp; generate slips
          </Link>
        </div>
      ) : null}
      <DataPanel description="Detailed salary slips with statutory heads and PDF export." title="Payslips">
        {rows.length ? (
          <div className="space-y-6">
            {rows.map((slip, index) => {
              const snapshot = parsePayslipSnapshot(slip?.slip_data);
              return snapshot ? (
                <FullSlip key={slip?.id ?? index} slip={slip} snapshot={snapshot} />
              ) : (
                <LegacySlip key={slip?.id ?? index} slip={slip} />
              );
            })}
          </div>
        ) : (
          <EmptyState message="No payslips yet. Generate from a payroll run." />
        )}
      </DataPanel>
    </div>
  );
}
