import { createServerClient } from "@/lib/supabase-server";
import { weekMins, type WeekPrices } from "@/lib/week-prices";
import { packageWeeks, type PackageWeek } from "@/lib/package-prices";
import type { SkiPass } from "@/types";

/** the open agency weeks now; null when the database doesn't answer */
export async function loadWeekPrices(): Promise<WeekPrices | null> {
  const { data, error } = await createServerClient().from("apartments").select("available_weeks")
    .eq("source", "la_cime").eq("available", true);
  if (error || !data) return null;
  const today = new Date().toISOString().slice(0, 10);
  return { asOf: today, weeks: weekMins(data as Parameters<typeof weekMins>[0], today) };
}

/** a Saturday, the cheapest open apartment that week, how many it sleeps, and how many apartments are open */
export type WeekOffer = { week: string; price: number; guests: number; open: number };

/** the next open agency weeks with the cheapest apartment of each (for the booking block of the English and French pages) */
export async function loadWeekOffers(): Promise<{ asOf: string; weeks: WeekOffer[] } | null> {
  const { data, error } = await createServerClient().from("apartments").select("max_guests,available_weeks")
    .eq("source", "la_cime").eq("available", true);
  if (error || !data) return null;
  const today = new Date().toISOString().slice(0, 10);
  const best = new Map<string, WeekOffer>();
  for (const a of data as { max_guests: number | null; available_weeks: { week: string; price: number }[] | null }[])
    for (const w of a.available_weeks ?? []) {
      if (!(w.week >= today && w.price > 0)) continue;
      const m = best.get(w.week);
      const price = Math.round(w.price);
      if (!m) best.set(w.week, { week: w.week, price, guests: a.max_guests ?? 0, open: 1 });
      else best.set(w.week, price < m.price ? { week: w.week, price, guests: a.max_guests ?? 0, open: m.open + 1 } : { ...m, open: m.open + 1 });
    }
  return { asOf: today, weeks: [...best.values()].sort((a, b) => a.week.localeCompare(b.week)) };
}

/** the package price per person of every open week, as on /packages; null when the database doesn't answer */
export async function loadPackageWeeks(): Promise<{ asOf: string; weeks: PackageWeek[] } | null> {
  const db = createServerClient();
  const [{ data: apts, error }, { data: passes }] = await Promise.all([
    db.from("apartments").select("max_guests,available_weeks").eq("source", "la_cime").eq("available", true),
    db.from("ski_passes").select("*").eq("available", true).eq("type", "adult").order("duration_days", { ascending: true }),
  ]);
  if (error || !apts) return null;
  const asOf = new Date().toISOString().slice(0, 10);
  return { asOf, weeks: packageWeeks(apts as Parameters<typeof packageWeeks>[0], (passes ?? []) as SkiPass[], asOf) };
}
