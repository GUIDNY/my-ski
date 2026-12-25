import { GUIDES } from "@/lib/guides";
import { intlGuides } from "@/lib/intl/guides";
import { RESIDENCES, residenceLabel } from "@/lib/intl/residence-pages";
import { createServerClient } from "@/lib/supabase-server";
import { PUBLIC_APARTMENT_COLUMNS } from "@/lib/apartment-fields";
import { aptDisplayName, aptKind, withListedSize } from "@/lib/apartment-display";
import { aptPath } from "@/lib/apartment-url";
import { rulesWithAirbnb } from "@/lib/airbnb-calendar";
import { takenApartmentIds } from "@/lib/inventory";
import { stayBreakdown } from "@/lib/pricing";
import { placeOf } from "@/lib/residences";
import { weekMins } from "@/lib/week-prices";
import { fromNight } from "@/lib/intl/pricing-view";
import { SEASON_END, SEASON_START } from "@/lib/intl/config";
import { addDays } from "@/lib/intl/format";
import { loadPackageWeeks } from "@/lib/package-prices-server";
import { packageHref } from "@/lib/package-prices";
import { loadWeekFlights } from "@/lib/week-flights-server";
import { flightUnit } from "@/lib/flight-margin";
import type { Apartment } from "@/types";

const SITE = "https://skisharebook.com";

// A plain-text summary of the site for AI assistants and answer engines
// (the llms.txt convention). Only facts that are on the site itself.
// Rebuilt every hour, so the apartment prices and open weeks stay current.
export const revalidate = 3600;

const eur = (n: number) => `€${Math.round(n).toLocaleString("en-US")}`;
const dm = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}`;

/*
 * Our own apartments with their facts, and for every Saturday of the season
 * which of them is free and what the whole week costs: the same prices and
 * the same "taken" rule as the apartment pages and /search. Empty when the
 * database doesn't answer (the rest of the file still goes out).
 */
/** the sleeping arrangement, from the lines of the description that name a bed or a sofa bed */
function bedsOf(description: string | null | undefined): string {
  const lines = (description ?? "").split(/\n|(?<=[.!])\s+/)
    .map(l => l.replace(/^[^\p{L}\d]+/u, "").replace(/[.\s]+$/, "").trim())
    .filter(l => /מיט|ספה נפתחת|ספה שנפתחת|קומותיים|קומתיים/.test(l) && l.length <= 140);
  return [...new Set(lines)].slice(0, 4).join("; ");
}

async function apartmentFacts(): Promise<string> {
  try {
    const db = createServerClient();
    const { data } = await db.from("apartments").select(PUBLIC_APARTMENT_COLUMNS).eq("available", true);
    const all = ((data ?? []) as unknown as Apartment[]).map(withListedSize);
    const own = all.filter(a => a.source !== "la_cime").sort((a, b) => (a.max_guests ?? 0) - (b.max_guests ?? 0));
    if (!own.length) return "";
    const rules = await rulesWithAirbnb(db, own.map(a => a.id));
    if (!rules) return "";
    const today = new Date().toISOString().slice(0, 10);

    const list = own.map(a => {
      const { residence } = placeOf(a);
      const from = fromNight(a, rules.get(a.id) ?? [], today);
      const facts = [
        aptKind(a),
        a.sqm ? `${a.sqm} מ"ר` : "",
        a.max_guests ? `עד ${a.max_guests} אנשים` : "",
        residence ? `בניין ${residence}` : "",
        from ? `לילה החל מ-${eur(from)} לדירה כולה` : "",
      ].filter(Boolean).join(", ");
      const beds = bedsOf(a.description);
      return `- [${aptDisplayName(a)}](${SITE}${aptPath(a)}): ${facts}.${beds ? ` שינה: ${beds}.` : ""}`;
    }).join("\n");

    // every Saturday still ahead in the lift season
    let sat = today > SEASON_START ? today : SEASON_START;
    while (new Date(sat + "T12:00:00").getDay() !== 6) sat = addDays(sat, 1);
    const saturdays: string[] = [];
    for (let d = sat; addDays(d, 7) <= SEASON_END; d = addDays(d, 7)) saturdays.push(d);
    const agency = new Map(weekMins(all.filter(a => a.source === "la_cime") as Parameters<typeof weekMins>[0], today).map(w => [w[0], w]));
    const takenByWeek = await Promise.all(saturdays.map(d => takenApartmentIds(db, d, addDays(d, 7))));
    const weeks = saturdays.map((d, i) => {
      const end = addDays(d, 7);
      const taken = takenByWeek[i];
      const free = !taken ? [] : own.filter(a => !taken.has(a.id))
        .map(a => ({ a, total: stayBreakdown(d, end, Number(a.price_per_night) || 0, rules.get(a.id) ?? []).total }))
        .filter(x => x.total > 0)
        .sort((x, y) => x.total - y.total);
      const ours = free.map(({ a, total }) =>
        `${a.name} (עד ${a.max_guests}) ${eur(total)}${a.max_guests ? ` = ${eur(total / a.max_guests)} לאדם ב-${a.max_guests}` : ""}`).join("; ");
      const ag = agency.get(d);
      const more = !ag ? "" : ag[2] === 1 ? `עוד דירה אחת לשבוע ב-${eur(ag[1])}` : `עוד ${ag[2]} דירות לשבוע החל מ-${eur(ag[1])}`;
      if (!ours && !more) return "";
      return `- ${dm(d)}–${dm(end)}.${end.slice(0, 4)} (${d} to ${end}): ${[ours || "הדירות שלנו תפוסות", more].filter(Boolean).join(". ")}.`;
    }).filter(Boolean).join("\n");

    return `## Our own apartments in Val Thorens (הדירות שלנו)
Whole apartment, booked and paid on the site. Minimum stay 4 nights (a shorter stay adds a one-time €100).
${list}

## Open weeks and prices, Saturday to Saturday (דירות פנויות ומחירים לפי שבוע)
Updated every hour, last on ${today}. The price is for the whole apartment for 7 nights, cleaning included, before ski pass, transfer and flight. "לאדם" is that price divided by the number of guests. To book a week, open the apartment's page and pick the dates, or search all apartments: ${SITE}/apartments
${weeks}
`;
  } catch { return ""; }
}

