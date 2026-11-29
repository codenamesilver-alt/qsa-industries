// Pure salary-slip domain: the snapshot shape, defaults, masking, amount-in-words
// and validation shared by the generate API, the dashboard and the PDF renderer.
// No database, no async, no React — callers own persistence and rendering.
import { COMPANY } from "./company";

export type ComponentRow = { label: string; amount: number };
export type Attendance = { workingDays: number; paidDays: number; paidLeave: number; lwp: number };
export type SlipDefaults = {
  payDate: string;
  place: string;
  signatory: string;
  pan: string;
  uan: string;
  pfNumber: string;
  esiNumber: string;
  bankName: string;
  bankAccount: string;
  ifsc: string;
  address: string;
  employmentType: string;
};
export type EmployeeSlipInput = {
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  joiningDate: string;
  employmentType: string;
  pan: string;
  aadhaar: string;
  uan: string;
  pfNumber: string;
  esiNumber: string;
  address: string;
  bankName: string;
  bankAccount: string;
  ifsc: string;
  gross: number;
  deductions: number;
  attendance: Partial<Attendance>;
  earnings: ComponentRow[];
  deductionsRows: ComponentRow[];
};
export type PayslipSnapshot = {
  version: 1;
  slipNumber: string;
  period: string;
  payDate: string;
  place: string;
  signatory: string;
  employer: {
    name: string;
    tagline: string;
    gstin: string;
    pan: string;
    tan: string;
    pfCode: string;
    esiCode: string;
    address: string;
    phone: string;
    email: string;
  };
  employee: {
    id: string;
    name: string;
    department: string;
    designation: string;
    joiningDate: string;
    employmentType: string;
    pan: string;
    aadhaarMasked: string;
    uan: string;
    pfNumber: string;
    esiNumber: string;
    address: string;
    bankName: string;
    bankAccountMasked: string;
    ifsc: string;
  };
  attendance: Attendance;
  earnings: ComponentRow[];
  deductions: ComponentRow[];
  employerContributions: ComponentRow[];
  totals: { gross: number; deductions: number; net: number; netInWords: string };
};
export type GenerateRequest = {
  payrollRunId: string;
  defaults: SlipDefaults;
  employees: Array<{
    employeeId: string;
    attendance: Partial<Attendance>;
    earnings: ComponentRow[];
    deductionsRows: ComponentRow[];
  }>;
};

