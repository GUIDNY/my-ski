/*
 * Short stays that can be booked in our own apartments: 4 to 6 nights, out and back on days with
 * a direct flight from Tel Aviv. The Saturday tables of the site never show these nights, and
 * between bookings they are most of what is free.
 */
export const STAY_NIGHTS = [4, 5, 6] as const;

const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export type StayDates = { checkin: string; checkout: string; nights: number };

/** every pair of dates from `from` on, for `days` days, with a direct flight both ways */
export function flightStays(from: string, days: number, last: string, direct: (checkin: string, checkout: string) => boolean): StayDates[] {
  const out: StayDates[] = [];
  for (let i = 0; i < days; i++) {
    const checkin = addDays(from, i);
    for (const nights of STAY_NIGHTS) {
      const checkout = addDays(checkin, nights);
      if (checkout <= last && direct(checkin, checkout)) out.push({ checkin, checkout, nights });
    }
  }
  return out;
}

export type StayOption<A> = { apt: A; price: number };
export type OpenStay<A> = StayDates & { options: StayOption<A>[] };

/** the free apartments of each stay, cheapest first; stays with nothing free are left out */
export function openStays<A>(stays: StayDates[], apts: A[], free: (a: A, s: StayDates) => boolean, price: (a: A, s: StayDates) => number | null): OpenStay<A>[] {
  return stays.flatMap(s => {
    const options = apts.filter(a => free(a, s))
      .flatMap(apt => { const p = price(apt, s); return p && p > 0 ? [{ apt, price: Math.round(p) }] : []; })
      .sort((a, b) => a.price - b.price);
    return options.length ? [{ ...s, options }] : [];
  });
}

/** a short list for the home page: the lowest price per night, one stay per check-in day, by date */
export function bestStays<A>(stays: OpenStay<A>[], max: number): OpenStay<A>[] {
  const perNight = (s: OpenStay<A>) => s.options[0].price / s.nights;
  const seen = new Set<string>();
  return [...stays].sort((a, b) => perNight(a) - perNight(b))
    .filter(s => !seen.has(s.checkin) && seen.add(s.checkin)).slice(0, max)
    .sort((a, b) => a.checkin.localeCompare(b.checkin));
}
