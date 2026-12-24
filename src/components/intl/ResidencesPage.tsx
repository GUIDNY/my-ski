import type { Metadata } from "next";
import Link from "next/link";
import { card, h1, h2, wrap } from "@/components/ui";
import type { Lang } from "@/lib/intl/config";
import { GUIDE_PAIRS } from "@/lib/intl/config";
import { DICT } from "@/lib/intl/dict";
import { addDays, fmtEur, fmtLong, fmtRange } from "@/lib/intl/format";
import { pageMetadata } from "@/lib/intl/metadata";
import { loadResidences, type ResidenceLive } from "@/lib/intl/residence-data";
import { nb, residenceLabel, residencePath } from "@/lib/intl/residence-pages";
import { SITE, VT_ID, WEBSITE_ID, breadcrumbLd, ldJson } from "@/lib/site";
import Crumbs from "./Crumbs";

/* /en/residences, /fr/residences: the buildings with a page of their own, those with our apartments first. */
const T = {
  en: {
    hub: "Residences", h1: "Val Thorens residences with apartments to rent",
    title: "Val Thorens residences: apartments and prices | SkiShare",
    desc: (n: number) => `${n} residences in Val Thorens compared: where each one is, how many apartments you can book there and the lowest weekly price, building by building.`,
    intro: (n: number, own: number, day: string) => `${n} residences in Val Thorens, building by building: which part of the village each one is in, how many of its apartments can be booked on SkiShare and the lowest price for a free week. We have apartments of our own in ${own} of them. Prices of ${day}, whole apartment, 7 nights.`,
    ownH: "Residences with SkiShare's own apartments", ownP: "Our own apartments are ski-in/ski-out and priced by the night, so you choose the day you arrive.",
    otherH: "Residences with weekly apartments", otherP: "Rented by the full week, Saturday to Saturday.",
    own: (n: number) => n === 1 ? "1 of our own" : `${n} of our own`, weekly: (n: number) => n === 1 ? "1 weekly apartment" : `${n} weekly apartments`, from: "from", week: "a week",
    more: "Not sure which part of the village suits you?", guide: "Compare the six areas of Val Thorens", all: "All apartments in Val Thorens", none: "Priced by the night for your dates",
  },
  fr: {
    hub: "Résidences", h1: "Les résidences de Val Thorens où louer un appartement",
    title: nb("Résidences à Val Thorens : appartements et prix | SkiShare"),
    desc: (n: number) => nb(`${n} résidences de Val Thorens comparées : où se trouve chacune, combien d'appartements y sont à louer et le prix le plus bas à la semaine.`),
    intro: (n: number, own: number, day: string) => nb(`${n} résidences de Val Thorens, immeuble par immeuble : la partie du village où elles se trouvent, le nombre d'appartements réservables sur SkiShare et le prix le plus bas pour une semaine libre. Nous avons nos propres appartements dans ${own} d'entre elles. Prix au ${day}, pour l'appartement entier et 7 nuits.`),
    ownH: "Les résidences avec les appartements de SkiShare", ownP: "Nos propres appartements sont skis aux pieds et se louent à la nuit\u00a0: vous choisissez votre jour d'arrivée.",
    otherH: "Les résidences avec des appartements à la semaine", otherP: "Location à la semaine complète, du samedi au samedi.",
    own: (n: number) => n === 1 ? "1 appartement à nous" : `${n} appartements à nous`, weekly: (n: number) => n === 1 ? "1 appartement à la semaine" : `${n} appartements à la semaine`, from: "dès", week: "la semaine",
    more: "Vous hésitez sur le quartier\u00a0?", guide: "Comparer les six quartiers de Val Thorens", all: "Tous les appartements à Val Thorens", none: "Au prix par nuit, selon vos dates",
  },
} as const;

export async function residencesMetadata(lang: Lang): Promise<Metadata> {
  const n = (await loadResidences()).length;
  return pageMetadata(lang, "/residences", { title: T[lang].title, description: T[lang].desc(n) });
}

