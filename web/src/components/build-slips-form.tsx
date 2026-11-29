"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatNumber } from "@/lib/format";
import type {
  Attendance,
  ComponentRow,
  GenerateRequest,
  SlipDefaults,
} from "@/lib/payslip";

export type BuildEmployee = {
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  gross: number;
  deductions: number;
  attendance: Attendance;
  earnings: ComponentRow[];
  deductionsRows: ComponentRow[];
};

export type BuildRun = {
  id: string;
  periodName: string;
  runDate: string;
};

export type BuildSlipsFormProps = {
  run: BuildRun;
  employees: BuildEmployee[];
  defaults: SlipDefaults;
};

type EmployeeState = BuildEmployee & { selected: boolean };
type HeadKind = "earnings" | "deductionsRows";

const ATTENDANCE_FIELDS: Array<{ key: keyof Attendance; label: string }> = [
  { key: "workingDays", label: "Working days" },
  { key: "paidDays", label: "Paid days" },
  { key: "paidLeave", label: "Paid leave" },
  { key: "lwp", label: "LWP" },
];

const SLIP_FIELDS: Array<{ key: keyof SlipDefaults; label: string }> = [
  { key: "payDate", label: "Pay date" },
  { key: "place", label: "Place" },
  { key: "signatory", label: "Signatory" },
];

const FALLBACK_FIELDS: Array<{ key: keyof SlipDefaults; label: string }> = [
  { key: "pan", label: "Fallback PAN" },
  { key: "uan", label: "Fallback UAN" },
  { key: "pfNumber", label: "Fallback EPF number" },
  { key: "esiNumber", label: "Fallback ESI number" },
  { key: "bankName", label: "Fallback bank" },
  { key: "bankAccount", label: "Fallback account" },
  { key: "ifsc", label: "Fallback IFSC" },
  { key: "address", label: "Fallback address" },
  { key: "employmentType", label: "Fallback employment type" },
];

function initialEmployee(employee: BuildEmployee): EmployeeState {
  return {
    ...employee,
    selected: true,
    attendance: { ...employee.attendance },
    earnings: employee.earnings.map((row) => ({ ...row })),
    deductionsRows: employee.deductionsRows.map((row) => ({ ...row })),
  };
}

