// Throwaway payroll-run fixture for the payslip generate API check.
//
//   node scripts/payslip-e2e-seed.mjs create
//   node scripts/payslip-e2e-seed.mjs cleanup <runId>
//
// create prints only {"runId": "...", "employeeIds": ["...", "..."]} to stdout.
// cleanup removes every row this helper made for that run and prints only JSON.
// The seeded demo run is explicitly protected from cleanup.
import mysql from "mysql2/promise";

const config = {
  host: process.env.DB_HOST || process.env.MYSQL_HOST || "localhost",
  port: Number(process.env.DB_PORT || process.env.MYSQL_PORT || 3306),
  user: process.env.DB_USER || process.env.MYSQL_USER || "qsa_user",
  password: process.env.DB_PASSWORD || process.env.MYSQL_PASSWORD || "Qsa@Demo2026",
  database: process.env.DB_NAME || process.env.MYSQL_DATABASE || "qsa_erp",
};

const SEEDED_RUN_ID = "408f0c50-3bcb-4a2d-bebb-0dfccb8c26f6";
const PERIOD = "Nov 2026 (scratch)";
const RUN_DATE = "2026-11-30";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function scratchEmployeeNote(runId) {
  return `scratch-run:${runId}`;
}

async function create(connection) {
  const runId = crypto.randomUUID();
  await connection.beginTransaction();
  try {
    // Reuse real employees, but never a scratch employee left by an earlier run.
    const [employeeRows] = await connection.query(
      "SELECT id, full_name FROM employees WHERE status = 'active' AND (notes IS NULL OR notes NOT LIKE 'scratch-run:%') ORDER BY created_at LIMIT 2",
    );
    const employeeIds = employeeRows.map((row) => row.id);
    const employeeNames = employeeRows.map((row) => row.full_name);

    // The demo database currently has only one employee. A second real row is
    // created here and tagged with the run id so cleanup can remove it safely.
    let scratchEmployeeId = null;
    if (employeeIds.length < 2) {
      scratchEmployeeId = crypto.randomUUID();
      await connection.query(
        "INSERT INTO employees (id, full_name, department, designation, employment_type, status, notes) VALUES (?, ?, ?, ?, 'permanent', 'active', ?)",
        [scratchEmployeeId, "Scratch Employee (scratch)", "Testing", "Tester", scratchEmployeeNote(runId)],
      );
      employeeIds.push(scratchEmployeeId);
      employeeNames.push("Scratch Employee (scratch)");
    }

    await connection.query(
      "INSERT INTO payroll_runs (id, period_name, run_date, total_amount, status) VALUES (?, ?, ?, 72000.00, 'draft')",
      [runId, PERIOD, RUN_DATE],
    );

    const lines = [
      { employeeId: employeeIds[0], gross: 50000, deductions: 5000, net: 45000 },
      { employeeId: employeeIds[1], gross: 30000, deductions: 3000, net: 27000 },
    ];
    for (const line of lines) {
      await connection.query(
        "INSERT INTO payroll_lines (id, payroll_run_id, employee_id, gross, deductions, net) VALUES (?, ?, ?, ?, ?, ?)",
        [crypto.randomUUID(), runId, line.employeeId, line.gross, line.deductions, line.net],
      );
    }

    // Legacy slip for the second employee only: no slip_data, so regeneration
    // of the first employee must leave this row untouched.
    await connection.query(
      "INSERT INTO payslips (id, payroll_run_id, employee_id, employee_name, period_name, gross, deductions, net, earnings_detail, deductions_detail, slip_data) VALUES (?, ?, ?, ?, ?, 30000, 3000, 27000, 'Basic salary', 'Deductions', NULL)",
      [crypto.randomUUID(), runId, employeeIds[1], employeeNames[1], PERIOD],
    );

    await connection.commit();
    return { runId, employeeIds };
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

async function cleanup(connection, runId) {
  if (!UUID_RE.test(runId)) throw new Error(`invalid run id: ${runId}`);
  if (runId === SEEDED_RUN_ID) throw new Error("refusing to clean up the seeded demo run");
  await connection.beginTransaction();
  try {
    await connection.query("DELETE FROM payslips WHERE payroll_run_id = ?", [runId]);
    await connection.query("DELETE FROM payroll_lines WHERE payroll_run_id = ?", [runId]);
    await connection.query("DELETE FROM payroll_runs WHERE id = ?", [runId]);
    await connection.query("DELETE FROM employees WHERE notes = ?", [scratchEmployeeNote(runId)]);
    await connection.commit();
    return { runId, cleaned: true };
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

const command = process.argv[2];
if (command !== "create" && command !== "cleanup") {
  console.error("usage: node scripts/payslip-e2e-seed.mjs create|cleanup <runId>");
  process.exit(1);
}
if (command === "cleanup" && !process.argv[3]) {
  console.error("cleanup requires a run id");
  process.exit(1);
}

let connection;
try {
  connection = await mysql.createConnection(config);
  const result = command === "create" ? await create(connection) : await cleanup(connection, process.argv[3]);
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(`payslip seed ${command} failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (connection) await connection.end();
}
