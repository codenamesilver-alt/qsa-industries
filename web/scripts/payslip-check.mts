// Pure checks for the salary-slip domain module. No database, no session, no
// React: these helpers must be safe to call from the API, the screen and the PDF.
// Run with `npx tsx scripts/payslip-check.mts`.
//
// Later tasks append nothing to this file: Task 1 owns it, and every later
// consumer should keep the contract exercised here intact.
import {
  amountInWords,
  maskAadhaar,
  maskBankAccount,
  makeSlipNumber,
  buildEarningsTemplate,
  buildDeductionsTemplate,
  buildEmployerContributions,
  buildPayslipSnapshot,
  parsePayslipSnapshot,
  parseGenerateRequest,
} from "../src/lib/payslip";
import type { EmployeeSlipInput, SlipDefaults } from "../src/lib/payslip";

const failures: string[] = [];
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  ${detail}` : ""}`);
  if (!ok) failures.push(name);
}
function throws(fn: () => unknown): boolean {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
}

const defaults: SlipDefaults = {
  payDate: "2026-11-30",
  place: "Mumbai",
  signatory: "Finance Head",
  pan: "AAAAAQ1234F",
  uan: "",
  pfNumber: "MH123",
  esiNumber: "510012345",
  bankName: "State Bank of India",
  bankAccount: "1234567890",
  ifsc: "SBIN0001234",
  address: "QSA Industries, Mumbai",
  employmentType: "Permanent",
};

check("amount in words handles sample net", amountInWords(45000) === "Forty five thousand only", amountInWords(45000));
check(
  "amount in words handles paise",
  amountInWords(1234.56) === "One thousand two hundred thirty four and 56 paise",
  amountInWords(1234.56),
);

const aadhaarMasked = maskAadhaar("123456789012");
const bankMasked = maskBankAccount("1234567890");
check(
  "aadhaar and bank account are masked",
  aadhaarMasked === "XXXXXXXX9012" &&
    bankMasked === "****7890" &&
    maskAadhaar(null) === "—" &&
    maskBankAccount(null) === "—",
  `${aadhaarMasked} / ${bankMasked}`,
);

const slipNumber = makeSlipNumber("abcdef12-3456-7890-abcd-ef1234567890", "Nov 2026");
check(
  "slip number is derived from period and id",
  slipNumber === "SLP-202611-ABCDEF12",
  slipNumber,
);

const earnings = buildEarningsTemplate(50000);
const earningsByLabel = new Map(earnings.map((row) => [row.label, row.amount]));
const earningsTotal = earnings.reduce((sum, row) => sum + row.amount, 0);
check(
  "earnings template balances to gross",
  earningsByLabel.get("Basic") === 20000 &&
    earningsByLabel.get("HRA") === 10000 &&
    earningsByLabel.get("Dearness allowance") === 5000 &&
    earningsByLabel.get("Conveyance") === 2500 &&
    earningsByLabel.get("Special allowance") === 12500 &&
    earnings.length === 5 &&
    earningsTotal === 50000,
  JSON.stringify(earnings),
);

const deductions = buildDeductionsTemplate(10000, 4000, 500);
const deductionsByLabel = new Map(deductions.map((row) => [row.label, row.amount]));
const deductionsTotal = deductions.reduce((sum, row) => sum + row.amount, 0);
check(
  "deductions template caps to preserve net",
  deductionsByLabel.get("EPF") === 480 &&
    deductionsByLabel.get("ESI") === 20 &&
    deductionsByLabel.get("Professional tax") === 0 &&
    deductionsByLabel.get("TDS") === 0 &&
    deductions.length === 4 &&
    deductionsTotal === 500,
  JSON.stringify(deductions),
);

const employerContributions = buildEmployerContributions(50000, 20000);
const employerByLabel = new Map(employerContributions.map((row) => [row.label, row.amount]));
check(
  "employer contributions are informational",
  employerByLabel.get("EPF employer") === 2400 &&
    !employerContributions.some((row) => row.label === "ESI employer"),
  JSON.stringify(employerContributions),
);

