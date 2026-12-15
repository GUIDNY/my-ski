import { createServerClient } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";

/*
 * Idan 15.12.2026: a transfer booked by hand with another supplier (Cool Runnings and the like),
 * added from the admin so every ride is in one list. Admin only. Nothing is booked or charged here.
 */
const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n) || null;
const day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : null);
const time = (v: unknown) => (/^\d{2}:\d{2}$/.test(String(v ?? "")) ? String(v) : null);

export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  const name = str(b.customer_name, 120), supplier = str(b.supplier, 60);
  const direction = ["outbound", "return", "both"].includes(b.direction) ? b.direction : null;
  if (!name || !supplier || !direction) return NextResponse.json({ error: "חסרים שם, ספק או כיוון" }, { status: 400 });
  const out = direction !== "return", ret = direction !== "outbound";
  if ((out && !day(b.outbound_date)) || (ret && !day(b.return_date))) return NextResponse.json({ error: "חסר תאריך" }, { status: 400 });
  const row = {
    direction, customer_name: name, customer_phone: str(b.customer_phone, 40), customer_email: str(b.customer_email, 120),
    airport: ["GVA", "LYS", "CMF"].includes(b.airport) ? b.airport : null, passengers: Math.max(1, Math.min(60, Number(b.passengers) || 1)),
    outbound_date: out ? day(b.outbound_date) : null, outbound_time: out ? time(b.outbound_time) : null, outbound_flight: out ? str(b.outbound_flight, 20) : null,
    return_date: ret ? day(b.return_date) : null, return_time: ret ? time(b.return_time) : null, return_flight: ret ? str(b.return_flight, 20) : null,
    total_price: Number(b.total_price) > 0 ? Number(b.total_price) : null, supplier_cost: Number(b.supplier_cost) > 0 ? Number(b.supplier_cost) : null,
    supplier, supplier_ref: str(b.supplier_ref, 120), notes: str(b.notes, 500),
    resort_slug: "val-thorens", status: "confirmed", is_elal: false,
  };
  const db = createServerClient();
  const { data, error } = await db.from("transfers").insert(row).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
