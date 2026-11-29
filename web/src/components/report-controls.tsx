import { PrintButton } from "./print-button";
import { reportRangeQuery, type ReportRange } from "../lib/report-range";

// Preset links are built on the server from the same from/to query keys the GET
// form submits. No client state, no third key: each preset is just a bookmarkable
// URL that the existing parser reads exactly like a hand-entered range. The dates
// come from Asia/Kolkata, the timezone every order date in this report uses.
function presetQueries() {
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "numeric",
    timeZone: "Asia/Kolkata",
    year: "numeric",
  }).formatToParts(new Date());
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value);
  const year = part("year");
  const month = part("month");
  const day = part("day");
  const pad = (value: number) => String(value).padStart(2, "0");
  const iso = (value: Date) => value.toISOString().slice(0, 10);

  return {
    // Cleared date inputs submit empty values, so "All time" uses those too.
    allTime: reportRangeQuery({ from: "", to: "" }),
    lastMonth: reportRangeQuery({
      from: iso(new Date(Date.UTC(year, month - 2, 1))),
      to: iso(new Date(Date.UTC(year, month - 1, 0))),
    }),
    thisMonth: reportRangeQuery({
      from: `${year}-${pad(month)}-01`,
      to: `${year}-${pad(month)}-${pad(day)}`,
    }),
  };
}

// The report header: which period these figures cover, and the ways to take them
// away.
//
// Deliberately a plain GET form rather than a client component with state. The
// range ends up in the query string, which means the screen is bookmarkable and
// shareable, the browser back button behaves, the page works with JavaScript
// disabled, and there is no state to fall out of sync with the URL. The
// consequence worth stating: changing the range is a navigation, not an instant
// toggle, so it costs a server render. For a report that aggregates the whole
// order book that is the right trade, and it is the same trade every other
// filtered screen in this system makes.
export function ReportControls({
  downloadHref,
  range,
}: {
  downloadHref: string;
  range: ReportRange;
}) {
  const presets = presetQueries();
  const presetClass =
    "rounded-full border border-[#d6e1ce] bg-white px-4 py-2 text-xs font-bold text-[#4f6254] transition hover:border-[#9db56a] hover:text-[#15221b]";

  return (
    <section
      // Hidden when printing. The window a reader is looking at is printed; the
      // controls that chose it are not. Kept out of print with one class rather
      // than a whole print stylesheet.
      className="print:hidden mt-6 rounded-2xl border border-[#e3e9dd] bg-[#f7faf4] p-4"
    >
      <div className="flex flex-wrap items-end gap-4">
        <form action="/sales/reports" className="flex flex-wrap items-end gap-3" method="get">
          <div>
            <label
              className="block text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#819083]"
              htmlFor="report-from"
            >
              From
            </label>
            <input
              className="mt-1 rounded-lg border border-[#d6e1ce] bg-white px-3 py-2 text-sm text-[#15221b]"
              id="report-from"
              max={range.to ?? undefined}
              name="from"
              type="date"
              defaultValue={range.from ?? ""}
            />
          </div>
          <div>
            <label
              className="block text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#819083]"
              htmlFor="report-to"
            >
              To
            </label>
            <input
              className="mt-1 rounded-lg border border-[#d6e1ce] bg-white px-3 py-2 text-sm text-[#15221b]"
              id="report-to"
              min={range.from ?? undefined}
              name="to"
              type="date"
              defaultValue={range.to ?? ""}
            />
          </div>
          <button
            className="rounded-full bg-white/55 backdrop-blur-md border border-white/70 text-[#27312d] shadow-[0_8px_24px_rgba(39,49,45,0.08)] hover:bg-white/75 hover:shadow-[0_10px_28px_rgba(39,49,45,0.12)] px-4 py-2 text-xs font-bold  transition hover:bg-white/75 disabled:cursor-not-allowed disabled:opacity-60"
            type="submit"
          >
            Apply range
          </button>
          {/* Presets sit with the inputs they fill. Each is a plain GET link with
              only from/to, so a preset is as shareable and re-loadable as a range
              typed by hand. */}
          <div aria-label="Date presets" className="flex flex-wrap items-center gap-2">
            <span className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#819083]">
              Presets
            </span>
            <a className={presetClass} href={`/sales/reports${presets.thisMonth}`}>
              This month
            </a>
            <a className={presetClass} href={`/sales/reports${presets.lastMonth}`}>
              Last month
            </a>
            <a className={presetClass} href={`/sales/reports${presets.allTime}`}>
              All time
            </a>
          </div>
        </form>

        <div className="ml-auto flex flex-wrap items-center gap-3">
          {/* The download carries the same from and to as the screen, built from the
              same parser, so the file always matches the page it was taken from. */}
          <a
            className="rounded-full border border-[#9db56a] bg-white px-4 py-2 text-xs font-bold text-[#4e741d] transition hover:bg-[#eef4e6]"
            download
            href={downloadHref}
          >
            Download Excel
          </a>
          <PrintButton />
        </div>
      </div>

      <p className="mt-3 text-xs text-[#819083]">
        Order date is Asia/Kolkata, and both ends of the range are included. Leave either
        box empty for an open-ended range.
      </p>
    </section>
  );
}

// Where the "download this as Excel" link points, given the range on screen.
export function reportExportHref(range: ReportRange): string {
  return `/api/reports/export${reportRangeQuery(range)}`;
}
