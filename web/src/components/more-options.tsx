/**
 * Server-compatible disclosure for grouping secondary actions.
 *
 * Built on the native <details>/<summary> pair, so it opens without client
 * JavaScript: no "use client" directive and no component state are needed.
 * The outer element reuses the existing glass button treatment from
 * globals.css; children render in a plain wrapper below the summary.
 */
export function MoreOptions({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <details className="glass-tab group rounded-2xl p-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">
        {label ?? "More options"}
        <span aria-hidden="true" className="text-xs text-[#819083] transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}