export default async function ResidencesPage({ lang }: { lang: Lang }) {
  const t = T[lang], d = DICT[lang];
  const all = await loadResidences();
  const own = all.filter(r => r.own > 0), rest = all.filter(r => !r.own);
  const day = fmtLong(all[0].today, lang);
  const where = GUIDE_PAIRS.find(g => g.key === "where-to-stay")!;
  const url = `${SITE}/${lang}/residences`;
  const ld = [
    {
      "@context": "https://schema.org", "@type": "CollectionPage", "@id": `${url}#page`, url, name: t.h1, inLanguage: lang,
      isPartOf: { "@id": WEBSITE_ID }, about: { "@id": VT_ID },
      mainEntity: { "@type": "ItemList", numberOfItems: all.length, itemListElement: [...own, ...rest].map((r, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}${residencePath(lang, r.info)}`, name: residenceLabel(r.info) })) },
    },
    breadcrumbLd([[d.nav.home, `/${lang}`], [t.hub, `/${lang}/residences`]]),
  ];
  const cell = (r: ResidenceLive) => {
    // where we have our own, their price is the one shown
    const low = r.own ? r.lowOwn : r.lowWeekly;
    const place = r.info[lang].where;
    return (
      <li key={r.info.slug} className="flex">
        <Link href={residencePath(lang, r.info)} className={`${card} group w-full p-5 flex flex-col gap-2 hover:border-line-strong transition-colors`}>
          <span className="font-display font-bold text-[20px] leading-snug text-ink group-hover:text-accent">{residenceLabel(r.info)}</span>
          <span className="text-[15px] leading-relaxed text-body">{place.charAt(0).toUpperCase() + place.slice(1)}.</span>
          <span className="text-[14px] text-muted">{[r.own ? t.own(r.own) : "", r.weekly ? t.weekly(r.weekly) : ""].filter(Boolean).join(" · ")}</span>
          <span className="mt-auto pt-2 text-[15px] text-body">{low ? <>{t.from} <b className="text-ink">{fmtEur(low.price, lang)}</b> {t.week} ({fmtRange(low.week, addDays(low.week, 7), lang)})</> : t.none}</span>
        </Link>
      </li>
    );
  };
  const grid = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5";
  const p = "text-[16px] md:text-[17px] leading-[1.7] text-body mt-2 mb-5";
  const link = "inline-flex items-center min-h-[44px] font-bold text-[16px] text-accent hover:text-accent-hover";
  return (
    <div className="bg-white text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <header className="bg-soft border-b border-line">
        <div className={`${wrap} pt-6 md:pt-8 pb-8 md:pb-10`}>
          <Crumbs lang={lang} items={[{ label: d.nav.home, href: `/${lang}` }, { label: t.hub }]} />
          <h1 className={`${h1} mt-4 md:mt-5 max-w-[900px]`} style={{ textWrap: "balance" }}>{t.h1}</h1>
          <p className="mt-4 max-w-[820px] text-[17px] md:text-[19px] leading-[1.65] text-body">{t.intro(all.length, own.length, day)}</p>
        </div>
      </header>
      <div className={`${wrap} py-10 md:py-14 flex flex-col gap-10 md:gap-12`}>
        {own.length > 0 && <section aria-labelledby="own"><h2 id="own" className={h2}>{t.ownH}</h2><p className={p}>{t.ownP}</p><ul className={grid}>{own.map(cell)}</ul></section>}
        {rest.length > 0 && <section aria-labelledby="weekly"><h2 id="weekly" className={h2}>{t.otherH}</h2><p className={p}>{t.otherP}</p><ul className={grid}>{rest.map(cell)}</ul></section>}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <span className="text-[16px] text-body">{t.more}</span>
          <Link href={`/${lang}/guide/${where[lang]}`} className={link}>{t.guide} →</Link>
          <Link href={`/${lang}/apartments`} className={link}>{t.all} →</Link>
        </div>
      </div>
    </div>
  );
}
