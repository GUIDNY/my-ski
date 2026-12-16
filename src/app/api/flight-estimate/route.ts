import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { GROUP_FLIGHT_RULE, flightSell as sell } from "@/lib/flight-margin";

/*
 * A price RANGE for a direct flight when the live check (/api/flight-price) fails.
 * Read only: past checks saved in flight_price_cache, nonstop, checked in the last
 * DAYS days, with a check-in within WINDOW days of the asked one. The range is the
 * middle half of those prices (25th to 75th percentile), so one odd fare does not
 * stretch it; with fewer than 4 prices it is min to max. Same margin as
 * /api/flight-price (per ticket, the group rule is returned for the caller).
 * The quote engine shows it as an estimate, never in a quote's total.
 */
export const runtime = "nodejs";

const DAYS = 7;
const WINDOW = 10;
const DAY = 86_400_000;

const isAirport = (s: string) => /^[A-Z]{3}$/.test(s);
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const shift = (d: string, days: number) => new Date(Date.parse(d) + days * DAY).toISOString().slice(0, 10);

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const origin = (sp.get("origin") || "TLV").toUpperCase();
  const dest = (sp.get("dest") || "").toUpperCase();
  const checkin = sp.get("checkin") || "";
  const checkout = sp.get("checkout") || "";
  if (!isAirport(origin) || !isAirport(dest) || !isDate(checkin) || (checkout && !isDate(checkout))) {
    return NextResponse.json({ error: "invalid params" }, { status: 400 });
  }

  const db = createServerClient();
  const since = new Date(Date.now() - DAYS * DAY).toISOString();
  const { data, error } = await db.from("flight_price_cache")
    .select("price_eur, checkin, checkout, checked_at")
    .eq("origin", origin).eq("dest", dest).eq("nonstop", true)
    .not("price_eur", "is", null)
    .gte("checked_at", since)
    .gte("checkin", shift(checkin, -WINDOW)).lte("checkin", shift(checkin, WINDOW))
    .limit(200);
  if (error) return NextResponse.json({ error: "could not read past checks" }, { status: 500 });

  const prices = (data || []).map((r) => sell(r.price_eur)).filter((p): p is number => typeof p === "number" && p > 0);
  if (!prices.length) return NextResponse.json({ origin, dest, low: null, high: null, n: 0, days: DAYS, window: WINDOW });
  prices.sort((a, b) => a - b);
  const at = (q: number) => prices[Math.round(q * (prices.length - 1))];
  const [low, high] = prices.length < 4 ? [prices[0], prices[prices.length - 1]] : [at(0.25), at(0.75)];
  return NextResponse.json(
    { origin, dest, low, high, n: prices.length, days: DAYS, window: WINDOW, ...GROUP_FLIGHT_RULE },
    { headers: { "Cache-Control": "public, s-maxage=1800" } },
  );
}
