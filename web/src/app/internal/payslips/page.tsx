import { PayslipDashboard, type PayslipRecord } from "../../../components/payslip-dashboard";
import { PortalShell } from "../../../components/portal-shell";
import { requireProfile } from "../../../lib/auth";
import { query } from "../../../lib/db";

const roles = ["admin", "finance"] as const;

type PayrollRunRecord = {
  period_name: string | null;
  status: string | null;
};

export default async function PayslipsPage({ searchParams }: { searchParams: Promise<{ run_id?: string }> }) {
  const profile = await requireProfile(roles);
  const sp = await searchParams;
  const runId = sp.run_id;
  const sql = runId ? "SELECT * FROM payslips WHERE payroll_run_id=? ORDER BY employee_name" : "SELECT * FROM payslips ORDER BY generated_at DESC";
  const rows = await query<PayslipRecord>(sql, runId ? [runId] : []);
  const run = runId ? await query<PayrollRunRecord>("SELECT * FROM payroll_runs WHERE id=?", [runId]) : [];

  return (
    <PortalShell description="Salary slips generated from payroll runs." eyebrow="Internal operations / HR" highlights={["Generate and view salary slips."]} profile={profile} title="Salary slips">
      {runId && run.length ? (
        <p className="mb-4 text-sm text-[#5d6b60]">Period: <strong>{run[0].period_name}</strong> · Status: {run[0].status}</p>
      ) : null}
      <PayslipDashboard slips={rows} runId={runId} />
    </PortalShell>
  );
}
