import Link from "next/link";
import { card } from "@/components/ui";
import { aptPath } from "@/lib/apartment-url";
import { aptShortName } from "@/lib/apartment-display";
import { aptText } from "@/lib/intl/apartment-text";
import { addDays, fmtDayRange, fmtEur } from "@/lib/intl/format";
import type { PublicApartment } from "@/lib/intl/data";
import type { OwnWeek } from "@/lib/own-weeks-server";

/*
 * Our own apartments, Saturday to Saturday: the cheapest one free each week,
 * for the whole apartment with the cleaning. Every price opens the apartment
 * with those dates. Nothing when the live calendar can't be read.
 */
type L = "he" | "en" | "fr";
const T = {
  he: {
    head: ["שבוע", "הדירה הזולה שלנו", "לדירה, 7 לילות"], sleeps: (n: number) => `עד ${n} אנשים`,
    more: (n: number) => n === 1 ? "ועוד דירה אחת שלנו פנויה" : `ועוד ${n} דירות שלנו פנויות`,
    caption: "הדירה הכי זולה שלנו שפנויה בכל שבוע, לדירה כולה, כולל ניקיון",
  },
  en: {
    head: ["Week", "Our cheapest free apartment", "Whole apartment, 7 nights"], sleeps: (n: number) => `sleeps ${n}`,
    more: (n: number) => `${n} more of ours free`,
    caption: "Our cheapest free apartment each week, for the whole apartment, cleaning included",
  },
  fr: {
    head: ["Semaine", "Notre appartement libre le moins cher", "L’appartement, 7 nuits"], sleeps: (n: number) => `${n} personnes max.`,
    more: (n: number) => n === 1 ? "1 autre de nos appartements libre" : `${n} autres de nos appartements libres`,
    caption: "Notre appartement libre le moins cher chaque semaine, pour l’appartement entier, ménage compris",
  },
} as const;

const dm = (iso: string) => { const [, m, d] = iso.split("-"); return `${Number(d)}.${Number(m)}`; };

export default function OwnWeeksTable({ lang, weeks }: { lang: L; weeks: OwnWeek[] }) {
  if (!weeks.length) return null;
  const t = T[lang];
  const th = "text-start align-bottom font-bold text-ink px-2.5 md:px-4 py-2.5 bg-soft";
  const td = "text-start px-2.5 md:px-4 py-2.5 border-t border-line align-top";
  return (
    <div className={`${card} overflow-hidden`}>
      <table className="w-full text-[14px] md:text-[16px] leading-snug tabular-nums">
        <caption className="sr-only">{t.caption}</caption>
        <thead><tr>{t.head.map(h => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead>
        <tbody>
          {weeks.map(w => {
            const end = addDays(w.week, 7);
            const href = `${aptPath(w.apt, lang === "he" ? undefined : lang)}?checkin=${w.week}&checkout=${end}`;
            return (
              <tr key={w.week}>
                <th scope="row" className={`${td} font-bold text-ink`}>
                  {lang === "he" ? <bdi dir="ltr" className="whitespace-nowrap">{dm(w.week)}–{dm(end)}</bdi> : fmtDayRange(w.week, end, lang)}
                </th>
                <td className={`${td} text-body`}>
                  <Link href={href} className="font-bold text-accent hover:text-accent-hover">
                    {lang === "he" ? aptShortName(w.apt) : aptText(w.apt as unknown as PublicApartment, lang).name}
                  </Link>
                  <span className="block text-[13px] text-muted">
                    {[w.apt.max_guests ? t.sleeps(w.apt.max_guests) : "", w.free > 1 ? t.more(w.free - 1) : ""].filter(Boolean).join(" · ")}
                  </span>
                </td>
                <td className={`${td} font-bold text-ink`}>
                  {lang === "he" ? `€${w.price.toLocaleString("en-US")}` : fmtEur(w.price, lang)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
