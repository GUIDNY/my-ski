import { createServerClient } from "@/lib/supabase-server";
import { flightSell } from "@/lib/flight-margin";

/*
 * The last price we saw for a direct flight Tel Aviv - Lyon, Saturday to
 * Saturday, for every week: for "the package with a flight" on /packages and in
 * llms.txt. An estimate with the day it was checked, never a quote: the price
 * that counts is the live check at the booking. Read only, from the checks the
 * site already makes. A check older than DAYS days is not shown.
 */
const DAYS = 10;
const plusWeek = (iso: string) => new Date(Date.parse(iso) + 7 * 864e5).toISOString().slice(0, 10);

/** per ticket, there and back, our 25 included (use flightUnit() for the number of tickets) */
export type WeekFlight = { price: number; checked: string };

/** by the Saturday's ISO date; empty when the database doesn't answer */
export async function loadWeekFlights(weeks: string[]): Promise<Map<string, WeekFlight>> {
  const out = new Map<string, WeekFlight>();
  if (!weeks.length) return out;
  const { data, error } = await createServerClient().from("flight_price_cache")
    .select("checkin,checkout,price_eur,checked_at")
    .eq("origin", "TLV").eq("dest", "LYS").eq("nonstop", true).not("price_eur", "is", null)
    .in("checkin", weeks)
    .gte("checked_at", new Date(Date.now() - DAYS * 864e5).toISOString())
    .order("checked_at", { ascending: true });
  if (error || !data) return out;
  for (const r of data as { checkin: string; checkout: string; price_eur: number; checked_at: string }[]) {
    const price = flightSell(r.price_eur);
    // the newest check of the exact week wins
    if (price && r.checkout === plusWeek(r.checkin)) out.set(r.checkin, { price: Math.round(price), checked: r.checked_at.slice(0, 10) });
  }
  return out;
}
