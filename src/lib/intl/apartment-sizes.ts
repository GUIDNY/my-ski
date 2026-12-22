/* The apartments grouped by how many people they sleep, for the table on /en/apartments and /fr/apartments. */

type Row = { max_guests?: number | null; sqm?: number | null; weeks: { week: string; price: number }[] };
export type SizeRow = { min: number; max: number | null; count: number; sqm: [number, number] | null; best: { week: string; price: number } | null };

const SIZES: [number, number | null][] = [[2, 3], [4, 4], [5, 6], [7, 8], [9, null]];

export function bySize(rows: Row[]): SizeRow[] {
  return SIZES.map(([min, max]) => {
    // only what can still be booked, as in the list
    const fit = rows.filter(r => r.weeks.length > 0 && Number(r.max_guests) >= min && (max === null || Number(r.max_guests) <= max));
    const sqm = fit.map(r => Number(r.sqm)).filter(n => n > 0);
    const weeks = fit.flatMap(r => r.weeks).filter(w => w.price > 0);
    const best = weeks.reduce<{ week: string; price: number } | null>((m, w) => !m || w.price < m.price || (w.price === m.price && w.week < m.week) ? w : m, null);
    return { min, max, count: fit.length, sqm: sqm.length ? [Math.min(...sqm), Math.max(...sqm)] as [number, number] : null, best };
  }).filter(r => r.count > 0);
}

type RoomRow = Row & { id: string; bed: "studio" | number };
export type RoomSize = "studio" | 1 | 2 | 3 | 4;
export type TypeRow = { bed: RoomSize; count: number; sleeps: [number, number] | null; sqm: [number, number] | null; best: { week: string; price: number; id: string } | null };

const TYPES: RoomSize[] = ["studio", 1, 2, 3, 4];
type Offer = { week: string; price: number; id: string };
const cheaper = (m: Offer | null, w: Offer) => !m || w.price < m.price || (w.price === m.price && w.week < m.week) ? w : m;
const range = (ns: number[]): [number, number] | null => { const ok = ns.filter(n => n > 0); return ok.length ? [Math.min(...ok), Math.max(...ok)] : null; };
const offers = (rows: RoomRow[]): Offer[] => rows.flatMap(r => r.weeks.filter(w => w.price > 0).map(w => ({ week: w.week, price: w.price, id: r.id })));

/** The apartments grouped by rooms (4 = four bedrooms or more). An apartment whose number of bedrooms is unknown (0) is left out. */
export function byType(rows: RoomRow[]): TypeRow[] {
  return TYPES.map(bed => {
    const fit = rows.filter(r => r.weeks.length > 0 && (bed === 4 ? typeof r.bed === "number" && r.bed >= 4 : r.bed === bed));
    return { bed, count: fit.length, sleeps: range(fit.map(r => Number(r.max_guests))), sqm: range(fit.map(r => Number(r.sqm))), best: offers(fit).reduce(cheaper, null as Offer | null) };
  }).filter(r => r.count > 0);
}

export type StudioWeek = Offer & { free: number };
/** The cheapest free studio of every week, and how many studios are free that week. */
export function studioWeeks(rows: RoomRow[]): StudioWeek[] {
  const byWeek = new Map<string, Offer[]>();
  for (const o of offers(rows.filter(r => r.bed === "studio"))) byWeek.set(o.week, [...(byWeek.get(o.week) ?? []), o]);
  return [...byWeek.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, os]) => ({ ...os.reduce(cheaper, null as Offer | null)!, free: os.length }));
}

export type GroupRow = { people: number; count: number; winter: Offer | null; spring: Offer | null };
/**
 * "How many are you?": the apartments that hold the whole group, and the cheapest free week of
 * January to March and of April, whole apartment. `lastWeek` = the last Saturday with ski lifts all
 * week: the cheapest weeks of the list are after the lifts close.
 */
export function byGroup(rows: RoomRow[], groups: number[], lastWeek: string): GroupRow[] {
  const inMonths = (os: Offer[], a: string, b: string) => os.filter(o => o.week.slice(5, 7) >= a && o.week.slice(5, 7) <= b).reduce(cheaper, null as Offer | null);
  return groups.map(people => {
    const fit = rows.map(r => ({ ...r, weeks: r.weeks.filter(w => w.week <= lastWeek && w.price > 0) })).filter(r => r.weeks.length > 0 && Number(r.max_guests) >= people);
    const os = offers(fit);
    return { people, count: fit.length, winter: inMonths(os, "01", "03"), spring: inMonths(os, "04", "04") };
  }).filter(r => r.count > 0 && (r.winter || r.spring));
}
