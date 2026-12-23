import Link from "next/link";
import OpenStays from "@/components/OpenStays";
import { h2, PageTop, wrap } from "@/components/ui";
import { loadOpenStays } from "@/lib/open-stays-server";
import { pageMeta } from "@/lib/page-meta";
import { breadcrumbLd, faqLd, ldJson } from "@/lib/site";

/*
 * Short ski trips that can be booked right now: our own apartments, 4 to 6 nights, on days with a
 * direct flight both ways. The plain address is ASCII, so rebuilding it on a timer is safe.
 */
export const revalidate = 900;

export const metadata = pageMeta({
  title: "סקי ל-4 עד 6 לילות בואל טורנס: תאריכים פנויים ומחירים | SkiShare",
  description: "חופשת סקי קצרה בואל טורנס, בלי לקחת שבוע שלם: הדירות שלנו שפנויות עכשיו ל-4, 5 או 6 לילות, בימים שיש טיסה ישירה מתל אביב, עם מחיר לדירה ולאדם.",
  path: "/short-stays",
});

const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const p = "text-[16px] md:text-[17px] leading-relaxed text-body";
const link = "font-bold text-accent hover:text-accent-hover";
const dm = (iso: string) => { const [, m, d] = iso.split("-"); return `${Number(d)}.${Number(m)}`; };
const GUIDE = encodeURI("/guide/חופשת-סקי-קצרה-בואל-טורנס");

export default async function ShortStaysPage() {
  const stays = await loadOpenStays();
  const months = [...new Set(stays.map(s => s.checkin.slice(0, 7)))];
  const low = stays.length ? stays.reduce((a, b) => (b.options[0].price < a.options[0].price ? b : a)) : null;
  const faq = [
    ...(low ? [{
      q: "כמה עולה דירה בואל טורנס ל-4 לילות?",
      a: `הזולה ביותר שפנויה בשבועות הקרובים עולה €${low.options[0].price.toLocaleString("en-US")} ל-${low.nights} לילות, לדירה כולה, כולל ניקיון (${dm(low.checkin)} עד ${dm(low.checkout)}). סקי פס, הסעה, ציוד וטיסה מוסיפים בעמוד הדירה.`,
    }] : []),
    { q: "כמה ימי סקי יש ב-4 לילות?", a: "שלושה. ביום ההגעה כמעט לא מספיקים לגלוש, אז ימי הסקי הם מספר הלילות פחות אחד." },
    { q: "באילו ימים יש טיסה ישירה?", a: "לפי הבדיקה שלנו, לליון יש טיסה ישירה מתל אביב בימי שלישי וחמישי כל העונה, בשבת עד 27.3.2027, ובראשון מ-10.1 עד 28.2.2027. לוח הטיסות יכול להשתנות." },
    { q: "אפשר גם תאריכים אחרים?", a: "כן. בדירות שלנו נכנסים ויוצאים בכל יום שפנוי, מ-4 לילות. אפשר גם פחות, בתוספת חד-פעמית של €100." },
  ];
  return (
    <div className="flex-1 bg-white" dir="rtl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([["דף הבית", "/"], ["חופשות סקי קצרות", "/short-stays"]])) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(faqLd(faq)) }} />
      <PageTop soft crumbs={[{ label: "דף הבית", href: "/" }, { label: "חופשות סקי קצרות" }]}
        title="סקי ל-4 עד 6 לילות בואל טורנס"
        sub="הדירות שלנו שפנויות עכשיו, בימים שיש בהם טיסה ישירה לליון הלוך וחזור. המחיר לדירה כולה, כולל ניקיון. סקי פס, הסעה, ציוד וטיסה מוסיפים בעמוד הדירה." />
      <div className={`${wrap} py-10 md:py-14 flex flex-col gap-12 md:gap-14`}>
        {months.map(m => (
          <section key={m} aria-labelledby={`m-${m}`} className="flex flex-col gap-5">
            <h2 id={`m-${m}`} className={h2}>{MONTHS[Number(m.slice(5)) - 1]} {m.slice(0, 4)}</h2>
            <OpenStays stays={stays.filter(s => s.checkin.startsWith(m))} others={3} />
          </section>
        ))}
        {!stays.length && (
          <p className={p}>כרגע אין כאן תאריכים קצרים להציג. אפשר לבדוק תאריכים אחרים ב<Link href="/apartments" className={link}>דירות בואל טורנס</Link>, או שבוע שלם ב<Link href="/weekly" className={link}>שבת עד שבת</Link>.</p>
        )}
        <section aria-labelledby="short-faq" className="flex flex-col gap-5 max-w-[820px]">
          <h2 id="short-faq" className={h2}>שאלות על חופשה קצרה</h2>
          {faq.map(f => <div key={f.q}><h3 className="font-bold text-[17px] md:text-[18px] text-ink">{f.q}</h3><p className={p}>{f.a}</p></div>)}
          <p className={p}>איך מתכננים, ואיזה סקי פס קונים: <Link href={GUIDE} className={link}>מדריך לחופשת סקי קצרה</Link>. יש לכם שבוע? <Link href="/packages" className={link}>חבילות סקי לשבוע</Link>.</p>
        </section>
      </div>
    </div>
  );
}
