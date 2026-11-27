// The letterhead every business document shares: the screens today, and the
// generated PDFs next. One copy, because a GSTIN or phone number that differs
// between the page and its download is a compliance problem, not a typo.
//
// The values are the placeholders the order, invoice and purchase-order screens
// already print. They are centralised here, not replaced: swapping in the real
// registration details is a single edit, and until then nothing claims otherwise.
export const COMPANY = Object.freeze({
  name: "QSA Industries",
  tagline: "Poultry feed manufacturer",
  gstin: "27AAAAA0000A1Z5",
  phone: "+91 00000 00000",
  email: "info@qsa-industries.in",
  // The rounded square that stands in for the logo mark.
  markBackground: "#e3ece4",
  markColor: "#58765d",
} as const);
