import { createServerClient } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";
import { guestView } from "@/lib/checkin";
import { orderApartments } from "@/lib/order-apartments";

// Public lookup of an order by its personal-area code.
export async function GET(_: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const db = createServerClient();
  const { code } = await params;
  const { data, error } = await db
    .from("orders")
    .select("code, apartment_id, apartment_name, extra_apartment_id, extra_apartment_name, area, checkin, checkout, guests, nights, ski_pass, transfer, equipment, flight, flight_details, transfer_details, ops, cancel, service, total_eur, status, customer_name, group_id, share_amount, shares_total")
    .eq("code", code.toLowerCase())
    .single();
  if (error || !data) return NextResponse.json({ error: "not found" }, { status: 404 });
  const apartments = (await orderApartments(db, [data]))[data.code] ?? [];
  const images = apartments.flatMap(a => a.images).slice(0, 12);
  // split-payment progress, so a guest who opens the personal area by code sees
  // how many friends paid and gets the payment link to send them
  let group: { code: string; shares_total: number; shares_paid: number } | null = null;
  if (data.group_id) {
    const [{ data: g }, { data: gOrders }] = await Promise.all([
      db.from("booking_groups").select("code, shares_total").eq("id", data.group_id).single(),
      db.from("orders").select("status").eq("group_id", data.group_id),
    ]);
    if (g) group = { code: g.code, shares_total: g.shares_total, shares_paid: (gOrders ?? []).filter(o => o.status === "hold" || o.status === "approved").length };
  }
  const { ops, apartment_id: _a, extra_apartment_id: _b, group_id: _g, ...rest } = data;
  void _a; void _b; void _g;
  return NextResponse.json({ ...rest, ...guestView(ops), apartment: { images }, apartments, group });
}
