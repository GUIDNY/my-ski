import { unstable_cache } from "next/cache";
import { createServerClient } from "@/lib/supabase-server";
import { rulesWithAirbnb } from "@/lib/airbnb-calendar";
import { takenApartmentIds } from "@/lib/inventory";
import { stayBreakdown } from "@/lib/pricing";
import { addDays } from "@/lib/intl/format";
import { SEASON_END } from "@/lib/intl/config";
import type { Apartment } from "@/types";

/*
 * Our own apartments, Saturday to Saturday: the free weeks of each one and
 * what the week costs. They are priced by the night, so the weekly prices of
 * the agency apartments (available_weeks) don't know them. Same availability
 * (takenApartmentIds) and same price (stayBreakdown, cleaning included) as
 * the apartment page and the checkout.
 */

export type OwnApt = Pick<Apartment, "id" | "name" | "type" | "max_guests" | "sqm" | "source">;
/** an apartment of ours with its free Saturday weeks, in the shape of the agency's available_weeks */
export type OwnRow = OwnApt & { available_weeks: { week: string; price: number }[] };

async function load(): Promise<OwnRow[]> {
  const db = createServerClient();
  const { data, error } = await db.from("apartments").select("id,name,type,max_guests,sqm,source,price_per_night")
    .is("source", null).eq("available", true);
  if (error || !data) throw new Error("own weeks: apartments query failed");
  const own = data as (OwnApt & { price_per_night: number | null })[];
  const rules = await rulesWithAirbnb(db, own.map(a => a.id));
  if (!rules) throw new Error("own weeks: pricing query failed");
  const today = new Date().toISOString().slice(0, 10);
  const saturdays: string[] = [];
  let s = addDays(today, (6 - new Date(today + "T12:00:00Z").getUTCDay() + 7) % 7);
  for (; addDays(s, 7) <= SEASON_END; s = addDays(s, 7)) saturdays.push(s);
  const taken = await Promise.all(saturdays.map(w => takenApartmentIds(db, w, addDays(w, 7))));
  if (taken.some(t => !t)) throw new Error("own weeks: availability query failed");
  return own.map(({ id, name, type, max_guests, sqm, source, price_per_night }) => ({
    id, name, type, max_guests, sqm, source,
    available_weeks: saturdays.flatMap((week, i) => {
      if (taken[i]!.has(id)) return [];
      const b = stayBreakdown(week, addDays(week, 7), Number(price_per_night) || 0, rules.get(id) ?? []);
      // only a price from the live calendar: never a fallback price in a public table
      return b.source === "airbnb" && b.total > 0 ? [{ week, price: Math.round(b.total) }] : [];
    }),
  }));
}

const cached = unstable_cache(load, ["own-weeks-v4"], { revalidate: 900 });

/** [] when the prices or the calendars can't be read: the pages then show the agency weeks only */
export async function loadOwnWeeks(): Promise<OwnRow[]> {
  try { return await cached(); } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return [];
  }
}

/** of every Saturday: our cheapest free apartment, and how many of ours are free */
export type OwnWeek = { week: string; apt: OwnApt; price: number; free: number };
export function cheapestOwnWeeks(rows: OwnRow[]): OwnWeek[] {
  const best = new Map<string, OwnWeek>();
  for (const { available_weeks, ...apt } of rows) for (const w of available_weeks) {
    const m = best.get(w.week);
    if (!m) best.set(w.week, { week: w.week, apt, price: w.price, free: 1 });
    else best.set(w.week, w.price < m.price ? { week: w.week, apt, price: w.price, free: m.free + 1 } : { ...m, free: m.free + 1 });
  }
  return [...best.values()].sort((a, b) => a.week.localeCompare(b.week));
}