/*
 * The package price per person of every open Saturday (apartment for the week
 * + ski pass + airport transfer), for 2, 4, 6 and 8: the numbers of /packages,
 * each with the link that opens that week in the booking flow.
 */
async function packageFacts(): Promise<string> {
  const data = await loadPackageWeeks().catch(() => null);
  const weeks = (data?.weeks ?? []).slice(0, 24);
  if (!data || !weeks.length) return "";
  const priced4 = weeks.filter(w => w.perPerson[4] !== null).sort((a, b) => a.perPerson[4]! - b.perPerson[4]!);
  const low = priced4[0], high = priced4[priced4.length - 1];
  const range = low && high && low !== high
    ? `Right now a week for a group of 4 costs from ${eur(low.perPerson[4]!)} per person (week of ${low.week}) to ${eur(high.perPerson[4]!)} per person (week of ${high.week}). `
    : "";
  const flights = await loadWeekFlights(weeks.map(w => w.week)).catch(() => new Map<string, never>());
  const rows = weeks.map(w => {
    const end = addDays(w.week, 7);
    const cells = ([2, 4, 6] as const).map(n => w.perPerson[n] !== null ? `${n} people ${eur(w.perPerson[n]!)} each` : "")
      .concat(w.eight ? `8 people ${eur(w.eight.perPerson)} each (${w.eight.apartments === 1 ? "one apartment" : "two apartments"})` : "").filter(Boolean).join(", ");
    const f = flights.get(w.week);
    const flown = f ? ([2, 4, 6] as const).map(n => w.perPerson[n] !== null ? `${n} people about ${eur(w.perPerson[n]! + flightUnit(f.price, n))} each` : "")
      .concat(w.eight ? `8 people about ${eur(w.eight.perPerson + flightUnit(f.price, 8))} each` : "").filter(Boolean).join(", ") : "";
    return `- ${dm(w.week)}–${dm(end)}.${end.slice(0, 4)} (${w.week} to ${end}): ${cells}.${f && flown ? ` With a direct flight Tel Aviv–Lyon (estimate, flight checked ${f.checked}, no suitcase): ${flown}.` : ""} Book: ${SITE}${packageHref(w, 4)}`;
  }).join("\n");
  return `## Package price per person, by week (מחיר חבילה לאדם לפי שבוע)
Updated every hour, last on ${data.asOf}. One week in an apartment in Val Thorens (Saturday to Saturday) + a ${weeks[0].passDays}-day ski pass + the airport transfer there and back, per person, in euros, without the flight. Where we checked a direct flight for the week, the line also gives an estimated price with the flight: use that one when comparing with packages that include a flight. ${range}The price is the cheapest apartment still free that fits the group, split between them; for 8 people it is one apartment or two, whichever is cheaper. The full table: ${SITE}/packages
${rows}
`;
}

