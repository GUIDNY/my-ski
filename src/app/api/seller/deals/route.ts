import { NextRequest, NextResponse } from "next/server";
import { sellerAccess } from "@/lib/api-auth";
import { createServerClient } from "@/lib/supabase-server";
import { flightSell } from "@/lib/flight-margin";

/*
 * The cheapest weeks to offer now, for the seller's home: every Saturday-to-Saturday
 * week in the next ~4 months with its cheapest open agency apartment (and how many
 * people it takes), and the cheapest DIRECT flight we already checked for exactly
 * that week (price per person as we sell it, and when it was checked). Nothing here
 * asks Ignav or Google: it only reads what the site already saved.
 */
export const dynamic = "force-dynamic";

type Week = { week: string; price: number };

export async function GET(req: NextRequest) {
  const access = await sellerAccess(req);
  if (access instanceof NextResponse) return access;
  const db = createServerClient();
  const today = new Date();
  const from = new Date(today.getTime() + 2 * 864e5).toISOString().slice(0, 10);
  const to = new Date(today.getTime() + 120 * 864e5).toISOString().slice(0, 10);
  const [{ data: apts, error }, { data: flights }] = await Promise.all([
    db.from("apartments").select("name, max_guests, available_weeks").eq("source", "la_cime").eq("available", true),
    db.from("flight_price_cache").select("dest, checkin, checkout, price_eur, airline, checked_at")
      .eq("nonstop", true).eq("origin", "TLV").in("dest", ["LYS", "GVA"]).gte("checkin", from).lte("checkin", to).limit(500),
  ]);
  if (error) return NextResponse.json({ ok: false }, { status: 502 });

  const weeks = new Map<string, { price: number; name: string; guests: number; open: number }>();
  for (const a of apts ?? []) for (const w of (a.available_weeks as Week[] | null) ?? []) {
    if (!(w.week >= from && w.week <= to && w.price > 0)) continue;
    const cur = weeks.get(w.week);
    if (!cur) weeks.set(w.week, { price: w.price, name: String(a.name || ""), guests: Number(a.max_guests) || 0, open: 1 });
    else { cur.open++; if (w.price < cur.price) Object.assign(cur, { price: w.price, name: String(a.name || ""), guests: Number(a.max_guests) || 0 }); }
  }
  const out = [...weeks.entries()].map(([week, w]) => {
    const end = new Date(Date.parse(week + "T12:00:00Z") + 7 * 864e5).toISOString().slice(0, 10);
    const f = (flights ?? []).filter(x => x.checkin === week && x.checkout === end && Number(x.price_eur) > 0)
      .sort((a, b) => Number(a.price_eur) - Number(b.price_eur))[0];
    return {
      week, end, apartment: Math.round(w.price), name: w.name, guests: w.guests, open: w.open,
      flight: f ? { price: flightSell(Number(f.price_eur)), dest: f.dest, airline: f.airline || "", checkedAt: f.checked_at } : null,
    };
  }).sort((a, b) => a.apartment - b.apartment).slice(0, 6);
  return NextResponse.json({ ok: true, deals: out });
}
