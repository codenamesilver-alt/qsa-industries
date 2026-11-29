import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { pool, query, queryOne } from "@/lib/db";
import { getProfile, admitsRole } from "@/lib/auth";
import {
  buildPayslipSnapshot,
  parseGenerateRequest,
  type ComponentRow,
  type EmployeeSlipInput,
} from "@/lib/payslip";

interface PayrollRunRow {
  period_name: string | null;
}

interface PayrollLineRow {
  employee_id: string;
  full_name: string | null;
  department: string | null;
  designation: string | null;
  join_date: string | null;
  employment_type: string | null;
  pan_number: string | null;
  aadhaar_number: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  gross: number | string | null;
  deductions: number | string | null;
}

interface RunTotalRow extends RowDataPacket {
  total: number | string | null;
}

function dateText(value: unknown): string {
  return typeof value === "string" ? value.slice(0, 10) : "";
}

function headDetail(rows: ComponentRow[]): string {
  return rows.map((row) => `${row.label}: ${row.amount.toFixed(2)}`).join("; ").slice(0, 500);
}

export async function POST(request: Request) {
  const profile = await getProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!admitsRole(profile.role, ["admin", "finance"] as const)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  let payload;
  try {
    payload = parseGenerateRequest(body);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid generate request" },
      { status: 400 },
    );
  }

  const run = await queryOne<PayrollRunRow>("SELECT * FROM payroll_runs WHERE id = ?", [payload.payrollRunId]);
  if (!run) return NextResponse.json({ error: "Payroll run not found" }, { status: 404 });

  const lines = await query<PayrollLineRow>(
    `SELECT pl.*, e.full_name, e.department, e.designation, e.join_date, e.employment_type,
            e.pan_number, e.aadhaar_number, e.bank_name, e.bank_account_number, e.bank_ifsc,
            e.address_line1, e.address_line2, e.city, e.state, e.postal_code
       FROM payroll_lines pl LEFT JOIN employees e ON e.id = pl.employee_id
      WHERE pl.payroll_run_id = ?`,
    [payload.payrollRunId],
  );
  const linesById = new Map<string, PayrollLineRow>(lines.map((line) => [line.employee_id, line]));
  for (const employee of payload.employees) {
    if (!linesById.has(employee.employeeId)) {
      return NextResponse.json(
        { error: `Employee ${employee.employeeId} is not on this payroll run` },
        { status: 400 },
      );
    }
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    for (const input of payload.employees) {
      const line = linesById.get(input.employeeId)!;
      const slipId = crypto.randomUUID();
      const address = [
        line.address_line1,
        line.address_line2,
        line.city,
        line.state,
        line.postal_code,
      ]
        .filter((part) => typeof part === "string" && part.trim())
        .join(", ");
      const employee: EmployeeSlipInput = {
        employeeId: input.employeeId,
        employeeName: line.full_name ?? "Employee",
        department: line.department ?? "",
        designation: line.designation ?? "",
        joiningDate: dateText(line.join_date),
        employmentType: line.employment_type ?? "",
        pan: line.pan_number ?? "",
        aadhaar: line.aadhaar_number ?? "",
        uan: "",
        pfNumber: "",
        esiNumber: "",
        address,
        bankName: line.bank_name ?? "",
        bankAccount: line.bank_account_number ?? "",
        ifsc: line.bank_ifsc ?? "",
        gross: Number(line.gross ?? 0),
        deductions: Number(line.deductions ?? 0),
        attendance: input.attendance,
        earnings: input.earnings,
        deductionsRows: input.deductionsRows,
      };
      // The posted head rows are authoritative. Every total below comes from the
      // shared builder; no client-supplied gross/deductions/net is trusted.
      const snapshot = buildPayslipSnapshot({
        id: slipId,
        period: run.period_name ?? "",
        defaults: payload.defaults,
        employee,
      });
      const totals = snapshot.totals;

      await connection.query(
        "DELETE FROM payslips WHERE payroll_run_id = ? AND employee_id = ?",
        [payload.payrollRunId, input.employeeId],
      );
      await connection.query(
        `INSERT INTO payslips
           (id, payroll_run_id, employee_id, employee_name, period_name,
            gross, deductions, net, earnings_detail, deductions_detail, slip_data)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          slipId,
          payload.payrollRunId,
          input.employeeId,
          snapshot.employee.name,
          run.period_name,
          totals.gross,
          totals.deductions,
          totals.net,
          headDetail(snapshot.earnings),
          headDetail(snapshot.deductions),
          JSON.stringify(snapshot),
        ],
      );
      await connection.query(
        "UPDATE payroll_lines SET gross = ?, deductions = ?, net = ? WHERE payroll_run_id = ? AND employee_id = ?",
        [totals.gross, totals.deductions, totals.net, payload.payrollRunId, input.employeeId],
      );
    }

    const [totals] = await connection.query<RunTotalRow[]>(
      "SELECT COALESCE(SUM(net), 0) AS total FROM payslips WHERE payroll_run_id = ?",
      [payload.payrollRunId],
    );
    const runTotal = Number(totals[0]?.total ?? 0);
    await connection.query(
      "UPDATE payroll_runs SET total_amount = ?, status = 'processed' WHERE id = ?",
      [runTotal.toFixed(2), payload.payrollRunId],
    );

    await connection.commit();
    return NextResponse.json({ data: { count: payload.employees.length }, error: null });
  } catch (error) {
    await connection.rollback();
    const detail = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: "Failed to generate payslips", detail }, { status: 500 });
  } finally {
    connection.release();
  }
}