const employee: EmployeeSlipInput = {
  employeeId: "11111111-2222-3333-4444-555555555555",
  employeeName: "Arjun Mehta",
  department: "Production",
  designation: "Supervisor",
  joiningDate: "",
  employmentType: "",
  pan: null as unknown as string,
  aadhaar: "123456789012",
  uan: "",
  pfNumber: "",
  esiNumber: "",
  address: "",
  bankName: "",
  bankAccount: "1234567890",
  ifsc: "",
  gross: 50000,
  deductions: 5000,
  attendance: {},
  earnings: buildEarningsTemplate(50000),
  deductionsRows: [
    { label: "EPF", amount: 4800 },
    { label: "ESI", amount: 175 },
    { label: "Professional tax", amount: 25 },
  ],
};
// PAN is a run-level fallback (spec: statutory IDs fall back to Slip defaults);
// UAN has no value here and no default, so it must render as the dash.
const snapshot = buildPayslipSnapshot({
  id: employee.employeeId,
  period: "Nov 2026",
  defaults,
  employee,
});
check(
  "snapshot stores defaults and attendance placeholders",
  snapshot.version === 1 &&
    snapshot.employer.pan === "AAAAQ1234F" &&
    snapshot.payDate === "2026-11-30" &&
    snapshot.place === "Mumbai" &&
    snapshot.signatory === "Finance Head" &&
    snapshot.employee.pan === "AAAAAQ1234F" &&
    snapshot.employee.uan === "—" &&
    snapshot.employee.aadhaarMasked === "XXXXXXXX9012" &&
    snapshot.employee.bankAccountMasked === "****7890" &&
    snapshot.attendance.workingDays === 22 &&
    snapshot.attendance.paidDays === 22 &&
    snapshot.attendance.paidLeave === 0 &&
    snapshot.attendance.lwp === 0 &&
    snapshot.totals.gross === 50000 &&
    snapshot.totals.deductions === 5000 &&
    snapshot.totals.net === 45000 &&
    snapshot.totals.netInWords === "Forty five thousand only",
  JSON.stringify(snapshot.totals),
);

const missingBankDefaults: SlipDefaults = { ...defaults, bankAccount: "" };
const missingBankSnapshot = buildPayslipSnapshot({
  id: employee.employeeId,
  period: "Nov 2026",
  defaults: missingBankDefaults,
  employee: { ...employee, bankAccount: "" },
});
check(
  "missing bank account is not masked",
  missingBankSnapshot.employee.bankAccountMasked === "—" && maskAadhaar("—") === "—",
  JSON.stringify({
    bankAccountMasked: missingBankSnapshot.employee.bankAccountMasked,
    aadhaarDash: maskAadhaar("—"),
  }),
);

check(
  "parse snapshot rejects junk",
  parsePayslipSnapshot("not json") === null && parsePayslipSnapshot("{}") === null,
);

check(
  "generate request rejects empty employees",
  throws(() => parseGenerateRequest({ payrollRunId: "run-1", defaults, employees: [] })),
);

const validEmployeePayload = {
  employeeId: employee.employeeId,
  attendance: { workingDays: 22, paidDays: 22, paidLeave: 0, lwp: 0 },
  earnings: [{ label: "Basic", amount: 20000 }],
  deductionsRows: [{ label: "EPF", amount: 2400 }],
};
check(
  "generate request rejects negative amounts and empty labels",
  throws(() =>
    parseGenerateRequest({
      payrollRunId: "run-1",
      defaults,
      employees: [{ ...validEmployeePayload, earnings: [{ label: "Basic", amount: -1 }] }],
    }),
  ) &&
    throws(() =>
      parseGenerateRequest({
        payrollRunId: "run-1",
        defaults,
        employees: [{ ...validEmployeePayload, deductionsRows: [{ label: "   ", amount: 100 }] }],
      }),
    ),
);

console.log("");
if (failures.length) {
  console.log(`${failures.length} FAILED: ${failures.join("; ")}`);
  process.exit(1);
}
console.log("all payslip checks passed");
