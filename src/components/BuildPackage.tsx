"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PACKAGE_GROUPS, type PackageGroup, type PackageWeek } from "@/lib/package-prices";
import { HOLIDAY_WEEKS } from "@/lib/holiday-weeks";

/*
 * "Build a package": the next open weeks with the real price per person
 * (apartment for the week + ski pass + airport transfer, for 2, 4 and 6),
 * every price a link into the booking flow of that week. The same numbers as
 * /packages. The page carries the prices of its build (what search engines
 * and AI answers read); the browser then refreshes them from /api/package-prices,
 * because a guide page is built once per deploy.
 */

export type PackageData = { asOf: string; weeks: PackageWeek[] };

const parts = (iso: string) => iso.split("-").map(Number) as [number, number, number];
const dm = (iso: string) => { const [, m, d] = parts(iso); return `${d}.${m}`; };
const dmy = (iso: string) => { const [y, m, d] = parts(iso); return `${d}.${m}.${y}`; };
const plusWeek = (iso: string) => {
  const [y, m, d] = parts(iso);
  const t = new Date(Date.UTC(y, m - 1, d + 7));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
};
const eur = (n: number) => `€${n.toLocaleString("en-US")}`;
const GROUP_LABEL: Record<PackageGroup, string> = { 2: "לזוג", 4: "ל-4", 6: "ל-6" };
const weeklyHref = (week: string, n: number) => `/weekly?week=${week}&deal=full&guests=${n}`;

const th = "text-start align-bottom font-bold text-ink px-2.5 md:px-4 py-2.5 bg-soft text-[13px] md:text-[14px]";
const td = "text-start align-middle px-2.5 md:px-4 py-3 border-t border-line";

type Props = {
  initial: PackageData | null;
  title?: string;
  /** how many weeks to show */
  max?: number;
  /** a line that links back to the homepage (off on the homepage itself) */
  homeLink?: boolean;
  className?: string;
};

export default function BuildPackage({ initial, title = "בונים חבילה: כמה זה יוצא לאדם", max = 4, homeLink = true, className = "" }: Props) {
  const [data, setData] = useState(initial);
  useEffect(() => {
    let alive = true;
    fetch("/api/package-prices")
      .then(r => (r.ok ? r.json() : null))
      .then((d: (PackageData & { ok?: boolean }) | null) => {
        if (alive && d?.ok && Array.isArray(d.weeks) && typeof d.asOf === "string") setData({ asOf: d.asOf, weeks: d.weeks });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const weeks = (data?.weeks ?? []).filter(w => w.week >= (data?.asOf ?? "")).slice(0, max);
  if (!data || weeks.length === 0) return null;
  const passDays = weeks[0].passDays;

  return (
    // translate="no": the prices refresh after the page loads, and a browser's page
    // translation would keep showing its copy of the old ones (see DateRangeCalendar)
    <section translate="no" aria-label={title} className={`rounded-card border border-line bg-white overflow-hidden ${className}`} dir="rtl">
      <div className="px-4 md:px-6 pt-5 md:pt-6 pb-4 flex flex-col gap-1.5">
        <h2 className="font-display font-bold text-[22px] md:text-[26px] leading-tight tracking-tight text-ink">{title}</h2>
        <p className="text-[15px] md:text-[16px] leading-relaxed text-body">
          דירה לשבוע בואל טורנס, סקי פס ל-{passDays} ימים והסעה מהשדה הלוך וחזור. מחיר לאדם, מהדירות שעוד פנויות, נכון ל-{dmy(data.asOf)}.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[15px] md:text-[17px] leading-snug tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={th}>שבוע</th>
              {PACKAGE_GROUPS.map(n => <th key={n} scope="col" className={th}>{GROUP_LABEL[n]}</th>)}
            </tr>
          </thead>
          <tbody>
            {weeks.map(w => (
              <tr key={w.week}>
                <th scope="row" className={`${td} font-bold text-ink whitespace-nowrap`}>
                  <bdi dir="ltr">{dm(w.week)}–{dm(plusWeek(w.week))}</bdi>
                  {HOLIDAY_WEEKS[w.week] && <span className="block text-[12px] md:text-[13px] font-bold text-accent mt-0.5">{HOLIDAY_WEEKS[w.week].label}</span>}
                </th>
                {PACKAGE_GROUPS.map(n => (
                  <td key={n} className={td}>
                    {w.perPerson[n] !== null
                      ? <Link href={weeklyHref(w.week, n)} className="inline-flex items-center min-h-[36px] font-bold text-accent hover:text-accent-hover underline underline-offset-4 decoration-accent/30">{eur(w.perPerson[n]!)}</Link>
                      : <span className="text-muted">אין</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="px-4 md:px-6 py-5 border-t border-line bg-soft flex flex-col gap-4">
        <p className="text-[14px] md:text-[15px] leading-relaxed text-body">
          לוחצים על מחיר ורואים את הדירות של אותו שבוע. טיסה ישירה מתל אביב וציוד מוסיפים בעמוד הדירה, וכל אחד משלם את החלק שלו.
          {homeLink && <> עוד על <Link href="/" className="font-bold text-accent hover:text-accent-hover">חופשת סקי בואל טורנס</Link> איתנו.</>}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/packages" className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-[14px] bg-accent hover:bg-accent-hover text-white font-bold text-[16px] transition-colors">כל השבועות והמחירים</Link>
          <Link href="/apartments" className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-[14px] bg-white border border-line-strong hover:border-ink text-ink font-bold text-[16px] transition-colors">רק דירה, בתאריכים שלי</Link>
        </div>
      </div>
    </section>
  );
}
