import Link from "next/link";
import { pageMeta } from "@/lib/page-meta";
import { breadcrumbLd, faqLd, ldJson } from "@/lib/site";
import { wrap, card, h2, PageTop, CheckList } from "@/components/ui";
import SearchWidget from "@/components/SearchWidget";
import { loadPackageWeeks } from "@/lib/package-prices-server";
import { PACKAGE_GROUPS, packageHref, type PackageGroup, type PackageWeek } from "@/lib/package-prices";
import { LIFT_DATES, PASS_AREA_LABEL, TRANSFER_PRICE } from "@/lib/deal-pricing";
import { equipCost } from "@/lib/pricing";
import { loadWeekFlights } from "@/lib/week-flights-server";
import { flightUnit } from "@/lib/flight-margin";
import { HOLIDAY_WEEKS } from "@/lib/holiday-weeks";

/*
 * "חבילת סקי לואל טורנס": what a package is, its price per person for every
 * Saturday of the season (the cheapest open apartment, ours or the agency's), how to book and the questions people ask. Rendered
 * on the server, so search engines and AI answers read the prices too.
 * The address is plain ASCII, so rebuilding it every hour is safe (a Hebrew
 * one isn't on Vercel, see the guides).
 */
export const revalidate = 3600;

export const metadata = pageMeta({
  title: "חבילות סקי לואל טורנס 2027: מחיר לאדם, גם כולל טיסה | SkiShare",
  description: "חבילות סקי בואל טורנס לשבוע: דירה משבת לשבת, סקי פס והסעה מהשדה, במחיר לאדם לזוג, ל-4, ל-6 ול-8, וגם מחיר משוער כולל טיסה ישירה. כל אחד משלם את החלק שלו.",
  path: "/packages",
});

const dm = (iso: string) => { const [, m, d] = iso.split("-"); return `${Number(d)}.${Number(m)}`; };
const dmy = (iso: string) => { const [y, m, d] = iso.split("-"); return `${Number(d)}.${Number(m)}.${y}`; };
const eur = (n: number) => `€${n.toLocaleString("en-US")}`;
const GROUP_LABEL: Record<PackageGroup, string> = { 2: "לזוג", 4: "ל-4", 6: "ל-6" };
const weeklyHref = (week: string, n: number) => `/weekly?week=${week}&deal=full&guests=${n}`;

/** the cheapest and the dearest week for a group of 4, for the answer about the price */
function range4(weeks: PackageWeek[]) {
  const priced = weeks.filter(w => w.perPerson[4] !== null) as (PackageWeek & { perPerson: Record<4, number> })[];
  if (priced.length < 2) return null;
  const sorted = [...priced].sort((a, b) => a.perPerson[4] - b.perPerson[4]);
  return { low: sorted[0], high: sorted[sorted.length - 1] };
}

const p = "text-[16px] md:text-[17px] leading-relaxed text-body";
const th = "text-start align-bottom font-bold text-ink px-2 md:px-4 py-2.5 bg-soft";
const td = "text-start align-top px-2 md:px-4 py-2.5 border-t border-line";

