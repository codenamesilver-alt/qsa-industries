import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getProfile } from "@/lib/auth";

export async function GET() {
  const profile = await getProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rows = await query<Record<string, unknown>>("SELECT * FROM suppliers ORDER BY created_at DESC");
  return NextResponse.json({ data: rows, error: null });
}

export async function POST(request: Request) {
  const profile = await getProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = await request.json();
  if (!b.name) return NextResponse.json({ error: "name is required" }, { status: 400 });
  const id = crypto.randomUUID();
  const isActive = b.is_active === null || b.is_active === undefined || b.is_active === "" ? 1 : Number(b.is_active);
  const leadTimeDays = b.lead_time_days === null || b.lead_time_days === undefined || b.lead_time_days === "" ? null : Number(b.lead_time_days);
  const rating = b.rating === null || b.rating === undefined || b.rating === "" ? null : Number(b.rating);
  try {
    await query(
      "INSERT INTO suppliers (id, name, contact_person, phone, email, gstin, address, payment_terms, lead_time_days, rating, is_active) VALUES (?, ?,?,?,?,?,?,?,?,?,?)",
      [id, b.name ?? null, b.contact_person ?? null, b.phone ?? null, b.email ?? null, b.gstin ?? null, b.address ?? null, b.payment_terms ?? null, leadTimeDays, rating, isActive],
    );
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Failed to create supplier";
    return NextResponse.json({ error: message }, { status: 500 });
  }
  return NextResponse.json({ data: { id }, error: null });
}