const DASH = "—";
// Placeholders, deliberately not real registrations: the demo data has no TAN,
// establishment codes or employer address, and the slip must not invent them.
const EMPLOYER_PAN = "AAAAQ1234F";
const EMPLOYER_TAN = "AAAPT1234F";
const EMPLOYER_PF_CODE = "MH123";
const EMPLOYER_ESI_CODE = "510012345";
const EMPLOYER_ADDRESS = "Plot 1, Industrial Estate, Mumbai, Maharashtra 400001";
const ESI_GROSS_CEILING_PAISE = 21_000 * 100;
const PROFESSIONAL_TAX_PAISE = 200 * 100;
const DEFAULT_ATTENDANCE: Attendance = { workingDays: 22, paidDays: 22, paidLeave: 0, lwp: 0 };
const ATTENDANCE_KEYS: Array<keyof Attendance> = ["workingDays", "paidDays", "paidLeave", "lwp"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Half-up at the paise boundary. The six-decimal stop avoids binary floats
// turning 1.005 into 100.4999… before rounding.
function toPaise(value: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0;
  const scaled = Number((value * 100).toFixed(6));
  return Math.floor(scaled + 0.5);
}

function fromPaise(paise: number): number {
  return paise / 100;
}

function percentPaise(basePaise: number, numerator: number, denominator: number): number {
  if (basePaise <= 0) return 0;
  return Math.floor((basePaise * numerator + denominator / 2) / denominator);
}

function component(label: string, paise: number): ComponentRow {
  return { label, amount: fromPaise(Math.max(0, paise)) };
}

function text(value: string | null | undefined): string {
  if (typeof value !== "string") return DASH;
  const trimmed = value.trim();
  return trimmed || DASH;
}

function withFallback(value: string | null | undefined, fallback: string | null | undefined): string {
  const direct = text(value);
  return direct === DASH ? text(fallback) : direct;
}

const ONES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function belowThousand(value: number): string {
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  if (hundreds > 0) {
    return rest > 0 ? `${ONES[hundreds]} hundred ${belowHundred(rest)}` : `${ONES[hundreds]} hundred`;
  }
  return belowHundred(rest);
}

function belowHundred(value: number): string {
  if (value < 20) return ONES[value];
  const tens = Math.floor(value / 10);
  const units = value % 10;
  return units > 0 ? `${TENS[tens]} ${ONES[units]}` : TENS[tens];
}

function integerInWords(value: number): string {
  if (value === 0) return "zero";
  const scales: Array<{ unit: number; label: string }> = [
    { unit: 10_000_000, label: "crore" },
    { unit: 100_000, label: "lakh" },
    { unit: 1_000, label: "thousand" },
    { unit: 1, label: "" },
  ];
  let remaining = value;
  const parts: string[] = [];
  for (const { unit, label } of scales) {
    const count = Math.floor(remaining / unit);
    if (count <= 0) continue;
    parts.push(label ? `${belowThousand(count)} ${label}` : belowThousand(count));
    remaining -= count * unit;
  }
  return parts.join(" ") || "zero";
}

export function amountInWords(amount: number): string {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return DASH;
  const negative = amount < 0;
  const paise = toPaise(Math.abs(amount));
  const rupees = Math.floor(paise / 100);
  const fraction = paise % 100;
  const words = fraction > 0 ? `${integerInWords(rupees)} and ${fraction} paise` : `${integerInWords(rupees)} only`;
  const capitalized = words.charAt(0).toUpperCase() + words.slice(1);
  return negative ? `minus ${capitalized}` : capitalized;
}

export function maskAadhaar(value: string | null | undefined): string {
  if (typeof value !== "string" || value.trim() === DASH) return DASH;
  const digits = value.replace(/\s/g, "");
  return digits ? `XXXXXXXX${digits.slice(-4)}` : DASH;
}

export function maskBankAccount(value: string | null | undefined): string {
  if (typeof value !== "string") return DASH;
  const digits = value.replace(/\s/g, "");
  return digits ? `****${digits.slice(-4)}` : DASH;
}

const MONTH_CODES: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

function periodCode(period: string): string {
  const named = period.match(/^([A-Za-z]{3,})\s+(\d{4})/);
  if (named) {
    const month = MONTH_CODES[named[1].slice(0, 3).toLowerCase()];
    if (month) return `${named[2]}${month}`;
  }
  const numeric = period.match(/^(\d{4})-(\d{1,2})/);
  if (numeric) {
    const month = Number(numeric[2]);
    if (month >= 1 && month <= 12) return `${numeric[1]}${String(month).padStart(2, "0")}`;
  }
  return "000000";
}

export function makeSlipNumber(id: string, period: string): string {
  const suffix = (id ?? "")
    .replace(/[^0-9a-f]/gi, "")
    .slice(0, 8)
    .toUpperCase()
    .padEnd(8, "0");
  return `SLP-${periodCode(period ?? "")}-${suffix}`;
}

export function buildEarningsTemplate(gross: number): ComponentRow[] {
  const total = toPaise(gross);
  const basic = percentPaise(total, 40, 100);
  const hra = percentPaise(total, 20, 100);
  const dearness = percentPaise(total, 10, 100);
  const conveyance = percentPaise(total, 5, 100);
  const special = Math.max(0, total - basic - hra - dearness - conveyance);
  return [
    component("Basic", basic),
    component("HRA", hra),
    component("Dearness allowance", dearness),
    component("Conveyance", conveyance),
    component("Special allowance", special),
  ];
}

export function buildDeductionsTemplate(gross: number, basic: number, budget: number): ComponentRow[] {
  const total = toPaise(gross);
  const basicPaise = toPaise(basic);
  let remaining = toPaise(budget);
  const take = (wanted: number): number => {
    const amount = Math.min(Math.max(0, wanted), remaining);
    remaining -= amount;
    return amount;
  };

  const epf = take(percentPaise(basicPaise, 12, 100));
  const esi = total <= ESI_GROSS_CEILING_PAISE ? take(percentPaise(total, 175, 10_000)) : 0;
  const professionalTax = take(PROFESSIONAL_TAX_PAISE);
  const tds = take(remaining);
  return [
    component("EPF", epf),
    component("ESI", esi),
    component("Professional tax", professionalTax),
    component("TDS", tds),
  ];
}

export function buildEmployerContributions(gross: number, basic: number): ComponentRow[] {
  const total = toPaise(gross);
  const rows = [component("EPF employer", percentPaise(toPaise(basic), 12, 100))];
  if (total <= ESI_GROSS_CEILING_PAISE) {
    const esi = percentPaise(total, 325, 10_000);
    if (esi > 0) rows.push(component("ESI employer", esi));
  }
  return rows;
}

function normalizeAttendance(values: Partial<Attendance> | undefined): Attendance {
  const source = isRecord(values) ? values : {};
  const result = { ...DEFAULT_ATTENDANCE };
  for (const key of ATTENDANCE_KEYS) {
    const value = source[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) result[key] = Math.floor(value);
  }
  return result;
}

function normalizeRows(rows: ComponentRow[] | undefined): ComponentRow[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter(isRecord)
    .map((row) => component(typeof row.label === "string" ? row.label.trim() : "", toPaise(row.amount as number)));
}

function sumPaise(rows: ComponentRow[]): number {
  return rows.reduce((sum, row) => sum + toPaise(row.amount), 0);
}

export function buildPayslipSnapshot(args: {
  id: string;
  period: string;
  defaults: SlipDefaults;
  employee: EmployeeSlipInput;
}): PayslipSnapshot {
  const { defaults, employee } = args;
  const earnings = normalizeRows(employee.earnings);
  const deductions = normalizeRows(employee.deductionsRows);
  const grossPaise = sumPaise(earnings);
  const deductionsPaise = sumPaise(deductions);
  const netPaise = grossPaise - deductionsPaise;
  const basic = earnings.find((row) => row.label === "Basic")?.amount ?? 0;
  const bankAccount = withFallback(employee.bankAccount, defaults.bankAccount);

  return {
    version: 1,
    slipNumber: makeSlipNumber(args.id, args.period),
    period: text(args.period),
    payDate: text(defaults.payDate),
    place: text(defaults.place),
    signatory: text(defaults.signatory),
    employer: {
      name: COMPANY.name,
      tagline: COMPANY.tagline,
      gstin: COMPANY.gstin,
      pan: EMPLOYER_PAN,
      tan: EMPLOYER_TAN,
      pfCode: EMPLOYER_PF_CODE,
      esiCode: EMPLOYER_ESI_CODE,
      address: EMPLOYER_ADDRESS,
      phone: COMPANY.phone,
      email: COMPANY.email,
    },
    employee: {
      id: text(employee.employeeId),
      name: text(employee.employeeName),
      department: text(employee.department),
      designation: text(employee.designation),
      joiningDate: text(employee.joiningDate),
      employmentType: withFallback(employee.employmentType, defaults.employmentType),
      pan: withFallback(employee.pan, defaults.pan),
      aadhaarMasked: maskAadhaar(employee.aadhaar),
      uan: withFallback(employee.uan, defaults.uan),
      pfNumber: withFallback(employee.pfNumber, defaults.pfNumber),
      esiNumber: withFallback(employee.esiNumber, defaults.esiNumber),
      address: withFallback(employee.address, defaults.address),
      bankName: withFallback(employee.bankName, defaults.bankName),
      bankAccountMasked: bankAccount === DASH ? DASH : maskBankAccount(bankAccount),
      ifsc: withFallback(employee.ifsc, defaults.ifsc),
    },
    attendance: normalizeAttendance(employee.attendance),
    earnings,
    deductions,
    employerContributions: buildEmployerContributions(fromPaise(grossPaise), basic),
    totals: {
      gross: fromPaise(grossPaise),
      deductions: fromPaise(deductionsPaise),
      net: fromPaise(netPaise),
      netInWords: amountInWords(fromPaise(netPaise)),
    },
  };
}

const EMPLOYER_KEYS = [
  "name",
  "tagline",
  "gstin",
  "pan",
  "tan",
  "pfCode",
  "esiCode",
  "address",
  "phone",
  "email",
] as const;
const EMPLOYEE_KEYS = [
  "id",
  "name",
  "department",
  "designation",
  "joiningDate",
  "employmentType",
  "pan",
  "aadhaarMasked",
  "uan",
  "pfNumber",
  "esiNumber",
  "address",
  "bankName",
  "bankAccountMasked",
  "ifsc",
] as const;
const TOTAL_KEYS = ["gross", "deductions", "net"] as const;

function validRows(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (row) =>
        isRecord(row) &&
        typeof row.label === "string" &&
        row.label.trim().length > 0 &&
        typeof row.amount === "number" &&
        Number.isFinite(row.amount) &&
        row.amount >= 0,
    )
  );
}

