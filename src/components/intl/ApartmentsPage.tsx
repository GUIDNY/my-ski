import { Suspense } from "react";
import type { Lang } from "@/lib/intl/config";
import { getApartments, getRules, todayIso } from "@/lib/intl/data";
import { buildItems } from "@/lib/intl/items";
import { byGroup, bySize, byType, studioWeeks } from "@/lib/intl/apartment-sizes";
import { bedroomsOf } from "@/lib/residences";
import { isAgencyApt, upcomingWeeks } from "@/lib/intl/pricing-view";
import { parseSearch } from "@/lib/intl/search";
import { addDays, fmtEur, fmtLong, fmtRange } from "@/lib/intl/format";
import { loadWeekPrices } from "@/lib/week-prices-server";
import { LIFT_DATES } from "@/lib/deal-pricing";
import { cheapestOwnWeeks, loadOwnWeeks } from "@/lib/own-weeks-server";
import { ListingSearch, ListingView } from "./Listing";
import ApartmentsInfo from "./ApartmentsInfo";

/** the number of bedrooms, or 0 (not counted) when it doesn't fit the number of rooms in the listing's type ("3 חדרים" = 2 bedrooms) */
function roomsAgree(type: string | null | undefined, bed: "studio" | number): "studio" | number {
  const rooms = Number(/^(\d+) חדרים/.exec((type ?? "").trim())?.[1]);
  return bed === "studio" || !rooms || rooms === bed + 1 ? bed : 0;
}

/*
 * /en/apartments, /fr/apartments: a static page (regenerated every few
 * minutes), so the HTML already lists every apartment with a plain link to
 * its page and its price from the season's lowest. A search
 * (?checkin&checkout&guests) is applied on top in the browser: only the
 * apartments free for the dates (/api/availability/blocked) and big enough,
 * with the total for the stay from the same rules.
 */
export default async function ApartmentsPage({ lang }: { lang: Lang }) {
  const today = todayIso();
  const apartments = await getApartments();
  if (!apartments) throw new Error("apartments: database unavailable");
  const [rules, weekPrices, ownRows] = await Promise.all([
    getRules(apartments.filter(a => !isAgencyApt(a)).map(a => a.id)),
    loadWeekPrices(true),
    loadOwnWeeks(),
  ]);
  const items = buildItems(lang, apartments, rules, today);
  const ownWeeksOf = new Map(ownRows.map(r => [r.id, r.available_weeks]));
  const bookable = apartments.map(a => ({ id: a.id, bed: roomsAgree(a.type, bedroomsOf(a)), max_guests: a.max_guests, sqm: a.sqm, weeks: isAgencyApt(a) ? upcomingWeeks(a, today) : ownWeeksOf.get(a.id) ?? [] }));
  // the price of each of the next weeks, in words near the top: a search engine or an AI
  // answer that reads only the start of the page used to say "date search required"
  // people, not rooms: every apartment counts here, and only weeks with the lifts open to the end
  const people = apartments.map(a => ({ id: a.id, bed: 0, max_guests: a.max_guests, sqm: a.sqm, weeks: isAgencyApt(a) ? upcomingWeeks(a, today) : ownWeeksOf.get(a.id) ?? [] }));
  const groups = byGroup(people, [2, 4, 6, 8, 10, 12], addDays(LIFT_DATES.val_thorens[1], -7));
  const next = (weekPrices?.weeks ?? []).slice(0, 5);
  const priceLine = next.length < 2 ? null : (lang === "fr" ? `Prix au ${fmtLong(today, lang)} pour 7 nuits, l'appartement entier\u00a0: ` : `Prices on ${fmtLong(today, lang)} for 7 nights, whole apartment: `)
    + next.map(([w, price, free]) => `${fmtRange(w, addDays(w, 7), lang)} ${lang === "fr" ? "dès" : "from"} ${fmtEur(price, lang)} (${free} ${lang === "fr" ? (free > 1 ? "libres" : "libre") : "free"})`).join(lang === "fr" ? "\u00a0; " : "; ") + ".";
  const props = { lang, items, todayIso: today, priceLine };
  return (
    <>
      <Suspense fallback={<ListingView {...props} search={parseSearch({}, today)} taken={null} checking={false} />}>
        <ListingSearch {...props} />
      </Suspense>
      <ApartmentsInfo lang={lang} weekPrices={weekPrices} ownWeeks={cheapestOwnWeeks(ownRows)} sizes={bySize(bookable)} groups={groups} today={today} types={byType(bookable)} studios={studioWeeks(bookable)} apartments={items.map(x => ({ id: x.id, path: x.path, name: x.name }))} />
    </>
  );
}
