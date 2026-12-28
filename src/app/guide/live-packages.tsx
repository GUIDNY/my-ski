"use client";

import { useEffect, useState } from "react";
import type { GuideSection, GuideTable } from "@/lib/guides";
import type { PackageGroup, PackageWeek } from "@/lib/package-prices";
import { flightUnit } from "@/lib/flight-margin";
import Table from "./guide-table";

type Packages = { asOf: string; weeks: PackageWeek[] };
/** the last direct-flight check of a week, by the Saturday's ISO date (see week-flights-server) */
export type BuiltFlights = Record<string, { price: number; checked: string }>;
type Options = NonNullable<GuideSection["packageTable"]>;

const day = (iso: string) => { const [, m, d] = iso.split("-").map(Number); return `${d}.${m}`; };
const full = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${d}.${m}.${y}`; };
const eur = (n: number) => `€${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
const HEAD: Record<string, string> = { "2": "לזוג", "4": "ל-4", "6": "ל-6", "2f": "לזוג, עם טיסה", "4f": "ל-4, עם טיסה", "6f": "ל-6, עם טיסה" };

function asTable(p: Packages, flights: BuiltFlights, { cols, only, notes }: Options): GuideTable {
  const withFlight = cols.some(c => c.endsWith("f"));
  const flightOnly = cols.every(c => c.endsWith("f"));
  const weeks = p.weeks
    .filter(w => !only || only.includes(w.week))
    // a table of flight prices only: just the weeks with a recent flight check
    .filter(w => !flightOnly || flights[w.week]);
  const checks = weeks.flatMap(w => (flights[w.week] ? [flights[w.week].checked] : [])).sort();
  const checked = !checks.length ? "" : checks[0] === checks[checks.length - 1]
    ? `טיסות שנבדקו ב-${full(checks[0])}` : `טיסות שנבדקו בין ${full(checks[0])} ל-${full(checks[checks.length - 1])}`;
  const what = flightOnly ? "דירה לשבוע, סקי פס, הסעה וטיסה ישירה" : "דירה לשבוע, סקי פס והסעה";
  return {
    caption: `מחיר לאדם, ${what}. נכון ל-${full(p.asOf)}, מהדירות שעוד פנויות`
      + (withFlight ? `. המחיר עם טיסה משוער ובלי מזוודה${checked ? ` (${checked})` : ""}` : ", בלי טיסה"),
    head: ["שבת כניסה", ...cols.map(c => HEAD[c]), ...(notes ? ["מה כדאי לדעת"] : [])],
    rows: weeks.map(w => [
      day(w.week),
      ...cols.map(c => {
        const n = Number(c[0]) as PackageGroup;
        const base = w.perPerson[n];
        if (base === null) return "אין";
        if (!c.endsWith("f")) return eur(base);
        const f = flights[w.week];
        return f ? `כ-${eur(base + flightUnit(f.price, n))}` : "לא נבדק";
      }),
      ...(notes ? [notes[w.week] ?? (w.area === "trois_vallees" ? "" : "פס ואל טורנס–אורל בלבד")] : []),
    ]),
  };
}

/**
 * The package price per person, week by week, in a Hebrew guide: the prices of
 * the page's build (what search engines read), then today's from
 * /api/package-prices. The flight estimates stay those of the build.
 */
export default function LivePackages({ initial, flights, ...options }: Options & { initial: Packages | null; flights: BuiltFlights }) {
  const [prices, setPrices] = useState(initial);
  useEffect(() => {
    let alive = true;
    fetch("/api/package-prices")
      .then(r => (r.ok ? r.json() : null))
      .then((d: (Packages & { ok?: boolean }) | null) => {
        if (alive && d?.ok && Array.isArray(d.weeks) && d.weeks.length > 0 && typeof d.asOf === "string") setPrices({ asOf: d.asOf, weeks: d.weeks });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!prices) return null;
  const table = asTable(prices, flights, options);
  if (table.rows.length === 0) return null;
  // translate="no": see live-weeks
  return <div translate="no"><Table table={table} /></div>;
}
