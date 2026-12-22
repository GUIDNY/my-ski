import Link from "next/link";
import { card } from "@/components/ui";
import type { Lang } from "@/lib/intl/config";
import { addDays, fmtDay, fmtEur, fmtRange } from "@/lib/intl/format";
import type { RoomSize, StudioWeek, TypeRow } from "@/lib/intl/apartment-sizes";

/*
 * Studios and apartments by number of rooms, and the cheapest free studio of
 * every week. People search for "studio Val Thorens" (and in France "2 pièces"),
 * and the list above names only the number of guests.
 */
type Text = {
  h: string; p: string; head: string[]; bed: (b: RoomSize) => string; to: (a: number, b: number) => string; week: (d: string) => string;
  sh: string; sp: (n: number, low: string, week: string) => string; shead: string[];
};
const T: Record<Lang, Text> = {
  en: {
    h: "Studios and apartments in Val Thorens by number of bedrooms",
    p: "The cheapest week still free for each type, for the whole apartment and 7 nights. Only apartments whose number of bedrooms we know are counted.",
    head: ["Type", "How many", "Sleeps", "Size", "Cheapest week"],
    bed: b => b === "studio" ? "Studio" : b === 4 ? "4 bedrooms or more" : b === 1 ? "1 bedroom" : `${b} bedrooms`,
    to: (a, b) => a === b ? `${a}` : `${a} to ${b}`,
    week: d => `week from ${d}`,
    sh: "Studio in Val Thorens: price for each week",
    sp: (n, low, week) => `A studio is one main room with the beds and a kitchenette, so it is usually the cheapest way for a couple or a small family to stay in Val Thorens. ${n} studios can still be booked for 2026/27, from ${low} (${week}, 7 nights). The cheapest free studio of each week, Saturday to Saturday:`,
    shead: ["Week", "Cheapest studio", "Studios free"],
  },
  fr: {
    h: "Studios, 2 pièces, 3 pièces et plus à Val Thorens",
    p: "La semaine la moins chère encore libre pour chaque type, pour l’appartement entier et 7\u00a0nuits. Seuls les appartements dont nous connaissons le nombre de chambres sont comptés.",
    head: ["Type", "Combien", "Personnes", "Surface", "Semaine la moins chère"],
    bed: b => b === "studio" ? "Studio" : b === 4 ? "5 pièces ou plus (4 chambres et plus)" : b === 1 ? "2 pièces (1 chambre)" : `${b + 1} pièces (${b} chambres)`,
    to: (a, b) => a === b ? `${a}` : `${a} à ${b}`,
    week: d => `semaine du ${d}`,
    sh: "Location de studio à Val Thorens\u00a0: le prix de chaque semaine",
    sp: (n, low, week) => `Un studio, c’est une pièce principale avec les couchages et une kitchenette\u00a0: c’est souvent la solution la moins chère à Val Thorens pour un couple ou une petite famille. ${n} studios sont encore réservables pour 2026/2027, dès ${low} (${week}, 7\u00a0nuits). Le studio libre le moins cher de chaque semaine, du samedi au samedi\u00a0:`,
    shead: ["Semaine", "Studio le moins cher", "Studios libres"],
  },
};

export default function ApartmentsByType({ lang, types, studios, paths }: { lang: Lang; types: TypeRow[]; studios: StudioWeek[]; paths: Map<string, string> }) {
  const t = T[lang];
  const th = "text-start align-bottom font-bold text-ink px-2 md:px-4 py-2.5 bg-soft";
  const td = "text-start px-2 md:px-4 py-2.5 border-t border-line align-top";
  const h2 = "mt-4 font-display font-bold text-[24px] md:text-[30px] leading-tight tracking-tight text-ink";
  const table = "w-full text-[14px] md:text-[16px] leading-snug tabular-nums";
  const link = "text-accent hover:text-accent-hover";
  const href = (id: string, week: string) => `/${lang}/apartments/${paths.get(id)}?checkin=${week}&checkout=${addDays(week, 7)}`;
  const studio = types.find(r => r.bed === "studio");
  return (
    <>
      {types.length > 1 && (
        <>
          <h2 id="apts-type" className={h2}>{t.h}</h2>
          <p className="text-[16px] md:text-[17px] leading-[1.7] text-body">{t.p}</p>
          <div className={`${card} overflow-hidden`}>
            <table className={table}>
              <thead><tr>{t.head.map((h, i) => <th key={h} scope="col" className={i === 3 ? `${th} hidden sm:table-cell` : th}>{h}</th>)}</tr></thead>
              <tbody>
                {types.map(r => (
                  <tr key={r.bed}>
                    <th scope="row" className={`${td} font-bold text-ink`}>{t.bed(r.bed)}</th>
                    <td className={`${td} text-body`}>{r.count}</td>
                    <td className={`${td} text-body`}>{r.sleeps ? t.to(...r.sleeps) : ""}</td>
                    <td className={`${td} text-body hidden sm:table-cell`}>{r.sqm ? (r.sqm[0] === r.sqm[1] ? `${r.sqm[0]} m²` : `${r.sqm[0]}–${r.sqm[1]} m²`) : ""}</td>
                    <td className={`${td} text-ink`}>
                      {r.best && <><Link href={href(r.best.id, r.best.week)} className={`${link} font-bold`}>{fmtEur(r.best.price, lang)}</Link><span className="block text-[13px] text-muted">{t.week(fmtDay(r.best.week, lang))}</span></>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {studio?.best && studios.length > 1 && (
        <>
          <h2 id="studios" className={h2}>{t.sh}</h2>
          <p className="text-[16px] md:text-[17px] leading-[1.7] text-body">{t.sp(studio.count, fmtEur(studio.best.price, lang), fmtRange(studio.best.week, addDays(studio.best.week, 7), lang))}</p>
          <div className={`${card} overflow-hidden`}>
            <table className={table}>
              <thead><tr>{t.shead.map(h => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead>
              <tbody>
                {studios.map(w => (
                  <tr key={w.week}>
                    <th scope="row" className={`${td} font-bold text-ink`}>{fmtRange(w.week, addDays(w.week, 7), lang)}</th>
                    <td className={td}><Link href={href(w.id, w.week)} className={`${link} font-bold`}>{fmtEur(w.price, lang)}</Link></td>
                    <td className={`${td} text-body`}>{w.free}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
