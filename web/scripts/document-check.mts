// Checks for the server-rendered business documents (quotations, orders,
// invoices, purchase orders). Run from web/ with:
//
//   npx tsx scripts/document-check.mts
//
// Later tasks append their own checks to this file: add a `check(...)` call in
// main() below and keep the existing company constants check first.
import { COMPANY } from "../src/lib/company";

const failures: string[] = [];
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  ${detail}` : ""}`);
  if (!ok) failures.push(name);
}

function main() {
  // The letterhead already printed by the order, invoice and purchase-order
  // screens. These strings are pinned so the PDFs cannot drift from them.
  const expected = [
    ["name", "QSA Industries"],
    ["tagline", "Poultry feed manufacturer"],
    ["gstin", "27AAAAA0000A1Z5"],
    ["phone", "+91 00000 00000"],
    ["email", "info@qsa-industries.in"],
    ["markBackground", "#e3ece4"],
    ["markColor", "#58765d"],
  ] as const;

  const mismatches = expected
    .filter(([field, value]) => COMPANY[field] !== value)
    .map(([field, value]) => `${field}: expected ${JSON.stringify(value)}, got ${JSON.stringify(COMPANY[field])}`);

  check("company constants match the existing letterhead", mismatches.length === 0, mismatches.join("; "));

  console.log("");
  if (failures.length) {
    console.log(`${failures.length} FAILED: ${failures.join("; ")}`);
    process.exit(1);
  }
  console.log("all document checks passed");
}

main();
