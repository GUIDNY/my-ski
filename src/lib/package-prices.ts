import type { Apartment, SkiPass } from "@/types";
import { cheapestFit } from "@/lib/group-fit";
import { weekPackageExtras, type PassArea } from "@/lib/deal-pricing";

/*
 * The "full deal" of every Saturday ahead, per person: the cheapest open
 * apartment that fits the group, ours or the agency's, split between them,
 * plus the ski pass that fits the week and the airport transfer. For an
 * agency apartment these are the numbers of "דיל שלם" on /weekly; for one of
 * ours, of its own page opened for that week with the full deal.
 */

export const PACKAGE_GROUPS = [2, 4, 6] as const;
export type PackageGroup = (typeof PACKAGE_GROUPS)[number];

export type PackageWeek = {
  week: string;
  area: PassArea;
  passDays: number;
  /** per person for each group size; null when no open apartment fits */
  perPerson: Record<PackageGroup, number | null>;
  /** the address of the apartment, for each group whose cheapest one is ours (/weekly lists the agency's only) */
  own?: Partial<Record<PackageGroup, string>>;
  /** a group of 8: per person, in one apartment or split between two, whichever is cheaper */
  eight?: { perPerson: number; apartments: 1 | 2 } | null;
};

type Apt = Pick<Apartment, "max_guests" | "available_weeks"> & {
  /** set on our own apartments: the address of the apartment page */
  path?: string;
};

const plusWeek = (iso: string) => new Date(Date.parse(iso) + 7 * 864e5).toISOString().slice(0, 10);

/** where the price of a week and a group leads: our apartment with the full deal, or that week's agency apartments */
export const packageHref = (w: PackageWeek, n: PackageGroup) => w.own?.[n]
  ? `${w.own[n]}?checkin=${w.week}&checkout=${plusWeek(w.week)}&guests=${n}&deal=full`
  : `/weekly?week=${w.week}&deal=full&guests=${n}`;

export function packageWeeks(apartments: Apt[], passes: SkiPass[], todayISO: string): PackageWeek[] {
  const weeks = new Set<string>();
  for (const a of apartments) for (const w of a.available_weeks ?? []) if (w.week >= todayISO && w.price > 0) weeks.add(w.week);
  const out: PackageWeek[] = [];
  for (const week of [...weeks].sort()) {
    const ex = weekPackageExtras(passes, week);
    // a ski package needs a pass: weeks when no lifts are open (or no pass is on sale) aren't one
    if (!ex.area || !ex.tier) continue;
    const perPerson = {} as Record<PackageGroup, number | null>;
    const own: Partial<Record<PackageGroup, string>> = {};
    for (const n of PACKAGE_GROUPS) {
      let best: number | null = null;
      for (const a of apartments) {
        if ((a.max_guests ?? 0) < n) continue;
        const w = (a.available_weeks ?? []).find(x => x.week === week && x.price > 0);
        if (!w) continue;
        const pp = Math.round(w.price / n + ex.perPerson);
        if (best === null || pp < best) {
          best = pp;
          if (a.path) own[n] = a.path; else delete own[n];
        }
      }
      perPerson[n] = best;
    }
    const fit = cheapestFit(apartments.flatMap(a => {
      const w = (a.available_weeks ?? []).find(x => x.week === week && x.price > 0);
      return w ? [{ max_guests: a.max_guests ?? null, price: w.price }] : [];
    }), 8);
    const eight = fit && { perPerson: Math.round(fit.total / 8 + ex.perPerson), apartments: fit.apartments };
    if (PACKAGE_GROUPS.some(n => perPerson[n] !== null)) out.push({ week, area: ex.area, passDays: ex.tier.duration_days, perPerson, own, eight });
  }
  return out;
}
