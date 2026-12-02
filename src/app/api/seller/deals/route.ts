import { NextRequest, NextResponse } from "next/server";
import { sellerAccess } from "@/lib/api-auth";
import { createServerClient } from "@/lib/supabase-server";
import { flightSell, flightUnit, isGroupFlight } from "@/lib/flight-margin";

/*
 * The cheapest weeks to offer, for the seller's home ("מה הכי זול שלכם?"): every
 * Saturday-to-Saturday week in the next ~5 months, and for 2, 3 and 4 people the
 * cheapest open agency apartment that fits them, plus the cheapest DIRECT flight to
 * Lyon or Geneva we already checked for exactly that week, at the price we sell it
 * (from 3 tickets with the group margin, an estimate), and the 6-day Val Thorens adult ski
 * pass from the site's list. Per person = apartment ÷ people + flight + ski pass (Idan, 2.12:
 * the full price); transfer and equipment are left out (the page says so). Nothing here asks Ignav or Google: it only reads what the site saved.
 * The page links each line to the site's search for that week and group size,
 * where the full package (ski pass, transfer, gear) is priced and a quote is made.
 */
export const dynamic = "force-dynamic";

type Week = { week: string; price: number };
const GROUPS = [2, 3, 4] as const;

export async function GET(req: NextRequest) {
  const access = await sellerAccess(req);
  if (access instanceof NextResponse) return access;
  const db = createServerClient();
  const now = Date.now();
  const from = new Date(now + 2 * 864e5).toISOString().slice(0, 10);
  const to = new Date(now + 160 * 864e5).toISOString().slice(0, 10);
  const [{ data: apts, error }, { data: flights }, { data: passes }] = await Promise.all([
    db.from("apartments").select("name, max_guests, available_weeks, images").eq("source", "la_cime").eq("available", true),
    db.from("flight_price_cache").select("dest, checkin, checkout, price_eur, airline, checked_at")
      .eq("nonstop", true).eq("origin", "TLV").in("dest", ["LYS", "GVA"]).gte("checkin", from).lte("checkin", to).limit(1000),
    db.from("ski_passes").select("price").eq("available", true).eq("type", "adult").eq("area", "val_thorens").eq("duration_days", 6).limit(1),
  ]);
  const pass = Math.round(Number(passes?.[0]?.price) || 0) || null;
  if (error) return NextResponse.json({ ok: false }, { status: 502 });

  // week → people → the cheapest apartment that takes them
  const best = new Map<string, Map<number, { price: number; name: string; guests: number; image: string | null }>>();
  const openCount = new Map<string, number>();
  for (const a of apts ?? []) {
    const cap = Number(a.max_guests) || 0;
    for (const w of (a.available_weeks as Week[] | null) ?? []) {
      if (!(w.week >= from && w.week <= to && w.price > 0)) continue;
      openCount.set(w.week, (openCount.get(w.week) ?? 0) + 1);
      const m = best.get(w.week) ?? new Map();
      for (const n of GROUPS) {
        if (cap < n) continue;
        const cur = m.get(n);
        if (!cur || w.price < cur.price) m.set(n, { price: w.price, name: String(a.name || ""), guests: cap, image: Array.isArray(a.images) && typeof a.images[0] === "string" ? a.images[0] : null });
      }
      best.set(w.week, m);
    }
  }

  const deals = [...best.entries()].map(([week, m]) => {
    const end = new Date(Date.parse(week + "T12:00:00Z") + 7 * 864e5).toISOString().slice(0, 10);
    const f = (flights ?? []).filter(x => x.checkin === week && x.checkout === end && Number(x.price_eur) > 0)
      .sort((a, b) => Number(a.price_eur) - Number(b.price_eur))[0];
    const sell = f ? flightSell(Number(f.price_eur)) : null;
    const groups = GROUPS.filter(n => m.has(n)).map(n => {
      const apt = m.get(n)!;
      const ticket = sell != null ? flightUnit(sell, n) : null;
      return {
        people: n, apartment: Math.round(apt.price), name: apt.name, fits: apt.guests,
        perPerson: Math.round(apt.price / n + (ticket ?? 0) + (pass ?? 0)), withFlight: ticket != null, estimate: ticket != null && isGroupFlight(n),
      };
    });
    const pic = (m.get(4) ?? m.get(3) ?? m.get(2))?.image ?? null;
    return {
      week, end, open: openCount.get(week) ?? 0, groups, image: pic,
      flight: f && sell != null ? { price: sell, dest: f.dest, airline: f.airline || "", checkedAt: f.checked_at } : null,
    };
  }).filter(d => d.groups.length).sort((a, b) => a.week.localeCompare(b.week));
  return NextResponse.json({ ok: true, deals, pass });
}
