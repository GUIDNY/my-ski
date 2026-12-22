import type { Lang } from "@/lib/intl/config";
import type { PackageWeek } from "@/lib/package-prices";
import { monthName } from "@/lib/intl/format";
import Table from "@/app/guide/guide-table";

/*
 * The price per person of a package (apartment, ski pass, airport transfer)
 * for every open Saturday: the table of /packages, for an English or French
 * guide. Nothing when the database didn't answer.
 */
const TEXT = {
  en: {
    head: ["Arrival Saturday", "2 people", "4 people", "6 people"], none: "none left", vt: "Val Thorens-Orelle pass",
    caption: (d: string) => `Price per person for a week: apartment, ski pass and return airport transfer, without the flight (${d})`,
    eur: (n: number) => `€${n.toLocaleString("en-US")}`,
  },
  fr: {
    head: ["Samedi d'arrivée", "2 personnes", "4 personnes", "6 personnes"], none: "complet", vt: "forfait Val Thorens-Orelle",
    caption: (d: string) => `Prix par personne pour une semaine\u00a0: appartement, forfait et transfert aéroport aller-retour, sans le vol (${d})`,
    eur: (n: number) => `${n.toLocaleString("fr-FR").replace(/\s/g, "\u00a0")}\u00a0€`,
  },
} as const;

export default function PackageTable({ lang, data }: { lang: Lang; data: { asOf: string; weeks: PackageWeek[] } | null }) {
  if (!data?.weeks.length) return null;
  const t = TEXT[lang];
  const day = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return `${lang === "fr" && d === 1 ? "1er" : d} ${monthName(m - 1, lang)} ${y}`;
  };
  return (
    <Table table={{
      caption: t.caption(day(data.asOf)),
      head: [...t.head],
      rows: data.weeks.map(w => [
        w.area === "trois_vallees" ? day(w.week) : `${day(w.week)} (${t.vt})`,
        ...([2, 4, 6] as const).map(n => { const v = w.perPerson[n]; return v === null ? t.none : t.eur(v); }),
      ]),
    }} />
  );
}