function validNumberMap(value: unknown, keys: readonly string[]): boolean {
  return isRecord(value) && keys.every((key) => typeof value[key] === "number" && Number.isFinite(value[key]));
}

function validStringMap(value: unknown, keys: readonly string[]): boolean {
  return isRecord(value) && keys.every((key) => typeof value[key] === "string");
}

export function parsePayslipSnapshot(raw: string | null | undefined): PayslipSnapshot | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== 1) return null;
  if (!validStringMap(parsed, ["slipNumber", "period", "payDate", "place", "signatory"])) return null;
  if (!validStringMap(parsed.employer, EMPLOYER_KEYS)) return null;
  if (!validStringMap(parsed.employee, EMPLOYEE_KEYS)) return null;
  if (!validNumberMap(parsed.attendance, ATTENDANCE_KEYS)) return null;
  if (!validRows(parsed.earnings) || !validRows(parsed.deductions) || !validRows(parsed.employerContributions)) {
    return null;
  }
  if (
    !isRecord(parsed.totals) ||
    typeof parsed.totals.netInWords !== "string" ||
    !validNumberMap(parsed.totals, TOTAL_KEYS)
  ) {
    return null;
  }
  return parsed as unknown as PayslipSnapshot;
}

function requiredString(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  if (typeof value !== "string") throw new Error(`${key} must be a string`);
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`${key} is required`);
  return trimmed;
}