export function BuildSlipsForm({ run, employees, defaults }: BuildSlipsFormProps) {
  const router = useRouter();
  const [employeeState, setEmployeeState] = useState<EmployeeState[]>(() =>
    employees.map(initialEmployee),
  );
  const [earningsHeads, setEarningsHeads] = useState<string[]>(
    () => employees[0]?.earnings.map((row) => row.label) ?? [],
  );
  const [deductionHeads, setDeductionHeads] = useState<string[]>(
    () => employees[0]?.deductionsRows.map((row) => row.label) ?? [],
  );
  const [newEarningHead, setNewEarningHead] = useState("");
  const [newDeductionHead, setNewDeductionHead] = useState("");
  const [slipDefaults, setSlipDefaults] = useState<SlipDefaults>({ ...defaults });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selected = employeeState.filter((employee) => employee.selected);
  const selectedNames = selected.map((employee) => employee.employeeName);

  function toggleEmployee(employeeId: string) {
    setEmployeeState((previous) =>
      previous.map((employee) =>
        employee.employeeId === employeeId
          ? { ...employee, selected: !employee.selected }
          : employee,
      ),
    );
  }

  function changeAttendance(employeeId: string, key: keyof Attendance, value: string) {
    const amount = Number(value);
    setEmployeeState((previous) =>
      previous.map((employee) =>
        employee.employeeId === employeeId
          ? {
              ...employee,
              attendance: {
                ...employee.attendance,
                [key]: Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0,
              },
            }
          : employee,
      ),
    );
  }

  function changeAmount(kind: HeadKind, employeeId: string, index: number, value: string) {
    const amount = Number(value);
    const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
    setEmployeeState((previous) =>
      previous.map((employee) =>
        employee.employeeId === employeeId
          ? {
              ...employee,
              [kind]: employee[kind].map((row, rowIndex) =>
                rowIndex === index ? { label: row.label, amount: safeAmount } : row,
              ),
            }
          : employee,
      ),
    );
  }

  function addHead(kind: HeadKind, heads: string[], rawLabel: string, clear: () => void) {
    const label = rawLabel.trim();
    if (!label) {
      setError("Enter a head label first.");
      return;
    }
    if (heads.includes(label)) {
      setError(`The head "${label}" already exists.`);
      return;
    }
    setError("");
    if (kind === "earnings") setEarningsHeads((previous) => [...previous, label]);
    else setDeductionHeads((previous) => [...previous, label]);
    setEmployeeState((previous) =>
      previous.map((employee) => ({
        ...employee,
        [kind]: [...employee[kind], { label, amount: 0 }],
      })),
    );
    clear();
  }

  function removeHead(kind: HeadKind, index: number) {
    if (kind === "earnings") setEarningsHeads((previous) => previous.filter((_, i) => i !== index));
    else setDeductionHeads((previous) => previous.filter((_, i) => i !== index));
    setEmployeeState((previous) =>
      previous.map((employee) => ({
        ...employee,
        [kind]: employee[kind].filter((_, i) => i !== index),
      })),
    );
  }

  function changeDefault(key: keyof SlipDefaults, value: string) {
    setSlipDefaults((previous) => ({ ...previous, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (selected.length === 0) {
      setError("Select at least one employee.");
      return;
    }
    if (!slipDefaults.payDate.trim() || !slipDefaults.place.trim() || !slipDefaults.signatory.trim()) {
      setError("Pay date, place and signatory are required.");
      return;
    }
    for (const employee of selected) {
      for (const row of [...employee.earnings, ...employee.deductionsRows]) {
        if (!Number.isFinite(row.amount) || row.amount < 0) {
          setError(`Enter a valid amount for ${employee.employeeName}.`);
          return;
        }
      }
    }

    // Only the visible head amounts, attendance and slip defaults are posted.
    // Gross, deductions and net are always recomputed by the generate API.
    const body: GenerateRequest = {
      payrollRunId: run.id,
      defaults: {
        ...slipDefaults,
        payDate: slipDefaults.payDate.trim(),
        place: slipDefaults.place.trim(),
        signatory: slipDefaults.signatory.trim(),
      },
      employees: selected.map((employee) => ({
        employeeId: employee.employeeId,
        attendance: employee.attendance,
        earnings: earningsHeads.map((label, index) => ({
          label,
          amount: employee.earnings[index]?.amount ?? 0,
        })),
        deductionsRows: deductionHeads.map((label, index) => ({
          label,
          amount: employee.deductionsRows[index]?.amount ?? 0,
        })),
      })),
    };

    setSubmitting(true);
    try {
      const response = await fetch("/api/payslips/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        detail?: string;
      };
      if (!response.ok) {
        setError(result.error || "Failed to generate salary slips.");
        return;
      }
      router.push(`/internal/payslips?run_id=${encodeURIComponent(run.id)}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to generate salary slips.");
    } finally {
      setSubmitting(false);
    }
  }

  const cellClass =
    "w-full rounded-xl border border-[#dfe6dc] bg-white px-3 py-2 text-sm outline-none focus:border-[#6f8c3b]";
  const labelClass = "block text-xs font-bold uppercase tracking-[0.12em] text-[#6f8c3b]";

  return (
    <form className="space-y-6" onSubmit={submit}>
      <section className="rounded-2xl border border-[#dfe6dc] bg-white p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#6f8c3b]">
          Step 1 · {run.periodName}
        </p>
        <h2 className="mt-2 text-xl font-semibold">Employees &amp; attendance</h2>
        <p className="mt-1 text-sm text-[#5d6b60]">
          Select the employees whose slips should be built. Head amounts apply to selected employees only.
        </p>
        <div className="mt-4 space-y-3">
          {employeeState.map((employee) => (
            <div
              className="rounded-2xl border border-[#dfe6dc] p-4"
              data-testid={`employee-${employee.employeeId}`}
              key={employee.employeeId}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    checked={employee.selected}
                    className="mt-1 h-4 w-4 accent-[#6f8c3b]"
                    data-testid={`select-${employee.employeeId}`}
                    onChange={() => toggleEmployee(employee.employeeId)}
                    type="checkbox"
                  />
                  <span>
                    <strong className="block">{employee.employeeName}</strong>
                    <small className="text-xs text-[#5d6b60]">
                      {employee.department || "Department"} · {employee.designation || "Designation"}
                    </small>
                  </span>
                </label>
                <p className="text-sm text-[#5d6b60]">
                  Line gross <strong className="text-[#15221b]">₹{formatNumber(employee.gross)}</strong>
                </p>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {ATTENDANCE_FIELDS.map(({ key, label }) => (
                  <label className={labelClass} key={key}>
                    {label}
                    <input
                      aria-label={`${label} for ${employee.employeeName}`}
                      className={`${cellClass} mt-1 font-normal normal-case tracking-normal text-[#15221b]`}
                      data-testid={`attendance-${key}-${employee.employeeId}`}
                      min={0}
                      onChange={(event) => changeAttendance(employee.employeeId, key, event.target.value)}
                      step={1}
                      type="number"
                      value={employee.attendance[key]}
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-[#dfe6dc] bg-white p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#6f8c3b]">Step 2 · Heads</p>
        <h2 className="mt-2 text-xl font-semibold">Shared earnings &amp; deductions</h2>
        <p className="mt-1 text-sm text-[#5d6b60]">
          Head labels are shared across the run. Amounts are authoritative — totals are recomputed on the server.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#dfe6dc] text-left">
                <th className="py-2 pr-4">Head</th>
                {selected.map((employee) => (
                  <th className="py-2 pr-4" key={employee.employeeId}>{employee.employeeName}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr><td className="pt-4 font-bold text-[#6f8c3b]" colSpan={selected.length + 1}>Earnings</td></tr>
              {earningsHeads.map((label, index) => (
                <tr key={`earning-${label}-${index}`}>
                  <td className="py-2 pr-4">
                    <span className="block">{label}</span>
                    <button
                      className="text-xs text-[#6f8c3b] underline"
                      onClick={() => removeHead("earnings", index)}
                      type="button"
                    >
                      Remove head
                    </button>
                  </td>
                  {selected.map((employee) => (
                    <td className="py-2 pr-4" key={employee.employeeId}>
                      <input
                        aria-label={`${label} for ${employee.employeeName}`}
                        className={cellClass}
                        data-testid={`amount-earnings-${index}-${employee.employeeId}`}
                        min={0}
                        onChange={(event) =>
                          changeAmount("earnings", employee.employeeId, index, event.target.value)
                        }
                        step={0.01}
                        type="number"
                        value={employee.earnings[index]?.amount ?? 0}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              <tr><td className="pt-4 font-bold text-[#6f8c3b]" colSpan={selected.length + 1}>Deductions</td></tr>
              {deductionHeads.map((label, index) => (
                <tr key={`deduction-${label}-${index}`}>
                  <td className="py-2 pr-4">
                    <span className="block">{label}</span>
                    <button
                      className="text-xs text-[#6f8c3b] underline"
                      onClick={() => removeHead("deductionsRows", index)}
                      type="button"
                    >
                      Remove head
                    </button>
                  </td>
                  {selected.map((employee) => (
                    <td className="py-2 pr-4" key={employee.employeeId}>
                      <input
                        aria-label={`${label} for ${employee.employeeName}`}
                        className={cellClass}
                        data-testid={`amount-deductions-${index}-${employee.employeeId}`}
                        min={0}
                        onChange={(event) =>
                          changeAmount("deductionsRows", employee.employeeId, index, event.target.value)
                        }
                        step={0.01}
                        type="number"
                        value={employee.deductionsRows[index]?.amount ?? 0}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <input
              aria-label="New earning head"
              className={cellClass}
              onChange={(event) => setNewEarningHead(event.target.value)}
              placeholder="New earning head"
              value={newEarningHead}
            />
            <button
              className="rounded-xl bg-white/55 backdrop-blur-md border border-white/70 text-[#27312d] shadow-[0_8px_24px_rgba(39,49,45,0.08)] hover:bg-white/75 hover:shadow-[0_10px_28px_rgba(39,49,45,0.12)] px-3 py-2 text-xs font-bold "
              onClick={() => addHead("earnings", earningsHeads, newEarningHead, () => setNewEarningHead(""))}
              type="button"
            >
              Add earning head
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              aria-label="New deduction head"
              className={cellClass}
              onChange={(event) => setNewDeductionHead(event.target.value)}
              placeholder="New deduction head"
              value={newDeductionHead}
            />
            <button
              className="rounded-xl bg-white/55 backdrop-blur-md border border-white/70 text-[#27312d] shadow-[0_8px_24px_rgba(39,49,45,0.08)] hover:bg-white/75 hover:shadow-[0_10px_28px_rgba(39,49,45,0.12)] px-3 py-2 text-xs font-bold "
              onClick={() =>
                addHead("deductionsRows", deductionHeads, newDeductionHead, () => setNewDeductionHead(""))
              }
              type="button"
            >
              Add deduction head
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#dfe6dc] bg-white p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#6f8c3b]">Step 3 · Defaults</p>
        <h2 className="mt-2 text-xl font-semibold">Slip defaults</h2>
        <p className="mt-1 text-sm text-[#5d6b60]">
          Values used when an employee record does not supply the field.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {SLIP_FIELDS.map(({ key, label }) => (
            <label className={labelClass} key={key}>
              {label}
              <input
                className={`${cellClass} mt-1 font-normal normal-case tracking-normal text-[#15221b]`}
                data-testid={`default-${key}`}
                onChange={(event) => changeDefault(key, event.target.value)}
                required
                type={key === "payDate" ? "date" : "text"}
                value={slipDefaults[key]}
              />
            </label>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {FALLBACK_FIELDS.map(({ key, label }) => (
            <label className={labelClass} key={key}>
              {label}
              <input
                className={`${cellClass} mt-1 font-normal normal-case tracking-normal text-[#15221b]`}
                data-testid={`default-${key}`}
                onChange={(event) => changeDefault(key, event.target.value)}
                type="text"
                value={slipDefaults[key]}
              />
            </label>
          ))}
        </div>
      </section>

      <div
        className="rounded-2xl border border-[#dfe6dc] bg-[#f2f3ed] p-4 text-sm text-[#5d6b60]"
        data-testid="regeneration-warning"
        role="alert"
      >
        <strong className="text-[#15221b]">Regenerating slips replaces existing slips.</strong>{" "}
        {selectedNames.length
          ? `This will replace the slips for ${selectedNames.join(", ")}. Employees not selected are left untouched.`
          : "No employees are selected."}
      </div>

      {error ? (
        <p className="rounded-2xl bg-[#fff0ed] px-4 py-3 text-sm text-[#a33a2b]" data-testid="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          className="rounded-2xl bg-white/55 backdrop-blur-md border border-white/70 text-[#27312d] shadow-[0_8px_24px_rgba(39,49,45,0.08)] hover:bg-white/75 hover:shadow-[0_10px_28px_rgba(39,49,45,0.12)] px-5 py-3 text-sm font-bold  disabled:cursor-not-allowed disabled:opacity-60"
          data-testid="submit-generate"
          disabled={submitting}
          type="submit"
        >
          {submitting ? "Generating…" : `Generate ${selected.length} slip${selected.length === 1 ? "" : "s"}`}
        </button>
        <span className="text-xs text-[#6f8c3b]">Unselected employees keep their existing slips.</span>
      </div>
    </form>
  );
}
