import Link from "next/link";
import { card } from "@/components/ui";
import type { Lang } from "@/lib/intl/config";
import { addDays, fmtDay, fmtEur, fmtLong } from "@/lib/intl/format";
import type { GroupRow } from "@/lib/intl/apartment-sizes";

/*
 * "How many are you?": for 2, 4, 6, 8, 10 and 12 people, the cheapest free
 * week that holds the whole group, in January to March and in April, with
 * the price per person. The same live table as #people on the Hebrew page:
 * people search and ask AI assistants for a price per person, not per apartment.
 */
const T: Record<Lang, { h: string; p: string; cap: string; head: string[]; pp: (price: string, day: string) => string; none: string; note: (day: string) => string; groups: string }> = {
  en: {
    h: "How many are you? Val Thorens apartment price per person",
    p: "The cheapest apartment still free that holds your whole group, for a week from Saturday to Saturday, among all the apartments on this site. The price on top is for the whole apartment; under it, what each person pays. Only weeks with the ski lifts open to the end are counted.",
    cap: "Weekly apartment price by group size, January to March and April",
    head: ["People", "Apartments", "January to March, from", "April, from"],
    pp: (price, day) => `${price} per person · from ${day}`,
    none: "none free",
    note: day => `Prices on ${day}. Click a price to open the apartment with those dates.`,
    groups: "Planning for a group?",
  },
  fr: {
    h: "Vous êtes combien\u00a0? Prix d’un appartement à Val Thorens par personne",
    p: "L’appartement libre le moins cher qui accueille tout votre groupe, pour une semaine du samedi au samedi, parmi tous les appartements du site. En haut, le prix de l’appartement entier\u00a0; en dessous, la part de chacun. Seules les semaines où les remontées sont ouvertes jusqu’au bout sont comptées.",
    cap: "Prix d’un appartement à la semaine selon la taille du groupe, de janvier à mars et en avril",
    head: ["Personnes", "Appartements", "Janvier à mars, dès", "Avril, dès"],
    pp: (price, day) => `${price} par personne · dès le ${day}`,
    none: "aucun libre",
    note: day => `Prix au ${day}. Cliquez sur un prix pour ouvrir l’appartement à ces dates.`,
    groups: "Vous partez en groupe\u00a0?",
  },
};

export default function ApartmentsByGroup({ lang, rows, paths, today, groupsGuide }: {
  lang: Lang; rows: GroupRow[]; paths: Map<string, string>; today: string; groupsGuide: { slug: string; title: string } | null;
}) {
  if (rows.length < 2) return null;
  const t = T[lang];
  const th = "text-start align-bottom font-bold text-ink px-2 md:px-4 py-2.5 bg-soft";
  const td = "text-start px-2 md:px-4 py-2.5 border-t border-line align-top";
  const link = "font-bold text-accent hover:text-accent-hover";
  return (
    <>
      <h2 id="people" className="mt-4 scroll-mt-24 font-display font-bold text-[24px] md:text-[30px] leading-tight tracking-tight text-ink">{t.h}</h2>
      <p className="text-[16px] md:text-[17px] leading-[1.7] text-body">{t.p}</p>
      <div className={`${card} overflow-hidden`}>
        <table className="w-full text-[14px] md:text-[16px] leading-snug tabular-nums">
          <caption className="sr-only">{t.cap}</caption>
          <thead><tr>{t.head.map(h => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map(g => (
              <tr key={g.people}>
                <th scope="row" className={`${td} font-bold text-ink`}>{g.people}</th>
                <td className={`${td} text-body`}>{g.count}</td>
                {[g.winter, g.spring].map((o, i) => (
                  <td key={i} className={td}>
                    {o && paths.get(o.id) ? (
                      <>
                        <Link href={`/${lang}/apartments/${paths.get(o.id)}?checkin=${o.week}&checkout=${addDays(o.week, 7)}&guests=${g.people}`} className={link}>{fmtEur(o.price, lang)}</Link>
                        <span className="block text-[13px] text-muted">{t.pp(fmtEur(Math.round(o.price / g.people), lang), fmtDay(o.week, lang))}</span>
                      </>
                    ) : <span className="text-muted">{t.none}</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[14px] text-muted">
        {t.note(fmtLong(today, lang))}
        {groupsGuide && <> {t.groups} <Link href={`/${lang}/guide/${groupsGuide.slug}`} className={link}>{groupsGuide.title}</Link>.</>}
      </p>
    </>
  );
}
