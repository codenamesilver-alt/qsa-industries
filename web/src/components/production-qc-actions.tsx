"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "./data-panel";
import { MoreOptions } from "./more-options";
import { PdfHelp } from "./pdf-help";
import type { ProductionRunRow } from "../lib/data";

export function ProductionQcActions({
  runs,
  currentUserId,
  role,
}: {
  runs: ProductionRunRow[];
  currentUserId: string;
  role: string;
}) {
  const router = useRouter();
  // production_runs_update_internal is not an own-rows policy. Its row filter
  // reads: admin and qc_staff may update any run, and a production_manager may
  // update only a run they created. Filtering to "mine or admin" therefore hid
  // every run from a qc_staff user, who is precisely the person whose job is to
  // clear the pending queue someone else created.
  const seesEveryRun = role === "admin" || role === "qc_staff";
  const editableRuns = runs.filter((run) => seesEveryRun || run.created_by === currentUserId);
  const pendingCount = editableRuns.filter((run) => run.qc_status === "pending").length;
  // UI ordering only: pending runs come first, without touching the source query.
  const orderedRuns = [...editableRuns].sort((a, b) => Number(b.qc_status === "pending") - Number(a.qc_status === "pending"));
  const [runId, setRunId] = useState(orderedRuns[0]?.id ?? "");
  const [qcStatus, setQcStatus] = useState<ProductionRunRow["qc_status"]>(orderedRuns[0]?.qc_status ?? "pending");
  const [qcNotes, setQcNotes] = useState(orderedRuns[0]?.qc_notes ?? "");
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  function selectRun(id: string) {
    setRunId(id);
    const run = editableRuns.find((candidate) => candidate.id === id);
    setQcStatus(run?.qc_status ?? "pending");
    setQcNotes(run?.qc_notes ?? "");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!runId) return;
    setLoading(true);
    setMessage("");
    setFailed(false);
    const res = await fetch("/api/production/qc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ run_id: runId, qc_status: qcStatus, qc_notes: qcNotes || null }),
    });
    const json = await res.json();
    const error = res.ok ? null : { message: json.error ?? "Failed" };
    setLoading(false);
    if (error) {
      setMessage(error.message);
      setFailed(true);
      return;
    }
    setMessage("QC status updated.");
    router.refresh();
  }

  const help = (
    <MoreOptions label="More options">
      <PdfHelp guide="09-production-qc" />
    </MoreOptions>
  );

  if (!pendingCount) {
    return (
      <div className="space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-[0.16em] text-[#6f8c3b]">Record QC verdict</h3>
        <EmptyState message="Nothing is waiting for a verdict. Production managers record runs on the Production page; verdicts are recorded here once a run is pending." />
        {help}
      </div>
    );
  }

  const selectedRun = editableRuns.find((run) => run.id === runId);
  const canChangeQc = selectedRun?.qc_status === "pending";

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <h3 className="text-sm font-bold uppercase tracking-[0.16em] text-[#6f8c3b]">Record QC verdict</h3>
      <p className="rounded-2xl bg-[#f5f7f2] px-4 py-3 text-sm text-[#5d6b60]">
        {pendingCount} run{pendingCount === 1 ? "" : "s"} awaiting a verdict. A verdict is final: once a run is passed or
        failed the database refuses any further QC change to it.
      </p>
      <label className="block text-sm font-semibold text-[#334536]">
        Production run
        <select
          className="mt-2 w-full rounded-2xl border border-[#d6e1ce] bg-white px-4 py-3 text-sm font-normal"
          onChange={(event) => selectRun(event.target.value)}
          value={runId}
        >
          {orderedRuns.map((run) => (
            <option key={run.id} value={run.id}>
              {run.run_date} · {run.products?.sku ?? run.product_id} · {run.quantity_produced} {run.shift} ·{" "}
              {run.qc_status}
            </option>
          ))}
        </select>
      </label>
      {!canChangeQc ? (
        <div className="rounded-2xl bg-[#f5f7f2] px-4 py-5 text-sm text-[#5d6b60]" role="note">
          <p className="font-semibold text-[#334536]">This run is read-only</p>
          <p className="mt-2">
            A verdict is final, so a run already marked {selectedRun?.qc_status ?? "decided"} cannot be changed. Its notes
            stay on the record for review.
          </p>
        </div>
      ) : (
        <>
          <div>
            <p className="text-sm font-semibold text-[#334536]">Outcome</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <button
                aria-pressed={qcStatus === "passed"}
                className={`rounded-2xl border border-[#b9d98a] bg-[#eff8df] px-5 py-3 text-sm font-bold text-[#4e741d] transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  qcStatus === "passed" ? "ring-2 ring-[#4e741d] ring-offset-2" : ""
                }`}
                disabled={loading}
                onClick={() => setQcStatus("passed")}
                type="button"
              >
                Pass
              </button>
              <button
                aria-pressed={qcStatus === "failed"}
                className={`rounded-2xl border border-[#f2b8ad] bg-[#fff0ed] px-5 py-3 text-sm font-bold text-[#a33a2b] transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  qcStatus === "failed" ? "ring-2 ring-[#a33a2b] ring-offset-2" : ""
                }`}
                disabled={loading}
                onClick={() => setQcStatus("failed")}
                type="button"
              >
                Fail
              </button>
            </div>
            <p className="mt-2 text-xs text-[#819083]">Choose Pass or Fail. Notes are required only for Fail.</p>
          </div>
          <label className="block text-sm font-semibold text-[#334536]">
            QC notes
            <input
              className="mt-2 w-full rounded-2xl border border-[#d6e1ce] bg-white px-4 py-3 text-sm font-normal"
              onChange={(event) => setQcNotes(event.target.value)}
              required={qcStatus === "failed"}
              value={qcNotes}
            />
          </label>
          <button
            className="rounded-2xl bg-white/55 backdrop-blur-md border border-white/70 text-[#27312d] shadow-[0_8px_24px_rgba(39,49,45,0.08)] hover:bg-white/75 hover:shadow-[0_10px_28px_rgba(39,49,45,0.12)] px-5 py-3 text-sm font-bold  disabled:cursor-not-allowed disabled:opacity-60"
            disabled={loading || !runId || !canChangeQc || qcStatus === "pending"}
            type="submit"
          >
            {loading ? "Saving…" : "Record verdict"}
          </button>
        </>
      )}
      {message ? (
        <p
          className={`rounded-2xl px-4 py-3 text-sm ${
            failed ? "bg-[#fff0ed] text-[#a33a2b]" : "bg-[#eef6df] text-[#4e741d]"
          }`}
        >
          {message}
        </p>
      ) : null}
      {help}
    </form>
  );
}
