import Link from "next/link";
import { notFound } from "next/navigation";
import { BuildSlipsForm, type BuildEmployee } from "@/components/build-slips-form";
import { DataPanel, EmptyState } from "@/components/data-panel";
import { PortalShell } from "@/components/portal-shell";
import { requireProfile } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import {
  buildDeductionsTemplate,
  buildEarningsTemplate,
  type Attendance,
  type SlipDefaults,
} from "@/lib/payslip";

const roles = ["admin", "finance"] as const;
const DEFAULT_ATTENDANCE: Attendance = { workingDays: 22, paidDays: 22, paidLeave: 0, lwp: 0 };

type PayrollRunRow = {
  id: string;
  period_name: string | null;
  run_date: string | null;
};

type PayrollLineRow = {
  employee_id: string | null;
  gross: number | string | null;
  deductions: number | string | null;
  full_name: string | null;
  department: string | null;
  designation: string | null;
};

function asText(value: unknown): string {
  return typeof value === "string" ? value : value === null || value === undefined ? "" : String(value);
}

function asAmount(value: unknown): number {
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

export default async function BuildSlipsPage({
  searchParams,
}: {
  searchParams: Promise<{ run_id?: string }>;
}) {
  const profile = await requireProfile(roles);
  const { run_id: rawRunId } = await searchParams;
  const runId = typeof rawRunId === "string" ? rawRunId.trim() : "";

  if (!runId) {
    return (
      <PortalShell
        description="Build full salary slips for a payroll run."
        eyebrow="Internal operations / HR"
        highlights={["Choose a payroll run to begin."]}
        profile={profile}
        title="Build salary slips"
      >
        <DataPanel title="No payroll run selected">
          <EmptyState message="Open a payroll run's payslips and choose Build & generate slips." />
        </DataPanel>
      </PortalShell>
    );
  }

  const run = await queryOne<PayrollRunRow>(
    "SELECT id, period_name, run_date FROM payroll_runs WHERE id = ?",
    [runId],
  );
  if (!run) notFound();

  const lines = await query<PayrollLineRow>(
    `SELECT pl.employee_id, pl.gross, pl.deductions,
            e.full_name, e.department, e.designation
       FROM payroll_lines pl LEFT JOIN employees e ON e.id = pl.employee_id
      WHERE pl.payroll_run_id = ?
      ORDER BY e.full_name, pl.employee_id`,
    [runId],
  );

  const employees: BuildEmployee[] = lines.map((line) => {
    const gross = asAmount(line.gross);
    const earnings = buildEarningsTemplate(gross);
    const basic = earnings.find((row) => row.label === "Basic")?.amount ?? 0;
    return {
      employeeId: asText(line.employee_id),
      employeeName: asText(line.full_name) || "Employee",
      department: asText(line.department),
      designation: asText(line.designation),
      gross,
      deductions: asAmount(line.deductions),
      attendance: { ...DEFAULT_ATTENDANCE },
      earnings,
      deductionsRows: buildDeductionsTemplate(gross, basic, asAmount(line.deductions)),
    };
  });

  const defaults: SlipDefaults = {
    payDate: asText(run.run_date).slice(0, 10),
    place: "Mumbai",
    signatory: "Finance Head",
    pan: "",
    uan: "",
    pfNumber: "",
    esiNumber: "",
    bankName: "",
    bankAccount: "",
    ifsc: "",
    address: "",
    employmentType: "",
  };

  return (
    <PortalShell
      description={`Build full salary slips for ${asText(run.period_name)}.`}
      eyebrow="Internal operations / HR"
      highlights={["Edit shared heads and attendance before generating."]}
      profile={profile}
      title="Build salary slips"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link className="text-sm font-bold text-[#6f8c3b] underline" href={`/internal/payslips?run_id=${runId}`}>
          ← Back to payslips
        </Link>
        <p className="text-sm text-[#5d6b60]">
          Period <strong className="text-[#15221b]">{asText(run.period_name)}</strong> · {employees.length} employee
          {employees.length === 1 ? "" : "s"}
        </p>
      </div>
      {employees.length ? (
        <BuildSlipsForm
          defaults={defaults}
          employees={employees}
          run={{ id: runId, periodName: asText(run.period_name), runDate: defaults.payDate }}
        />
      ) : (
        <DataPanel title="No employees on this run">
          <EmptyState message="Add payroll lines to this run before building slips." />
        </DataPanel>
      )}
    </PortalShell>
  );
}
