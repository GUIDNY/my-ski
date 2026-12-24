import { cache } from "react";
import { bedroomsOf } from "@/lib/residences";
import { loadOwnWeeks } from "@/lib/own-weeks-server";
import { aptSegment } from "@/lib/apartment-url";
import { cardsFor, type CardData } from "./cards";
import type { Lang } from "./config";
import { getApartments, getRules, todayIso } from "./data";
import { buildItems } from "./items";
import { isAgencyApt, upcomingWeeks, type Week } from "./pricing-view";
import { OWN_DETAILS, RESIDENCES, residenceKeyOf, type ResidenceInfo } from "./residence-pages";
import { parseSearch } from "./search";

/*
 * The live side of the residence pages: which apartments of a building can be
 * booked, their free Saturday weeks and prices. The same reads and the same
 * prices as /en/apartments (own-weeks-server for ours, available_weeks for the
 * weekly ones). Server only.
 */
export type ResApt = { id: string; path: string; own: boolean; guests: number; sqm: number; studio: boolean; weeks: Week[] };
export type WeekOffer = { price: number; path: string };
export type ResWeek = { week: string; own: WeekOffer | null; weekly: WeekOffer | null; free: number };
export type Low = { week: string; price: number } | null;
export type ResidenceLive = { info: ResidenceInfo; today: string; apts: ResApt[]; own: number; weekly: number; lowOwn: Low; lowWeekly: Low; weeks: ResWeek[] };

const lowest = (apts: ResApt[]): Low => apts.flatMap(a => a.weeks).reduce<Low>((m, w) => !m || w.price < m.price ? { week: w.week, price: w.price } : m, null);

const allApts = cache(async () => {
  const apartments = await getApartments();
  if (!apartments) throw new Error("residences: database unavailable");
  return apartments;
});

export const loadResidences = cache(async (): Promise<ResidenceLive[]> => {
  const today = todayIso();
  const [apartments, ownRows] = await Promise.all([allApts(), loadOwnWeeks()]);
  const ownWeeks = new Map(ownRows.map(r => [r.id, r.available_weeks]));
  return RESIDENCES.map(info => {
    const apts: ResApt[] = apartments.filter(a => residenceKeyOf(a) === info.key).map(a => ({
      id: a.id, path: aptSegment(a), own: !isAgencyApt(a), guests: Number(a.max_guests) || 0, sqm: Number(a.sqm) || 0, studio: bedroomsOf(a) === "studio",
      weeks: isAgencyApt(a) ? upcomingWeeks(a, today) : ownWeeks.get(a.id) ?? [],
    })).filter(a => a.own || a.weeks.length > 0); // a weekly apartment with no week left can't be booked
    const byWeek = new Map<string, ResWeek>();
    for (const a of apts) for (const w of a.weeks) {
      const row = byWeek.get(w.week) ?? { week: w.week, own: null, weekly: null, free: 0 };
      const k = a.own ? "own" : "weekly";
      if (!row[k] || w.price < row[k].price) row[k] = { price: w.price, path: a.path };
      row.free++;
      byWeek.set(w.week, row);
    }
    const own = apts.filter(a => a.own), weekly = apts.filter(a => !a.own);
    return {
      info, today, apts, own: own.length, weekly: weekly.length, lowOwn: lowest(own), lowWeekly: lowest(weekly),
      weeks: [...byWeek.values()].sort((a, b) => a.week.localeCompare(b.week)),
    };
  });
});

/** the building's apartment cards, ours first; ours carry their door number */
export async function residenceCards(lang: Lang, live: ResidenceLive): Promise<CardData[]> {
  const ids = new Set(live.apts.map(a => a.id));
  const apartments = (await allApts()).filter(a => ids.has(a.id));
  const own = apartments.filter(a => !isAgencyApt(a)).map(a => a.id);
  const rules = own.length ? await getRules(own) : {};
  const items = buildItems(lang, apartments, rules, live.today)
    .map(i => ({ ...i, name: OWN_DETAILS[i.id]?.name ?? i.name, facts: { ...i.facts, residence: live.info.key, quarter: i.facts.quarter ?? (live.info.key === "Le Joker" ? "Arolles" : null) } }));
  return cardsFor({ lang, items, search: parseSearch({}, live.today), taken: null, todayIso: live.today });
}
