import { createServerClient } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { listBookings } from "@/lib/winteride";
import { awaitsWinteride, freshStatus } from "@/lib/order-transfer";
import { transferHoldLink } from "@/lib/transfer-pay";

export async function GET(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const db = createServerClient();
  const { data, error } = await db
    .from("transfers")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // bookings that still wait for Winteride's office: ask how they stand now (no answer = keep what we have)
  const waiting = (data ?? []).filter(awaitsWinteride);
  if (waiting.length) {
    const list = await listBookings().catch(() => []);
    for (const t of waiting) {
      const status = freshStatus(t, list);
      if (!status) continue;
      const { error: e } = await db.from("transfers").update({ winteride_status: status })
        .eq("id", t.id).eq("status", "confirmed").eq("winteride_status", t.winteride_status);
      if (!e) t.winteride_status = status;
    }
  }
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const db = createServerClient();
  const body = await req.json();
  // a public form: what only the admin screens set can't come from it
  for (const k of ["id", "status", "order_id", "draft", "booking_started_at", "winteride_ref", "winteride_booking_id", "winteride_status",
    "pay_tx_uid", "pay_status", "pay_amount", "pay_currency", "pay_card", "paid_at", "supplier", "supplier_ref", "supplier_cost"]) delete body[k];
  const { data, error } = await db.from("transfers").insert(body).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // Idan 15.12.2026: the customer leaves a card. PayPlus only holds it; it is charged when the admin approves.
  const origin = req.headers.get("origin") || `https://${req.headers.get("host")}`;
  const pay_url = await transferHoldLink(origin, data);
  return NextResponse.json({ ...data, pay_url }, { status: 201 });
}
