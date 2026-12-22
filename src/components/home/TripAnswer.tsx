import Link from "next/link";
import BuildPackage from "@/components/BuildPackage";
import { loadPackageWeeks } from "@/lib/package-prices-server";
import { loadWeekFlights } from "@/lib/week-flights-server";
import { flightUnit } from "@/lib/flight-margin";

/*
 * The homepage's plain answer to "חופשת סקי בואל טורנס": what a week costs
 * per person right now (the open weeks of /packages), what the price holds,
 * the direct flights, and where to read more. Every number is live or a
 * fact that is already on the site (llms.txt, the guides).
 */

const eur = (n: number) => `€${n.toLocaleString("en-US")}`;
const dm = (iso: string) => { const [, m, d] = iso.split("-"); return `${Number(d)}.${Number(m)}`; };
const guide = (slug: string) => encodeURI(`/guide/${slug}`);
const link = "font-bold text-[#1652F0] hover:text-[#0E3FC2]";

const facts = [
  {
    title: "מה יש במחיר",
    text: "דירה לשבוע, סקי פס והסעה מהשדה הלוך וחזור. ציוד וטיסה מוסיפים אם רוצים, ומי שצריך רק דירה מזמין רק דירה.",
    href: "/packages", label: "חבילות סקי",
  },
  {
    title: "טיסות ישירות מתל אביב",
    text: "לליון יש טיסה ישירה בימי שלישי וחמישי כל העונה, בשבתות מ-12.12.2026 עד 27.3.2027, ובימי ראשון מ-10.1 עד 28.2.2027. מהשדה יש הסעה עד הדירה.",
    href: guide("איך-מגיעים-לואל-טורנס-מישראל"), label: "איך מגיעים",
  },
  {
    title: "לא חייבים משבת לשבת",
    text: "בדירות שלנו נכנסים בכל יום בשבוע, מ-4 לילות. מתאים גם למי שלא נוסע בשבת וגם לחופשה קצרה.",
    href: guide("חופשת-סקי-קצרה-בואל-טורנס"), label: "חופשה קצרה",
  },
];

const more = [
  { href: guide("כמה-עולה-חופשת-סקי"), label: "כמה עולה חופשת סקי" },
  { href: guide("מתי-לנסוע-לואל-טורנס"), label: "מתי לנסוע" },
  { href: guide("מחיר-סקי-פס-ואל-טורנס"), label: "מחיר סקי פס" },
  { href: guide("חופשת-סקי-לקבוצות-בואל-טורנס"), label: "חופשת סקי לקבוצות" },
  { href: guide("חופשת-סקי-לזוגות-בואל-טורנס"), label: "חופשת סקי לזוגות" },
  { href: guide("חופשת-סקי-ראשונה"), label: "חופשת סקי ראשונה" },
  { href: guide("ואל-טורנס-למשפחות"), label: "ואל טורנס למשפחות" },
];

export default async function TripAnswer() {
  const data = await loadPackageWeeks().catch(() => null);
  const priced = (data?.weeks ?? []).filter(w => w.perPerson[4] !== null);
  const sorted = [...priced].sort((a, b) => a.perPerson[4]! - b.perPerson[4]!);
  const low = sorted[0], high = sorted[sorted.length - 1];
  // with the direct flight we last saw, for the cheapest such week (an estimate, see week-flights-server)
  const flights = await loadWeekFlights(priced.map(w => w.week)).catch(() => new Map<string, never>());
  const flown = priced.flatMap(w => { const f = flights.get(w.week); return f ? [{ week: w.week, v: w.perPerson[4]! + flightUnit(f.price, 4) }] : []; }).sort((a, b) => a.v - b.v)[0];
  return (
    <section aria-labelledby="trip-answer" className="max-w-[1240px] mx-auto px-5 md:px-6 py-10 md:py-14 flex flex-col gap-7 md:gap-9">
      <div className="max-w-[820px] flex flex-col gap-3">
        <h2 id="trip-answer" className="font-display text-[28px] md:text-[40px] font-bold tracking-tight leading-tight">כמה עולה חופשת סקי <span className="marker">בואל טורנס?</span></h2>
        {low && high && low !== high ? (
          <p className="text-[16px] md:text-[18px] leading-[1.7] text-[#3D4B63]">
            שבוע בואל טורנס לחבורה של 4, עם דירה, סקי פס והסעה מהשדה, מתחיל עכשיו ב-<b className="text-ink">{eur(low.perPerson[4]!)} לאדם</b> (השבוע של {dm(low.week)})
            ומגיע ל-{eur(high.perPerson[4]!)} לאדם בשבוע הכי מבוקש ({dm(high.week)}). {flown
              ? <>זה בלי הטיסה. עם טיסה ישירה מתל אביב, זה יוצא <Link href="/packages#with-flight" className={link}>בערך {eur(flown.v)} לאדם</Link> בשבוע של {dm(flown.week)}, בלי מזוודה.</>
              : "זה בלי הטיסה, ואותה מוסיפים כשיש ישירה בתאריכים שלכם."}
          </p>
        ) : (
          <p className="text-[16px] md:text-[18px] leading-[1.7] text-[#3D4B63]">
            המחיר תלוי בשבוע ובכמה אתם. בוחרים תאריכים, ורואים מחיר לאדם עם דירה, סקי פס והסעה מהשדה. את הטיסה מוסיפים כשיש ישירה בתאריכים שלכם.
          </p>
        )}
      </div>

      <BuildPackage initial={data} title="המחיר לאדם בשבועות הקרובים" max={6} homeLink={false} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-10 gap-y-6">
        {facts.map(f => (
          <div key={f.title} className="border-t-2 border-[#0B1B33] pt-4 flex flex-col gap-2">
            <h3 className="font-bold text-[18px] md:text-[20px]">{f.title}</h3>
            <p className="text-[15px] md:text-[16px] leading-[1.65] text-[#3D4B63]">{f.text}</p>
            <Link href={f.href} className={`${link} text-[15px] mt-auto`}>{f.label} ←</Link>
          </div>
        ))}
      </div>

      <nav aria-label="עוד על חופשת סקי בואל טורנס" className="flex flex-wrap gap-x-5 gap-y-2 text-[15px] md:text-[16px]">
        {more.map(m => <Link key={m.href} href={m.href} className={link}>{m.label}</Link>)}
      </nav>
    </section>
  );
}
