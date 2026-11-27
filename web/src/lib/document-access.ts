// Who may download a business document. The HTML pages already guard their own
// screens; a PDF that answers the same URL must apply the same rule, or the
// download becomes the way around the page.
import { admitsRole, type UserRole } from "./auth";
import type { DocumentType } from "./document-model";

// The roles each document screen admits today, copied from the page guards in
// src/app so a change there is a visible change here. admins pass every list via
// admitsRole, so listing them is documentation rather than a special case.
const documentRoles: Record<DocumentType, readonly UserRole[]> = {
  "purchase-order": ["admin", "inventory_manager", "production_manager", "finance"],
  "sales-order": ["admin", "sales_rep", "sales_manager", "sales_director", "logistics", "finance", "dealer"],
  invoice: ["admin", "finance", "dealer"],
  "credit-note": ["admin", "finance"],
};

// The pages compare row.dealer_id to profile.dealer_id and fall through to
// notFound(). A row with no dealer_id is not "unowned and therefore visible": it
// denies, so a malformed or half-loaded row cannot widen a dealer's view.
function dealerIdOf(row: unknown): string | null {
  if (row && typeof row === "object" && "dealer_id" in row) {
    const value = (row as { dealer_id?: unknown }).dealer_id;
    return typeof value === "string" ? value : null;
  }
  return null;
}

export function canViewDocument(
  profile: { role: UserRole; dealer_id: string | null },
  type: DocumentType,
  row: unknown,
): boolean {
  if (!admitsRole(profile.role, documentRoles[type])) return false;
  if (profile.role !== "dealer") return true;
  if (!profile.dealer_id) return false;
  return dealerIdOf(row) === profile.dealer_id;
}