function optionalString(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new Error(`${key} must be a string`);
  return value.trim();
}

function parseDefaults(raw: unknown): SlipDefaults {
  if (!isRecord(raw)) throw new Error("defaults must be an object");
  return {
    payDate: requiredString(raw, "payDate"),
    place: requiredString(raw, "place"),
    signatory: requiredString(raw, "signatory"),
    pan: optionalString(raw, "pan"),
    uan: optionalString(raw, "uan"),
    pfNumber: optionalString(raw, "pfNumber"),
    esiNumber: optionalString(raw, "esiNumber"),
    bankName: optionalString(raw, "bankName"),
    bankAccount: optionalString(raw, "bankAccount"),
    ifsc: optionalString(raw, "ifsc"),
    address: optionalString(raw, "address"),
    employmentType: optionalString(raw, "employmentType"),
  };
}

function parseAttendance(raw: unknown): Partial<Attendance> {
  if (raw === undefined || raw === null) return {};
  if (!isRecord(raw)) throw new Error("attendance must be an object");
  const result: Partial<Attendance> = {};
  for (const key of ATTENDANCE_KEYS) {
    const value = raw[key];
    if (value === undefined) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      throw new Error(`attendance.${key} must be a non-negative number`);
    }
    result[key] = Math.floor(value);
  }
  return result;
}

function parseRows(raw: unknown, key: string): ComponentRow[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new Error(`${key} must be an array`);
  return raw.map((row, index) => {
    if (!isRecord(row)) throw new Error(`${key}[${index}] must be an object`);
    const label = requiredString(row, "label");
    const amount = row.amount;
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
      throw new Error(`${key}[${index}].amount must be a finite non-negative number`);
    }
    return { label, amount };
  });
}

export function parseGenerateRequest(body: unknown): GenerateRequest {
  if (!isRecord(body)) throw new Error("Request body must be an object");
  const snakeCaseId = body.payroll_run_id;
  const runId =
    typeof body.payrollRunId === "string"
      ? body.payrollRunId.trim()
      : typeof snakeCaseId === "string"
        ? snakeCaseId.trim()
        : "";
  if (!runId) throw new Error("payrollRunId is required");

  const defaults = parseDefaults(body.defaults);
  if (!Array.isArray(body.employees) || body.employees.length === 0) {
    throw new Error("Select at least one employee");
  }
  const employees = body.employees.map((raw, index) => {
    if (!isRecord(raw)) throw new Error(`employees[${index}] must be an object`);
    return {
      employeeId: requiredString(raw, "employeeId"),
      attendance: parseAttendance(raw.attendance),
      earnings: parseRows(raw.earnings, `employees[${index}].earnings`),
      deductionsRows: parseRows(raw.deductionsRows, `employees[${index}].deductionsRows`),
    };
  });
  return { payrollRunId: runId, defaults, employees };
}
