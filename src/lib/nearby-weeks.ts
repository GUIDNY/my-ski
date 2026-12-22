import type { Apartment } from "@/types";

/*
 * A search that doesn't fit inside one Saturday-to-Saturday week (Thursday to Thursday, say) shows none of
 * the weekly apartments. These are the two weeks around it, with what is open in each for the group.
 */
export type NearbyWeek = { checkin: string; checkout: string; open: number; from: number };

const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export function nearbyWeeks(apartments: Pick<Apartment, "source" | "available_weeks" | "max_guests">[], checkin: string, checkout: string, guests: number, today: string): NearbyWeek[] {
  const nights = Math.round((Date.parse(checkout) - Date.parse(checkin)) / 86400000);
  if (!(nights >= 4 && nights <= 10)) return []; // a weekend or a long stay isn't looking for a week
  const before = addDays(checkin, -((new Date(checkin + "T12:00:00Z").getUTCDay() + 1) % 7));
  if (checkout <= addDays(before, 7)) return []; // the search is already inside one week
  return [before, addDays(before, 7)].filter(w => w > today).flatMap(week => {
    const prices = apartments.filter(a => a.source === "la_cime" && Number(a.max_guests) >= guests)
      .flatMap(a => (a.available_weeks ?? []).filter(w => w.week === week && w.price > 0).map(w => w.price));
    return prices.length ? [{ checkin: week, checkout: addDays(week, 7), open: prices.length, from: Math.min(...prices) }] : [];
  });
}
