"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MoreOptions } from "./more-options";

type Field = { name: string; label: string; type?: string; required?: boolean; options?: string[] };

function isToggleField(f: Field) {
  return f.name === "is_active" || /\(1\/0\)\s*$/.test(f.label);
}

function displayLabel(f: Field) {
  return isToggleField(f) ? f.label.replace(/\s*\(1\/0\)\s*$/, "") || "Active" : f.label;
}

function toggleLabels(f: Field) {
  return displayLabel(f) === "Active" ? { on: "Active", off: "Inactive" } : { on: "Yes", off: "No" };
}

export function QuickCreateForm({ endpoint, fields, title }: { endpoint: string; fields: Field[]; title?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setLoading(true);
    setMessage("");
    setFailed(false);
    const fd = new FormData(form);
    const body: Record<string, string | null> = {};
    for (const f of fields) {
      const v = fd.get(f.name) as string | null;
      body[f.name] = v === "" ? null : v;
    }
    const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const text = await res.text();
    let json: { error?: string } = {};
    try { json = text ? JSON.parse(text) : {}; } catch { json = { error: text || "Failed" }; }
    setLoading(false);
    if (!res.ok) {
      setFailed(true);
      setMessage(json.error ?? "Failed");
      return;
    }
    setMessage("Created successfully.");
    form.reset();
    router.refresh();
  }

  function renderField(f: Field) {
    const toggle = toggleLabels(f);
    return (
      <label className="text-sm font-semibold text-[#334536]" key={f.name}>
        {displayLabel(f)}
        {f.options ? (
          <select className="mt-2 w-full rounded-xl border border-[#d6e1ce] px-3 py-2 text-sm" name={f.name} required={f.required}>
            <option value="">Select</option>
            {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : isToggleField(f) ? (
          <select className="mt-2 w-full rounded-xl border border-[#d6e1ce] px-3 py-2 text-sm" name={f.name} required={f.required}>
            <option value="">Select</option>
            <option value="1">{toggle.on}</option>
            <option value="0">{toggle.off}</option>
          </select>
        ) : (
          <input
            className="mt-2 w-full rounded-xl border border-[#d6e1ce] px-3 py-2 text-sm"
            name={f.name}
            required={f.required}
            type={f.type || "text"}
          />
        )}
      </label>
    );
  }

  const primaryFields = fields.filter((f) => f.required || isToggleField(f));
  const optionalFields = fields.filter((f) => !f.required && !isToggleField(f));

  return (
    <form className="space-y-3" onSubmit={handleSubmit}>
      <p className="text-sm font-semibold text-[#334536]">{title ?? "Add a record"}</p>
      <p className="text-xs text-[#66766a]">Required fields stay visible. Optional details are under More options. Use the Yes/No or Active/Inactive choice where offered, or leave it blank for the default. The register refreshes after a successful add.</p>
      <div className="grid gap-3 md:grid-cols-3">
        {primaryFields.map(renderField)}
      </div>
      {optionalFields.length ? (
        <MoreOptions label="More options">
          <div className="grid gap-3 md:grid-cols-3">
            {optionalFields.map(renderField)}
          </div>
        </MoreOptions>
      ) : null}
      {message ? <p className={`rounded-2xl px-4 py-3 text-sm ${failed ? "bg-[#fff0ed] text-[#a33a2b]" : "bg-[#eef6df] text-[#4e741d]"}`}>{message}</p> : null}
      <button className="rounded-2xl bg-white/55 backdrop-blur-md border border-white/70 text-[#27312d] shadow-[0_8px_24px_rgba(39,49,45,0.08)] hover:bg-white/75 hover:shadow-[0_10px_28px_rgba(39,49,45,0.12)] px-5 py-3 text-sm font-bold  disabled:opacity-60" disabled={loading} type="submit">
        {loading ? "Adding…" : "Add record"}
      </button>
    </form>
  );
}