export default async function PackagesPage() {
  const data = await loadPackageWeeks().catch(() => null);
  const weeks = data?.weeks ?? [];
  const r = range4(weeks);
  const flights = await loadWeekFlights(weeks.map(w => w.week)).catch(() => new Map<string, never>());
  // package + the direct flight we last saw for that Saturday, per person
  const flown = weeks.flatMap(w => {
    const f = flights.get(w.week);
    return f ? [{ w, f, at: (n: PackageGroup) => (w.perPerson[n] === null ? null : w.perPerson[n]! + flightUnit(f.price, n)) }] : [];
  });
  const flown4 = flown.map(x => ({ week: x.w.week, v: x.at(4) })).filter((x): x is { week: string; v: number } => x.v !== null).sort((a, b) => a.v - b.v)[0];
  // a group of 8, in one apartment or in two
  const eights = weeks.flatMap(w => {
    const f = flights.get(w.week);
    return w.eight ? [{ w, e: w.eight, air: f ? w.eight.perPerson + flightUnit(f.price, 8) : null }] : [];
  });
  const eightLow = eights.length ? eights.reduce((a, b) => (b.e.perPerson < a.e.perPerson ? b : a)) : null;
  const eightAir = eights.filter(x => x.air !== null).sort((a, b) => a.air! - b.air!)[0];
  const checks = flown.map(x => x.f.checked).sort();
  // "package with flight, January 2027, price per person": one sentence per month an AI answer can quote
  const MONTHS_HE: Record<string, string> = { "01": "בינואר", "02": "בפברואר", "03": "במרץ", "04": "באפריל" };
  const flownByMonth = Object.entries(MONTHS_HE).flatMap(([m, name]) => {
    const vs = flown.filter(x => x.w.week.slice(5, 7) === m).flatMap(x => PACKAGE_GROUPS.map(n => ({ v: x.at(n), n, week: x.w.week }))).filter((x): x is { v: number; n: PackageGroup; week: string } => x.v !== null);
    const best = vs.sort((a, b) => a.v - b.v)[0];
    return best ? [`${name} ${best.week.slice(0, 4)} מ-${eur(best.v)} לאדם (${GROUP_LABEL[best.n]}, שבוע של ${dm(best.week)})`] : [];
  });
  const equipWeek = equipCost(6);
  const [tvOpen, tvClose] = LIFT_DATES.trois_vallees;
  const passDays = weeks[0]?.passDays ?? 6;

  const faq = [
    ...(r ? [{
      q: "כמה עולה חבילת סקי לואל טורנס?",
      a: `לקבוצה של 4, החבילה (דירה לשבוע, סקי פס והסעה) מתחילה עכשיו ב-${eur(r.low.perPerson[4])} לאדם בשבוע של ${dm(r.low.week)}, ומגיעה ל-${eur(r.high.perPerson[4])} לאדם בשבוע של ${dm(r.high.week)}. המחיר לכל שבוע בטבלה למעלה, מהדירות שעוד פנויות.`,
    }] : []),
    ...(r ? [{
      q: "יש לכם חבילות סקי בצרפת? ודילים?",
      a: `כן, לאתר אחד בצרפת: ואל טורנס, בשלושת העמקים, בגובה 2,300 מטר. החבילה היא דירה לשבוע, סקי פס והסעה מהשדה, מ-${eur(r.low.perPerson[4])} לאדם בארבעה בשבוע של ${dm(r.low.week)}. אין אצלנו "דיל" לזמן מוגבל: המחיר של כל שבוע מופיע בטבלה, והשבועות הזולים הם תחילת ינואר, ומסוף מרץ עד סוף אפריל.`,
    }] : []),
    ...(flown4 ? [{
      q: "כמה עולה חבילת סקי לואל טורנס כולל טיסה?",
      a: `לקבוצה של 4, דירה לשבוע, סקי פס, הסעה וטיסה ישירה מתל אביב לליון יוצאים בערך ${eur(flown4.v)} לאדם בשבוע של ${dm(flown4.week)}. זה לפי מחיר הטיסה האחרון שבדקנו, בלי מזוודה. המחיר הסופי של הטיסה הוא זה שמופיע כשמזמינים.`,
    }] : []),
    ...(eightLow ? [{
      q: "כמה עולה חבילת סקי לקבוצה של 8?",
      a: `ל-8 אנשים, דירה לשבוע, סקי פס והסעה מתחילים עכשיו ב-${eur(eightLow.e.perPerson)} לאדם בשבוע של ${dm(eightLow.w.week)}, ${eightLow.e.apartments === 1 ? "בדירה אחת" : "בשתי דירות"}.${eightAir ? ` עם טיסה ישירה זה יוצא בערך ${eur(eightAir.air!)} לאדם בשבוע של ${dm(eightAir.w.week)}, לפי מחיר הטיסה האחרון שבדקנו ובלי מזוודה.` : ""}`,
    }] : []),
    {
      q: "הטיסה כלולה בחבילה?",
      a: "המחיר בטבלה הוא בלי טיסה, ואפשר להוסיף אותה: בעמוד הדירה מוסיפים טיסה ישירה הלוך וחזור לז'נבה או לליון כשיש כזו בתאריכים, במחיר האמיתי באותו רגע. טיסות ישירות מתל אביב לליון יש בימי שלישי וחמישי כל העונה, בשבת מ-12.12.2026 עד 27.3.2027, ובראשון מ-10.1 עד 28.2.2027. אפשר גם להזמין טיסה לבד ולקחת מאיתנו רק את החבילה.",
    },
    {
      q: "איזה סקי פס יש בחבילה?",
      a: `סקי פס לשלושת העמקים כששלושת העמקים פתוחים, מ-${dmy(tvOpen)} עד ${dmy(tvClose)}. בשבועות שלפני ואחרי, סקי פס לואל טורנס ואורל. הפס הוא ל-${passDays} ימי סקי בשבוע של 7 לילות.`,
    },
    {
      q: "אפשר להזמין רק דירה?",
      a: "כן. בכל דירה אפשר לבחור רק דירה, או דירה עם סקי פס, הסעה וציוד. מה שבוחרים, זה מה שמשלמים.",
    },
    {
      q: "איך משלמים כשאנחנו קבוצה?",
      a: "כל אחד יכול לשלם את החלק שלו בקישור נפרד, ואין צורך שאחד ישלם על כולם.",
    },
    {
      q: "מה קורה אם יש מלחמה או שהשמיים נסגרים?",
      a: "אפשר להוסיף בהזמנה ביטוח מלחמה ב-€100 לאדם: אם הטיסה שלכם מנתב״ג בוטלה בגלל מלחמה או מצב חירום, למשל סגירת השמיים, מחזירים לכם את כל מחיר החופשה, גם אם הספקים בחו״ל לא מחזירים. דמי הביטוח עצמם לא מוחזרים, וביטול מרצון לא מכוסה. בלי הביטוח חלים תנאים אחרים, והם כתובים מראש במדיניות החירום.",
    },
  ];

  // the cheapest per-person price of any week and group size: the "from €X per person" AI answers quote
  const all = weeks.flatMap(w => PACKAGE_GROUPS.map(n => ({ w, n, v: w.perPerson[n] })))
    .filter((x): x is { w: PackageWeek; n: PackageGroup; v: number } => x.v !== null);
  const from = all.length ? all.reduce((a, b) => (b.v < a.v ? b : a)) : null;
  const to = all.length ? all.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  const SITE = "https://skisharebook.com";
  const addDays = (iso: string, d: number) => new Date(Date.parse(iso) + d * 864e5).toISOString().slice(0, 10);
  const productLd = from && to ? {
    "@context": "https://schema.org",
    "@type": "Product",
    name: "חבילת סקי לואל טורנס לשבוע: דירה, סקי פס והסעה",
    alternateName: "Val Thorens ski package: apartment, lift pass and airport transfer",
    description: `שבוע בדירה בואל טורנס (שבת עד שבת), סקי פס ל-${passDays} ימים והסעה מז'נבה או מליון, הלוך וחזור. החל מ-${eur(from.v)} לאדם. עונת 2026/27.`,
    image: [`${SITE}/hero-ski.jpg`, `${SITE}/apt1.jpg`, `${SITE}/apt2.jpg`, `${SITE}/chalet-interior.jpg`],
    brand: { "@type": "Brand", name: "SkiShare" },
    category: "Ski holiday package",
    url: `${SITE}/packages`,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "EUR",
      lowPrice: from.v,
      highPrice: to.v,
      offerCount: all.length,
      availability: "https://schema.org/InStock",
      seller: { "@type": "TravelAgency", name: "SkiShare", url: SITE },
      offers: weeks.slice(0, 20).flatMap(w => PACKAGE_GROUPS.filter(n => w.perPerson[n] !== null).map(n => ({
        "@type": "Offer",
        name: `${dmy(w.week)} – ${dmy(addDays(w.week, 7))}, ${n} אנשים, לאדם`,
        price: w.perPerson[n],
        priceCurrency: "EUR",
        availability: "https://schema.org/InStock",
        validThrough: w.week,
        url: `${SITE}${packageHref(w, n)}`,
        priceSpecification: { "@type": "UnitPriceSpecification", price: w.perPerson[n], priceCurrency: "EUR", referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitText: "person" } },
      }))),
    },
  } : null;
  const tripLd = from ? {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "חבילות סקי לואל טורנס לפי שבוע, עונת 2026/27",
    itemListElement: weeks.slice(0, 20).filter(w => PACKAGE_GROUPS.some(n => w.perPerson[n] !== null)).map((w, i) => {
      const v = Math.min(...PACKAGE_GROUPS.map(n => w.perPerson[n]).filter((x): x is number => x !== null));
      return {
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "TouristTrip",
          name: `חבילת סקי לואל טורנס ${dmy(w.week)} – ${dmy(addDays(w.week, 7))}`,
          description: `7 לילות בדירה, סקי פס ${PASS_AREA_LABEL[w.area]} ל-${w.passDays} ימים והסעה מהשדה. החל מ-${eur(v)} לאדם.`,
          image: `${SITE}/apt${(i % 3) + 1}.jpg`,
          url: `${SITE}${weeklyHref(w.week, 4)}`,
          touristType: "Skiers",
          itinerary: { "@type": "Place", name: "Val Thorens, France" },
          provider: { "@type": "TravelAgency", name: "SkiShare", url: SITE },
          offers: { "@type": "Offer", price: v, priceCurrency: "EUR", availability: "https://schema.org/InStock", validFrom: new Date().toISOString().slice(0, 10), url: `${SITE}${weeklyHref(w.week, 4)}` },
        },
      };
    }),
  } : null;

  return (
    <div className="flex-1 bg-white" dir="rtl">
      {productLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(productLd) }} />}
      {tripLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(tripLd) }} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([["דף הבית", "/"], ["חבילות סקי לואל טורנס", "/packages"]])) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(faqLd(faq)) }} />
      <PageTop
        soft
        crumbs={[{ label: "דף הבית", href: "/" }, { label: "חבילות סקי" }]}
        title="חבילות סקי לואל טורנס"
        sub={from
          ? `החל מ-${eur(from.v)} לאדם לשבוע: דירה בואל טורנס, סקי פס והסעה מהשדה. כל אחד מהחבורה משלם את החלק שלו.`
          : "דירה לשבוע, סקי פס והסעה מהשדה, במחיר לאדם. כל אחד מהחבורה משלם את החלק שלו."}
      >
        <div className="mt-6 md:mt-8">
          <SearchWidget initialDeal="full" flat />
        </div>
      </PageTop>

      <div className={`${wrap} py-10 md:py-14 flex flex-col gap-12 md:gap-14 max-w-[900px]`}>
        <section aria-labelledby="whats-in" className="flex flex-col gap-4">
          <h2 id="whats-in" className={h2}>מה יש בחבילה</h2>
          <CheckList className={p} items={[
            <span key="apt"><strong className="text-ink">דירה לשבוע בואל טורנס,</strong> משבת לשבת, לכל החבורה.</span>,
            <span key="pass"><strong className="text-ink">סקי פס ל-{passDays} ימים</strong> שמתאים לתאריכים: שלושת העמקים כשהם פתוחים, ואל טורנס ואורל בתחילת העונה ובסופה.</span>,
            <span key="transfer"><strong className="text-ink">הסעה מהשדה, הלוך וחזור,</strong> מז&apos;נבה או מליון: מחושבת לפי {eur(TRANSFER_PRICE)} לאדם. ברכב פרטי לזוג או לקבוצה קטנה היא עולה יותר, והמחיר המדויק מופיע בעמוד הדירה לפני שמזמינים.</span>,
          ]} />
          <p className={p}>
            ואם רוצים, מוסיפים בעמוד הדירה: ציוד סקי ({eur(30)} ליום, {eur(equipWeek)} לשבוע), וטיסה ישירה כשיש.
          </p>
        </section>

        <section aria-labelledby="by-week" className="flex flex-col gap-4">
          <h2 id="by-week" className={h2}>מחיר חבילה לכל שבוע בעונה</h2>
          <p className={p}>
            המחיר לאדם לפי כמה שאתם: הדירה הכי זולה שעוד פנויה ומתאימה לכם, מחולקת ביניכם, ועוד סקי פס והסעה. לוחצים על מחיר ומגיעים לדירה, או לרשימת הדירות של אותו שבוע.
          </p>
          {weeks.length > 0 ? (
            <div className={`${card} overflow-x-auto`}>
              <table className="w-full text-[14px] md:text-[16px] leading-snug tabular-nums">
                <caption className="text-start font-bold text-ink text-[14px] md:text-[15px] px-2 md:px-4 pt-3 pb-2.5">
                  נכון ל-{dmy(data!.asOf)}, לאדם, דירה + סקי פס + הסעה
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className={th}>שבת כניסה</th>
                    {PACKAGE_GROUPS.map(n => <th key={n} scope="col" className={th}>{GROUP_LABEL[n]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {weeks.map(w => (
                    <tr key={w.week}>
                      <th scope="row" className={`${td} font-bold text-ink`}>
                        <Link href={weeklyHref(w.week, 4)} className="text-accent hover:text-accent-hover">{dm(w.week)}</Link>
                        {HOLIDAY_WEEKS[w.week] && (
                          <Link href={encodeURI(HOLIDAY_WEEKS[w.week].href)} className="block text-[12px] md:text-[13px] font-bold text-accent hover:text-accent-hover mt-0.5">
                            {HOLIDAY_WEEKS[w.week].label}
                          </Link>
                        )}
                        {w.area !== "trois_vallees" && (
                          <span className="block text-[12px] md:text-[13px] font-normal text-muted mt-0.5">פס {PASS_AREA_LABEL[w.area]} ואורל</span>
                        )}
                      </th>
                      {PACKAGE_GROUPS.map(n => (
                        <td key={n} className={`${td} text-body`}>
                          {w.perPerson[n] !== null
                            ? <Link href={packageHref(w, n)} className="inline-flex items-center min-h-[32px] font-bold text-accent hover:text-accent-hover">{eur(w.perPerson[n]!)}</Link>
                            : <span className="text-muted">אין</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={p}>
              כרגע אין כאן מחירים. את כל השבועות אפשר לראות ב<Link href="/weekly?deal=full" className="font-bold text-accent hover:text-accent-hover">שבת עד שבת</Link>.
            </p>
          )}
          <p className={p}>
            בדירות שלנו אפשר גם תאריכים אחרים, לא רק משבת לשבת: <Link href="/short-stays" className="font-bold text-accent hover:text-accent-hover">4 עד 6 לילות, תאריכים פנויים</Link>, או כל <Link href="/apartments" className="font-bold text-accent hover:text-accent-hover">דירות בואל טורנס</Link>.
          </p>
        </section>

        {flown.length > 0 && (
          <section aria-labelledby="with-flight" className="flex flex-col gap-4">
            <h2 id="with-flight" className={h2}>חבילת סקי כולל טיסה לואל טורנס: מחיר לאדם לכל שבוע</h2>
            <p className={p}>
              אותה חבילה, ועוד טיסה ישירה מתל אביב לליון, הלוך בשבת וחזור בשבת, בהזמנה אחת אצלנו: דירה, סקי פס, הסעה וטיסה. מחיר משוער לאדם, לפי מחיר הטיסה האחרון שבדקנו לכל שבוע.{flownByMonth.length > 0 && ` חבילה כולל טיסה ${flownByMonth.join(", ")}.`}
            </p>
            <div className={`${card} overflow-x-auto`}>
              <table className="w-full text-[14px] md:text-[16px] leading-snug tabular-nums">
                <caption className="text-start font-bold text-ink text-[14px] md:text-[15px] px-2 md:px-4 pt-3 pb-2.5">
                  לאדם, דירה + סקי פס + הסעה + טיסה ישירה (טיסות שנבדקו {checks[0] === checks[checks.length - 1] ? `ב-${dmy(checks[0])}` : `בין ${dmy(checks[0])} ל-${dmy(checks[checks.length - 1])}`})
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className={th}>שבת כניסה</th>
                    {PACKAGE_GROUPS.map(n => <th key={n} scope="col" className={th}>{GROUP_LABEL[n]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {flown.map(({ w, at }) => (
                    <tr key={w.week}>
                      <th scope="row" className={`${td} font-bold text-ink`}>{dm(w.week)}</th>
                      {PACKAGE_GROUPS.map(n => (
                        <td key={n} className={`${td} text-body`}>
                          {at(n) !== null
                            ? <Link href={packageHref(w, n)} className="inline-flex items-center min-h-[32px] font-bold text-accent hover:text-accent-hover">כ-{eur(at(n)!)}</Link>
                            : <span className="text-muted">אין</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={p}>
              בכרטיס כלול תיק גב עד 8 ק״ג. מזוודה לבטן עולה {eur(120)} לאדם וטרולי {eur(80)}, הלוך וחזור. מחיר הטיסה משתנה כל הזמן, והמחיר הסופי הוא זה שמופיע כשמזמינים.
            </p>
          </section>
        )}

        {eights.length > 0 && (
          <section aria-labelledby="group-8" className="flex flex-col gap-4">
            <h2 id="group-8" className={h2}>ואם אנחנו 8?</h2>
            <p className={p}>
              לפעמים שתי דירות זולות יותר מדירה אחת גדולה. הנה האפשרות הכי זולה שעוד פנויה בכל שבוע, לאדם. לוחצים על מחיר ורואים את הדירות, וגם שתי דירות יחד אפשר לסגור בהזמנה אחת.
            </p>
            <div className={`${card} overflow-x-auto`}>
              <table className="w-full text-[14px] md:text-[16px] leading-snug tabular-nums">
                <caption className="text-start font-bold text-ink text-[14px] md:text-[15px] px-2 md:px-4 pt-3 pb-2.5">
                  נכון ל-{dmy(data!.asOf)}, לאדם בקבוצה של 8, דירה + סקי פס + הסעה
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className={th}>שבת כניסה</th>
                    <th scope="col" className={th}>בלי טיסה</th>
                    <th scope="col" className={th}>עם טיסה ישירה</th>
                    <th scope="col" className={th}>איפה ישנים</th>
                  </tr>
                </thead>
                <tbody>
                  {eights.map(({ w, e, air }) => (
                    <tr key={w.week}>
                      <th scope="row" className={`${td} font-bold text-ink`}>{dm(w.week)}</th>
                      <td className={td}><Link href={`/search?checkin=${w.week}&checkout=${addDays(w.week, 7)}&guests=8&deal=full`} className="inline-flex items-center min-h-[32px] font-bold text-accent hover:text-accent-hover">{eur(e.perPerson)}</Link></td>
                      <td className={`${td} text-body`}>{air !== null ? `כ-${eur(air)}` : <span className="text-muted">לא נבדק</span>}</td>
                      <td className={`${td} text-body`}>{e.apartments === 1 ? "דירה אחת" : "שתי דירות"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section aria-labelledby="how" className="flex flex-col gap-4">
          <h2 id="how" className={h2}>איך מזמינים</h2>
          <ol className="flex flex-col gap-2.5">
            {[
              "בוחרים שבוע וכמה אתם, בחיפוש למעלה או בטבלה.",
              "בוחרים דירה. בעמוד הדירה רואים מה כלול ומוסיפים סקי פס, הסעה, ציוד וטיסה ישירה כשיש.",
              "מזמינים, וכל אחד משלם את החלק שלו בקישור משלו. אפשר גם לקבל הצעת מחיר ב-PDF.",
            ].map((t, i) => (
              <li key={i} className="flex gap-3 text-[16px] md:text-[17px] leading-relaxed text-body">
                <span className="mt-[2px] w-[26px] h-[26px] rounded-full bg-accent-soft text-accent text-[14px] font-bold flex items-center justify-center shrink-0 tabular-nums">{i + 1}</span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
          <p className={p}>
            מה לא כלול: טיסה (רק אם מוסיפים), אוכל, בית ספר לסקי וביטוח נסיעות. ברוב הדירות מצעים, מגבות וניקיון בסוף השהות לא כלולים, ואפשר להזמין אותם מראש. זה כתוב בתיאור של כל דירה.
          </p>
        </section>

        <section aria-labelledby="faq" className="flex flex-col gap-4">
          <h2 id="faq" className={h2}>שאלות על חבילות סקי</h2>
          <div className="flex flex-col gap-3">
            {faq.map(f => (
              <div key={f.q} className={`${card} p-4 md:p-5`}>
                <h3 className="font-bold text-[17px] text-ink">{f.q}</h3>
                <p className={`${p} mt-1.5`}>
                  {f.a}
                  {f.q.startsWith("מה קורה אם") && <> <Link href="/emergency-policy" className="font-bold text-accent hover:text-accent-hover">מדיניות החירום</Link></>}
                </p>
              </div>
            ))}
          </div>
        </section>

        <nav aria-label="עוד בתכנון" className="flex flex-wrap gap-x-5 gap-y-2 text-[16px]">
          <Link href="/weekly?deal=full" className="font-bold text-accent hover:text-accent-hover">כל השבועות, שבת עד שבת</Link>
          <Link href="/transfers" className="font-bold text-accent hover:text-accent-hover">הסעות לואל טורנס</Link>
          <Link href={encodeURI("/guide/חבילת-סקי-כולל-טיסה")} className="font-bold text-accent hover:text-accent-hover">חבילת סקי כולל טיסה</Link>
          <Link href={encodeURI("/guide/מחיר-סקי-פס-ואל-טורנס")} className="font-bold text-accent hover:text-accent-hover">מחיר סקי פס</Link>
          <Link href={encodeURI("/guide/מתי-לנסוע-לואל-טורנס")} className="font-bold text-accent hover:text-accent-hover">מתי לנסוע</Link>
          <Link href={encodeURI("/guide/חופשת-סקי-לקבוצות-בואל-טורנס")} className="font-bold text-accent hover:text-accent-hover">חופשת סקי לקבוצות</Link>
        </nav>
      </div>
    </div>
  );
}

