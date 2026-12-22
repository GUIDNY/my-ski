import { createServerClient } from "@/lib/supabase-server";
import { packageWeeks, type PackageWeek } from "@/lib/package-prices";
import { loadOwnWeeks } from "@/lib/own-weeks-server";
import { aptPath } from "@/lib/apartment-url";
import type { Apartment, SkiPass } from "@/types";

export type PackageData = { asOf: string; weeks: PackageWeek[] };

/** the package price per person of every open Saturday (the numbers of /packages); null when the database doesn't answer */
export async function loadPackageWeeks(): Promise<PackageData | null> {
  const db = createServerClient();
  const [{ data: apts, error }, { data: passes }, own] = await Promise.all([
    db.from("apartments").select("max_guests,available_weeks").eq("source", "la_cime").eq("available", true),
    db.from("ski_passes").select("*").eq("available", true).eq("type", "adult").order("duration_days", { ascending: true }),
    loadOwnWeeks(),
  ]);
  if (error || !apts) return null;
  const today = new Date().toISOString().slice(0, 10);
  return { asOf: today, weeks: packageWeeks([...(apts as Pick<Apartment, "max_guests" | "available_weeks">[]), ...own.map(a => ({ ...a, path: aptPath(a) }))], (passes ?? []) as SkiPass[], today) };
}
