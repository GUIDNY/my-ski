import { unstable_cache } from "next/cache";
import { createServerClient } from "@/lib/supabase-server";
import { rulesWithAirbnb } from "@/lib/airbnb-calendar";
import { takenApartmentIds } from "@/lib/inventory";
import { stayBreakdown } from "@/lib/pricing";
import { addDays } from "@/lib/intl/format";
import { SEASON_END } from "@/lib/intl/config";
import { hasDirectFlightBothWays } from "@/lib/direct-flight-days";
import { flightStays, openStays, type OpenStay } from "@/lib/open-stays";
import type { OwnApt } from "@/lib/own-weeks-server";

/*
 * The short stays that are free in our own apartments in the next weeks. Same availability
 * (takenApartmentIds) and same price (stayBreakdown, cleaning included) as the apartment page
 * and the checkout, and never a price that isn't from the live calendar.
 */
const FROM_DAYS = 5;   // a flight for tomorrow isn't a plan
const WINDOW = 45;
const BATCH = 8;       // dates checked at the same time

async function load(): Promise<OpenStay<OwnApt>[]> {
  const db = createServerClient();
  const { data, error } = await db.from("apartments").select("id,name,type,max_guests,sqm,source,price_per_night")
    .is("source", null).eq("available", true);
  if (error || !data) throw new Error("open stays: apartments query failed");
  const own = data as (OwnApt & { price_per_night: number | null })[];
  const rules = await rulesWithAirbnb(db, own.map(a => a.id));
  if (!rules) throw new Error("open stays: pricing query failed");
  const stays = flightStays(addDays(new Date().toISOString().slice(0, 10), FROM_DAYS), WINDOW, SEASON_END, hasDirectFlightBothWays);
  const taken = new Map<string, Set<string>>();
  for (let i = 0; i < stays.length; i += BATCH) {
    await Promise.all(stays.slice(i, i + BATCH).map(async s => {
      const t = await takenApartmentIds(db, s.checkin, s.checkout);
      if (!t) throw new Error("open stays: availability query failed");
      taken.set(s.checkin + s.checkout, t);
    }));
  }
  return openStays(stays, own,
    (a, s) => !taken.get(s.checkin + s.checkout)!.has(a.id),
    (a, s) => {
      const b = stayBreakdown(s.checkin, s.checkout, Number(a.price_per_night) || 0, rules.get(a.id) ?? []);
      return b.source === "airbnb" ? b.total : null;
    },
  ).map(s => ({ ...s, options: s.options.map(({ apt: { id, name, type, max_guests, sqm, source }, price }) => ({ apt: { id, name, type, max_guests, sqm, source }, price })) }));
}

const cached = unstable_cache(load, ["open-stays-v1"], { revalidate: 900 });

/** [] when the prices or the calendars can't be read */
export async function loadOpenStays(): Promise<OpenStay<OwnApt>[]> {
  try { return await cached(); } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return [];
  }
}