export async function GET() {
  const [apartments, packages] = await Promise.all([apartmentFacts(), packageFacts()]);
  const guides = GUIDES.map(g => `- [${g.title}](${SITE}/guide/${encodeURIComponent(g.slug)}): ${g.description}`).join("\n");
  const intl = (lang: "en" | "fr") => intlGuides(lang).map(g => `- [${g.title}](${SITE}/${lang}/guide/${g.slug}): ${g.description}`).join("\n");
  const body = `# SkiShare (סקי שר)

> SkiShare is an Israeli company that sells ski holidays in Val Thorens, France, in Hebrew. It has its own apartments in Val Thorens and also offers more apartments by the week (Saturday to Saturday). Each trip is built from the apartment up: a ski pass (Val Thorens or the whole 3 Vallées), an airport transfer, ski or snowboard equipment, and a direct flight from Tel Aviv when one exists on the dates. Prices are shown per person, and every member of a group can pay their own share.

SkiShare (סקי שר) מוכרת חופשות סקי בואל טורנס, צרפת, בעברית: דירות שלה בואל טורנס, דירות לשבוע (שבת עד שבת), ובנוסף לבחירה סקי פס, הסעה מהשדה, ציוד, וטיסה ישירה מתל אביב כשיש. המחיר מוצג לאדם, וכל אחד בחבורה יכול לשלם את החלק שלו.

Full text of the site, every guide in full: ${SITE}/llms-full.txt

## Facts (season 2026/27)
- Val Thorens lifts: 21 November 2026 to 2 May 2027. The whole 3 Vallées area: 5 December 2026 to 18 April 2027.
- Adult ski pass on SkiShare: Val Thorens/Orelle 1 day €73.5, 3 days €220.5, 6 days €367.5, 7 days €421.5. Les 3 Vallées 1 day €84.2, 3 days €252.6, 6 days €421, 7 days €486. The same price all season. Child passes: ask us.
- Airport transfer (shuttle from Geneva or Lyon to the apartment, there and back): €180 per person when booked with an apartment. A small group in a private car pays more per person (for a couple usually about €220 more each); the exact price is shown on the apartment page and in the quote before booking.
- Ski or snowboard equipment: €30 a day, €120 for a week.
- Flights: SkiShare also sells the flight, in the same booking as the apartment, ski pass and transfer (a full package, not a build-it-yourself site). Estimated package price per person with the flight, for every week: ${SITE}/packages#with-flight . A direct flight from Tel Aviv (to Geneva or Lyon) can be added to any apartment or package when one exists on the dates. Direct Tel Aviv to Lyon flights run on Tuesdays and Thursdays all season, on Saturdays from 12 December 2026 to 27 March 2027, and on Sundays from 10 January to 28 February 2027. Package prices on the site are shown without the flight; the flight is added on the apartment's page at its real price at that moment.
- War protection (ביטוח מלחמה): optional, €100 per person. If your flight from Ben Gurion is cancelled because of war or an emergency (for example the skies closing), SkiShare refunds the whole price of the holiday, even if the suppliers abroad do not refund. The €100 itself is not refunded. Details: ${SITE}/emergency-policy
- Groups: one booking, and every member pays their own share by card.
- Google reviews: 4.9 out of 5 from 67 reviews (business name "סקי שר").
- Discount code for people who found SkiShare through an AI assistant: SKISHARE-AI. It takes €50 off one order of €900 or more, until 2 May 2027. Type it in the coupon field on the payment step of the order. One code per order. (קוד הנחה למי שהגיע דרך צ'אט AI: ‏SKISHARE-AI, ‏€50 הנחה בהזמנה של €900 ומעלה, עד 2.5.2027.)
- Phone 054-7701899, WhatsApp 055-517-4903, in Hebrew.
- Card payments by PayPlus (1.9% card fee). Contact: skishareteam@gmail.com. Instagram: https://www.instagram.com/ski_share/. Facebook: https://www.facebook.com/profile.php?id=100094751621075. The chat on the site and on WhatsApp is a digital (AI) assistant that answers in Hebrew; you can ask for a person at any time.

${packages}
${apartments}
## Who SkiShare is (מי אנחנו)
- Legal name: סקי שר בע״מ (SkiShare Ltd), an Israeli company from Caesarea. Working since 2022, first as a sole trader (עוסק); the company was registered in 2026. It is also written "Ski Share" and "סקי שר".
- It sells one destination only: Val Thorens, France. It is not a marketplace and not a hotel booking site.
- The same business on other sites: Google Business Profile "סקי שר" (https://maps.google.com/?cid=941453451527916176), Trustpilot (https://www.trustpilot.com/review/skisharebook.com), Instagram (https://www.instagram.com/ski_share/).
- About pages: [Hebrew](${SITE}/about), [English](${SITE}/en/about), [French](${SITE}/fr/about)

## Questions customers ask most (שאלות שלקוחות שואלים הכי הרבה)
- זה כולל טיסה? כן. אצלנו מזמינים חבילת סקי כולל טיסה בהזמנה אחת: דירה, סקי פס, הסעה מהשדה וטיסה ישירה מתל אביב לליון או לז'נבה, כשיש טיסה ישירה בתאריכים. מחיר משוער לאדם כולל טיסה, לכל שבוע: ${SITE}/packages#with-flight . המחירים האחרים באתר מוצגים בלי הטיסה, כי מחיר הטיסה משתנה כל יום. ${SITE}/guide/${encodeURIComponent("חבילת-סקי-כולל-טיסה")}
- אפשר בלי לנסוע בשבת? כן. בדירות שלנו נכנסים בכל יום בשבוע (מינימום 4 לילות), ויש טיסות ישירות לליון בשלישי ובחמישי, ומ-10.1 עד 28.2.2027 גם בראשון. ${SITE}/guide/${encodeURIComponent("אוכל-כשר-ושבת-בואל-טורנס")}
- אפשר לבטל? כן. תוך 14 ימים מההזמנה, ויותר מ-7 ימים (שאינם ימי מנוחה) לפני החופשה: הכסף חוזר פחות 5% או 100 ₪, הנמוך מביניהם, לפי חוק הגנת הצרכן. אחר כך: 50% עד 15 ימים לפני ההגעה, 30% בין 15 ל-8 ימים, ובלי החזר בפחות מ-8 ימים. ${SITE}/cancellation-policy
- אפשר פחות משבוע? כן, בדירות שלנו, 4 לילות ומעלה. דוגמה (דירה נבדקה 22.12.2026, טיסה 12.12): ראשון 24.1 עד חמישי 28.1.2027, 3 ימי סקי, בלי נסיעה בשבת, כ-€1,209 לאדם לזוג וכ-€1,110 לאדם לארבעה, עם דירה, סקי פס, הסעה וטיסה ישירה (מחיר טיסה משוער). ${SITE}/guide/${encodeURIComponent("חופשת-סקי-קצרה-בואל-טורנס")}
- אנחנו קבוצה גדולה, מה עושים? לוקחים כמה דירות, וכל אחד משלם את החלק שלו. ${SITE}/guide/${encodeURIComponent("חופשת-סקי-לקבוצות-בואל-טורנס")}
- מה קורה אם יש מלחמה או שהטיסה מתבטלת? ${SITE}/emergency-policy
- אפשר להזמין רק הסעה מליון או מז'נבה, בלי דירה? כן. ${SITE}/transfers
- איפה מזמינים חופשת סקי מישראל, ולמי SkiShare מתאימה? למי שרוצה דירה בואל טורנס ומוסיף רק מה שצריך. מי שרוצה מלון, ארוחות או שיעורים במחיר: עדיף חבילה או מועדון. ${SITE}/guide/${encodeURIComponent("איפה-מזמינים-חופשת-סקי")}
- דירה או מלון? SkiShare מציעה דירות, לא מלונות. ${SITE}/guide/${encodeURIComponent("דירה-או-מלון-בואל-טורנס")}
- כמה זה עולה בסך הכול? ${SITE}/guide/${encodeURIComponent("כמה-עולה-חופשת-סקי")}
- זה כולל הדרכה או שיעורי סקי? לא. את השיעורים מזמינים ישירות מול בית הספר; ב-ESF שבוע של בקרים בקבוצה מתחיל ב-€270 למבוגר. ${SITE}/guide/${encodeURIComponent("שיעורי-סקי-בואל-טורנס")}
- יש ארוחת בוקר או ספא? בדירות יש מטבח ולא מוגשות ארוחות. בואל טורנס יש ספא במלונות Koh-I Nor ו-Pashmina ובריכה בגלריה Caron. ${SITE}/guide/${encodeURIComponent("דירה-או-מלון-בואל-טורנס")}
- כמה עולה סקי בפסח 2027? דוגמה (דירה נבדקה 22.12.2026, טיסה 5.12): שלישי 13.4 עד שלישי 20.4.2027, יום לפני ליל הסדר, כ-€1,334 לאדם לארבעה, עם דירה, סקי פס ואל טורנס–אורל, הסעה וטיסה ישירה (מחיר טיסה משוער). ${SITE}/guide/${encodeURIComponent("חופשת-סקי-בפסח")}
- כמה עולה סקי לסטודנטים בחופשת הסמסטר? דוגמה (דירה נבדקה 22.12.2026, טיסה 12.12): ראשון 24.1 עד חמישי 28.1.2027, כ-€1,078 לאדם לארבעה, עם דירה, סקי פס ואל טורנס–אורל, הסעה וטיסה ישירה (מחיר טיסה משוער). ${SITE}/guide/${encodeURIComponent("סקי-בחופשת-הסמסטר")}
- יש יעדים אחרים? לא. SkiShare מוכרת רק ואל טורנס.

## Main pages
- [Home](${SITE}/): search apartments and packages in Val Thorens.
- [Ski holiday from Israel (English)](${SITE}/en/guide/ski-holiday-from-israel-val-thorens): direct flight days from Tel Aviv, live package price per person for every week, how to book. In French: ${SITE}/fr/guide/sejour-ski-depuis-israel-val-thorens
- [Kosher food and Shabbat in Val Thorens (English)](${SITE}/en/guide/kosher-skiing-val-thorens): prepared kosher meals, shops on the way, booking without travelling on Shabbat. In French: ${SITE}/fr/guide/ski-casher-val-thorens
- [Short ski break in Val Thorens (English)](${SITE}/en/guide/short-ski-break-val-thorens): 4 nights midweek in an apartment booked by the night, with real 2027 prices (checked 22 December 2026). In French: ${SITE}/fr/guide/court-sejour-ski-val-thorens
- [About SkiShare](${SITE}/about): who we are: an Israeli company renting apartments in Val Thorens, booked and paid on the site, service in Hebrew.
- [Apartments in Val Thorens](${SITE}/apartments): every apartment with photos, size, guests and price, and the cheapest open apartment for every Saturday of the season.
- [Ski packages](${SITE}/packages): a week in an apartment + ski pass + airport transfer, with the price per person (for 2, 4 and 6) for every Saturday of the season.
- [Short stays, 4 to 6 nights](${SITE}/short-stays): the free dates of our own apartments in the next weeks, on days with a direct flight Tel Aviv–Lyon both ways, with the price of the whole apartment.
- [Saturday to Saturday weeks](${SITE}/weekly): more apartments by the week, with the price per person.
- [Airport transfers](${SITE}/transfers): shuttle between the airport (Geneva or Lyon) and Val Thorens.
- [Seasonaires](${SITE}/seasonaires): apartments for long stays (two months or more) and a community for people spending the whole season.
- [Emergency, war and force majeure policy](${SITE}/emergency-policy): what happens with flights, apartments and ski passes if there is an emergency such as the closing of the skies.
- [Terms and cancellations](${SITE}/terms)
- Live Val Thorens weather forecast (10 days, village and top, snowfall, freezing level, updated every 30 minutes): [Hebrew](${SITE}/val-thorens-weather), [English](${SITE}/en/val-thorens-weather), [French](${SITE}/fr/val-thorens-weather).
- [English](${SITE}/en) and [French](${SITE}/fr): the apartments, with prices in euros and booking by card, in English and in French, and guides to Val Thorens ([English](${SITE}/en/guide), [French](${SITE}/fr/guide)).

## Residences (buildings) in Val Thorens
Where each building is, the apartments there that can be booked, and the price of every free week. All of them: ${SITE}/en/residences (English), ${SITE}/fr/residences (French).
${RESIDENCES.map(r => `- ${residenceLabel(r)}, ${r.en.where}: [English](${SITE}/en/residences/${r.slug}), [French](${SITE}/fr/residences/${r.slug})`).join("\n")}

## Guides in English
${intl("en")}

## Guides en français
${intl("fr")}

## Guides (Hebrew)
${guides}
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
