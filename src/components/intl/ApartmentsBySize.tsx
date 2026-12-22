import Link from "next/link";
import { card } from "@/components/ui";
import type { Lang } from "@/lib/intl/config";
import { fmtDay, fmtEur } from "@/lib/intl/format";
import type { SizeRow } from "@/lib/intl/apartment-sizes";

/*
 * Apartments by how many people they sleep: how many there are, how big, and
 * the cheapest week still free. Live numbers of the list above it.
 */
const T: Record<Lang, { h: string; p: string; head: string[]; people: (a: number, b: number | null) => string; week: (d: string) => string; none: string }> = {
  en: {
    h: "Val Thorens apartments for 2, 4, 6, 8 or more people",
    p: "How many apartments there are for each group size, how big they are, and the cheapest week still free. The price is for the whole apartment for 7 nights. Pick a size to see those apartments.",
    head: ["Sleeps", "Apartments", "Size", "Cheapest week"],
    people: (a, b) => b === null ? `${a} or more` : a === b ? `${a}` : `${a} to ${b}`,
    week: d => `week from ${d}`, none: "fully booked",
  },
  fr: {
    h: "Appartements à Val Thorens pour 2, 4, 6, 8 personnes ou plus",
    p: "Combien d’appartements pour chaque taille de groupe, leur surface et la semaine la moins chère encore libre. Le prix est celui de l’appartement entier pour 7\u00a0nuits. Choisissez une taille pour voir ces appartements.",
    head: ["Personnes", "Appartements", "Surface", "Semaine la moins chère"],
    people: (a, b) => b === null ? `${a} ou plus` : a === b ? `${a}` : `${a} à ${b}`,
    week: d => `semaine du ${d}`, none: "complet",
  },
};

export default function ApartmentsBySize({ lang, rows }: { lang: Lang; rows: SizeRow[] }) {
  if (rows.length < 2) return null;
  const t = T[lang];
  const th = "text-start align-bottom font-bold text-ink px-2.5 md:px-4 py-2.5 bg-soft";
  const td = "text-start px-2.5 md:px-4 py-2.5 border-t border-line align-top";
  return (
    <>
      <h2 id="apts-size" className="mt-4 font-display font-bold text-[24px] md:text-[30px] leading-tight tracking-tight text-ink">{t.h}</h2>
      <p className="text-[16px] md:text-[17px] leading-[1.7] text-body">{t.p}</p>
      <div className={`${card} overflow-hidden`}>
        <table className="w-full text-[14px] md:text-[16px] leading-snug tabular-nums">
          <thead><tr>{t.head.map(h => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.min}>
                <th scope="row" className={`${td} font-bold`}>
                  <Link href={`/${lang}/apartments?guests=${r.min}`} className="text-accent hover:text-accent-hover">{t.people(r.min, r.max)}</Link>
                </th>
                <td className={`${td} text-body`}>{r.count}</td>
                <td className={`${td} text-body`}>{r.sqm ? (r.sqm[0] === r.sqm[1] ? `${r.sqm[0]} m²` : `${r.sqm[0]}–${r.sqm[1]} m²`) : ""}</td>
                <td className={`${td} text-ink`}>
                  {r.best ? <><b>{fmtEur(r.best.price, lang)}</b><span className="block text-[13px] text-muted">{t.week(fmtDay(r.best.week, lang))}</span></> : t.none}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
