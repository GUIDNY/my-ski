import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, btn, card, h1, h2, wrap } from "@/components/ui";
import { bySize } from "@/lib/intl/apartment-sizes";
import { GUIDE_PAIRS, type Lang } from "@/lib/intl/config";
import { DICT } from "@/lib/intl/dict";
import { addDays, fmtEur, fmtLong, fmtRange } from "@/lib/intl/format";
import { pageMetadata } from "@/lib/intl/metadata";
import { loadResidences, residenceCards, type ResidenceLive } from "@/lib/intl/residence-data";
import { OWN_DETAILS, RESIDENCES, nb, residenceBySlug, residenceLabel, residencePath, type District, type ResidenceInfo } from "@/lib/intl/residence-pages";
import { googleMapsPointUrl, googleMapsSearchUrl, osmEmbedUrl, spotOf } from "@/lib/residence-coords";
import { ORG_ID, SITE, VAL_THORENS, WEBSITE_ID, breadcrumbLd, faqLd, ldJson } from "@/lib/site";
import ApartmentCard from "./ApartmentCard";
import Crumbs from "./Crumbs";

/*
 * One building of Val Thorens (/en/residences/<slug>, /fr/residences/<slug>):
 * where it is, which apartments can be booked there (ours first), the price of
 * every free week, and the questions people ask about it. Texts and their
 * sources: lib/intl/residence-pages.ts. Regenerated every hour.
 */

export const residenceParams = () => RESIDENCES.map(r => ({ slug: r.slug }));

const HUB: Record<Lang, string> = { en: "Residences", fr: "Résidences" };
/** car parks by district: booking.valthorens.com/parking.html */
const PARKS: Record<District, string[]> = { "Grande Rue": ["P0", "P1"], Slalom: ["P0"], Soleil: ["P1", "P2", "P2D"] };
/** winter 2026/27, read on the operator's own price list (valthoparc.com, Tarifs) on 25.12.2026 */
const PARK_PRICE: Record<Lang, string> = {
  en: "Winter 2026/27 price for the covered car parks P0 and P1: €20 a night, or €100 for a stay of 5 to 7 nights, booked in advance on valthoparc.com.",
  fr: "Tarif de l'hiver 2026/27 pour les parkings couverts P0 et P1\u00a0: 20\u00a0€ la nuit, ou 100\u00a0€ pour un séjour de 5 à 7\u00a0nuits, à réserver à l'avance sur valthoparc.com.",
};
const parksOf = (r: ResidenceInfo) => {
  // in two districts (the agency files some of the building's flats under each): the car park they share
  const lists = r.districts.map(d => PARKS[d]);
  return lists[0].filter(p => lists.every(l => l.includes(p)));
};
const list = (xs: string[], word: string) => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${word} ${xs[xs.length - 1]}`;
const seg = (r: ResidenceInfo) => `/residences/${r.slug}`;

async function liveOf(slug: string): Promise<ResidenceLive> {
  const live = residenceBySlug(slug) && (await loadResidences()).find(x => x.info.slug === slug);
  if (!live) notFound();
  return live;
}

/** "the lowest week" of the whole building */
const lowOf = (l: ResidenceLive) => [l.lowOwn, l.lowWeekly].filter(x => x !== null).sort((a, b) => a.price - b.price)[0] ?? null;

export async function residenceMetadata(lang: Lang, slug: string): Promise<Metadata> {
  const live = await liveOf(slug);
  const name = residenceLabel(live.info);
  const low = lowOf(live);
  const n = live.apts.length;
  const price = low ? fmtEur(low.price, lang) : "";
  return pageMetadata(lang, seg(live.info), lang === "fr" ? {
    title: nb(`Résidence ${name}, Val Thorens : appartements et prix | SkiShare`),
    description: nb(`Location à la résidence ${name}, Val Thorens : ${n > 1 ? `${n} appartements` : "un appartement"}${price ? `, dès ${price} la semaine` : ""}. Prix de chaque semaine libre, emplacement et accès aux pistes.`),
  } : {
    title: `${name}, Val Thorens: apartments and prices | SkiShare`,
    description: `Rent in the ${name} residence, Val Thorens: ${n > 1 ? `${n} apartments` : "one apartment"}${price ? `, from ${price} a week` : ""}. Price of every free week, location and access to the pistes.`,
  });
}

function textsFor(lang: Lang, l: ResidenceLive) {
  const { info, own, weekly, lowOwn, lowWeekly, apts, today } = l;
  const name = residenceLabel(info), c = info[lang], fr = lang === "fr";
  const eur = (n: number) => fmtEur(Math.round(n), lang);
  const wk = (w: string) => fmtRange(w, addDays(w, 7), lang);
  const day = fmtLong(today, lang);
  const parks = parksOf(info);
  const districts = info.districts;

  const count = fr
    ? own && weekly ? `${own + weekly} appartements de la résidence se réservent sur SkiShare : ${own === 1 ? "un est à nous" : `${own} sont à nous`} et ${weekly === 1 ? "un se loue" : `${weekly} se louent`} à la semaine, du samedi au samedi.`
      : own ? (own === 1 ? "SkiShare y propose son propre appartement." : `SkiShare y propose ${own} de ses propres appartements.`)
        : weekly ? `${weekly === 1 ? "Un appartement de la résidence se réserve" : `${weekly} appartements de la résidence se réservent`} sur SkiShare, à la semaine, du samedi au samedi.` : "Aucun appartement de la résidence n'est libre en ce moment."
    : own && weekly ? `${own + weekly} apartments in the residence can be booked on SkiShare: ${own === 1 ? "one is our own" : `${own} are our own`} and ${weekly === 1 ? "one is" : `${weekly} are`} rented by the week, Saturday to Saturday.`
      : own ? (own === 1 ? "SkiShare has one apartment of its own there." : `SkiShare has ${own} apartments of its own there.`)
        : weekly ? `${weekly === 1 ? "One apartment in the residence" : `${weekly} apartments in the residence`} can be booked on SkiShare by the week, Saturday to Saturday.` : "No apartment in the residence is free at the moment.";
  const ownPrice = lowOwn && (fr ? `nos appartements coûtent dès ${eur(lowOwn.price)} la semaine (${wk(lowOwn.week)}), ménage compris` : `our own start at ${eur(lowOwn.price)} a week (${wk(lowOwn.week)}), cleaning included`);
  const weekPrice = lowWeekly && (fr ? `${lowOwn ? "ceux loués à la semaine" : "les appartements à la semaine"} coûtent dès ${eur(lowWeekly.price)} (${wk(lowWeekly.week)})` : `the weekly apartments start at ${eur(lowWeekly.price)} (${wk(lowWeekly.week)})`);
  const prices = [ownPrice, weekPrice].filter(Boolean).join(fr ? ", et " : ", and ");
  const price = !prices ? "" : fr ? `Au ${day}, ${prices}, pour l'appartement entier.` : `On ${day}, ${prices}, for the whole apartment.`;

  const guests = apts.map(a => a.guests).filter(n => n > 0);
  const sizes = apts.map(a => a.sqm).filter(n => n > 0);
  const [g0, g1, s0, s1] = [Math.min(...guests), Math.max(...guests), Math.min(...sizes), Math.max(...sizes)];
  const studios = apts.filter(a => a.studio).length;
  const answer = fr ? `La résidence ${name} est ${c.where}. ${count} ${price}` : `${name} is ${c.where}. ${count} ${price}`;

  const faq: { q: string; a: string }[] = fr ? [
    { q: `Où se trouve la résidence ${name} à Val Thorens ?`, a: `La résidence ${name} est ${c.where}. ${info.districts.length > 1 ? `Sur le site de réservation de la station, ses appartements sont classés dans les quartiers ${list(districts, "et")}.` : `Sur le site de réservation de la station, elle est classée dans le quartier ${districts[0]}.`}` },
    { q: `La résidence ${name} est-elle skis aux pieds ?`, a: c.ski },
    ...(price ? [{ q: `Combien coûte une semaine à la résidence ${name} ?`, a: `${price} Le prix change chaque semaine : le tableau de cette page donne le moins cher encore libre pour chaque samedi.` }] : []),
    ...(guests.length ? [{ q: `Combien de personnes logent dans les appartements de la résidence ${name} ?`, a: `Les appartements réservables ici accueillent ${g0 === g1 ? `jusqu'à ${g0}` : `de ${g0} à ${g1}`} personnes${sizes.length ? ` et font ${s0 === s1 ? s0 : `de ${s0} à ${s1}`} m²` : ""}.${studios ? ` ${studios === apts.length && studios > 1 ? "Tous sont des studios" : studios === 1 ? "L'un d'eux est un studio" : `Parmi eux, ${studios} studios`}.` : ""}` }] : []),
    { q: /^Pratique/.test(c.mood) ? `À qui convient la résidence ${name} ?` : `La résidence ${name} est-elle calme ou animée ?`, a: c.mood },
    { q: "Peut-on arriver un autre jour que le samedi ?", a: own ? `Oui, dans nos propres appartements : ils se louent à la nuit, avec arrivée n'importe quel jour libre.${weekly ? " Les autres appartements de la résidence se louent du samedi au samedi." : ""}` : "Pas dans cette résidence : ses appartements se louent à la semaine, du samedi au samedi. Pour d'autres jours, regardez nos propres appartements." },
    ...(own ? [{ q: "Y a-t-il le Wi-Fi ?", a: `Non, il n'y a pas de Wi-Fi dans nos propres appartements : prévoyez un forfait mobile avec des données.${weekly ? " Pour les appartements à la semaine, regardez les équipements sur la page de l'appartement." : ""}` }] : []),
  ] : [
    { q: `Where is ${name} in Val Thorens?`, a: `${name} is ${c.where}. ${info.districts.length > 1 ? `The resort's booking site lists its apartments under the ${list(districts, "and")} districts.` : `The resort's booking site lists it under the ${districts[0]} district.`}` },
    { q: `Is ${name} ski-in/ski-out?`, a: c.ski },
    ...(price ? [{ q: `How much is a week in ${name}?`, a: `${price} The price changes every week: the table on this page has the cheapest one still free for each Saturday.` }] : []),
    ...(guests.length ? [{ q: `How many people do the apartments in ${name} sleep?`, a: `The apartments you can book here sleep ${g0 === g1 ? `up to ${g0}` : `from ${g0} to ${g1}`} people${sizes.length ? ` and measure ${s0 === s1 ? s0 : `${s0} to ${s1}`} m²` : ""}.${studios ? ` ${studios === apts.length && studios > 1 ? "All of them are studios" : studios === 1 ? "One of them is a studio" : `${studios} of them are studios`}.` : ""}` }] : []),
    { q: /^Practical/.test(c.mood) ? `Who does ${name} suit?` : `Is ${name} quiet or lively?`, a: c.mood },
    { q: "Can I arrive on a day other than Saturday?", a: own ? `Yes, in our own apartments: they are priced by the night and you can arrive on any free day.${weekly ? " The other apartments in the residence are rented Saturday to Saturday." : ""}` : "Not in this residence: its apartments are rented by the week, Saturday to Saturday. For other days, look at our own apartments." },
    ...(own ? [{ q: "Is there Wi-Fi?", a: `No, there is no Wi-Fi in our own apartments, so bring a mobile plan with data.${weekly ? " For the weekly apartments, check the amenities on the apartment's page." : ""}` }] : []),
  ];

  const parkText = fr
    ? `En voiture : on peut monter à Val Thorens en voiture, puis elle reste au parking. La centrale de réservation de la station conseille ${parks.length > 1 ? "les parkings" : "le parking"} ${list(parks, "ou")} pour ${districts.length > 1 ? "ces quartiers" : `le quartier ${districts[0]}`}. ${PARK_PRICE.fr}`
    : `By car: you can drive up to Val Thorens, then the car stays in a car park. The resort's booking agency recommends ${list(parks, "or")} for ${districts.length > 1 ? "these districts" : `the ${districts[0]} district`}. ${PARK_PRICE.en}`;

  const t = fr ? {
    h1: `Résidence ${name} à Val Thorens : appartements à louer`,
    aptsH: `Les appartements à louer à la résidence ${name}`,
    aptsP: own ? `Nos propres appartements d'abord, au prix par nuit.${weekly ? " Ensuite, ceux loués à la semaine, du samedi au samedi." : ""}` : "Tous loués à la semaine, du samedi au samedi, au prix de l'appartement entier.",
    ownH: own === 1 ? "Notre appartement en détail" : "Nos appartements en détail",
    weeksH: `${name} : le prix de chaque semaine libre`,
    weeksP: `Au ${day}, l'appartement le moins cher encore libre pour chaque semaine, du samedi au samedi. Le prix est celui de l'appartement entier pour 7 nuits.${own ? " Nos appartements se louent aussi pour d'autres dates, au prix des nuits choisies." : ""}`,
    week: "Semaine", ours: "Nos appartements", weekly: "À la semaine", from: "Dès", free: "Libres", none: "Le prix dépend des dates : choisissez-les sur la page de l'appartement pour voir s'il est libre et le prix exact.",
    sizeH: "Taille des appartements et nombre de personnes", sizeP: "Les appartements de la résidence encore réservables, par nombre de personnes.",
    sizeHead: ["Personnes", "Appartements", "Surface", "Semaine la moins chère"], to: "à", more: "ou plus",
    whereH: `Où se trouve la résidence ${name} ?`, nearH: "À proximité", skiH: "Accès aux pistes", moodH: "Ambiance",
    alt: "Val Thorens est à 2\u00a0300\u00a0m d'altitude.", district: districts.length > 1 ? `Quartiers sur le site de réservation de la station : ${list(districts, "et")}.` : `Quartier sur le site de réservation de la station : ${districts[0]}.`,
    src: "Sources : les annonces des appartements de la résidence sur ce site, et", srcLink: "la centrale de réservation de Val Thorens", mapTitle: `Carte : résidence ${name}, Val Thorens`, map: "Ouvrir dans Google Maps", search: "Chercher la résidence sur Google Maps",
    goH: `Comment venir à la résidence ${name}`,
    go: ["En avion : les aéroports les plus proches sont Genève et Lyon, puis la route jusqu'à la station.", "En train : la gare la plus proche est Moûtiers-Salins-Brides-les-Bains, puis le car ou un taxi.", parkText, "Sur place : une navette gratuite relie les quartiers et les parkings de la station."],
    goLink: "Tous les trajets, horaires et prix",
    faqH: `Questions sur la résidence ${name}`, guidesH: "Préparer le séjour", otherH: "Autres résidences à Val Thorens", all: "Toutes les résidences", allApts: "Tous les appartements à Val Thorens",
  } : {
    h1: `${name} residence, Val Thorens: apartments to rent`,
    aptsH: `Apartments to rent in ${name}`,
    aptsP: own ? `Our own apartments first, priced by the night.${weekly ? " Then the ones rented by the week, Saturday to Saturday." : ""}` : "All rented by the week, Saturday to Saturday; the price is for the whole apartment.",
    ownH: own === 1 ? "Our apartment in detail" : "Our apartments in detail",
    weeksH: `${name}: the price of every free week`,
    weeksP: `On ${day}, the cheapest apartment still free for each week, Saturday to Saturday. The price is for the whole apartment for 7 nights.${own ? " Our own apartments can also be booked for other dates, priced by the nights you choose." : ""}`,
    week: "Week", ours: "Our own", weekly: "Weekly apartments", from: "From", free: "Free", none: "The price depends on the dates: pick them on the apartment's page to see if it is free and the exact price.",
    sizeH: "Apartment sizes and number of guests", sizeP: "The apartments in the residence that can still be booked, by number of guests.",
    sizeHead: ["Sleeps", "Apartments", "Size", "Cheapest week"], to: "to", more: "or more",
    whereH: `Where is ${name}?`, nearH: "Close by", skiH: "Getting to the pistes", moodH: "Atmosphere",
    alt: "Val Thorens is at 2,300 m.", district: districts.length > 1 ? `Districts on the resort's booking site: ${list(districts, "and")}.` : `District on the resort's booking site: ${districts[0]}.`,
    src: "Sources: the listings of the residence's apartments on this site, and", srcLink: "Val Thorens' central booking agency", mapTitle: `Map: ${name}, Val Thorens`, map: "Open in Google Maps", search: "Search for the residence on Google Maps",
    goH: `How to get to ${name}`,
    go: ["By plane: the nearest airports are Geneva and Lyon, then the road up to the resort.", "By train: the nearest station is Moûtiers-Salins-Brides-les-Bains, then a coach or a taxi.", parkText, "In the resort: a free shuttle links the districts and the car parks."],
    goLink: "Every route, with times and prices",
    faqH: `Questions about ${name}`, guidesH: "Plan your stay", otherH: "Other residences in Val Thorens", all: "All residences", allApts: "All apartments in Val Thorens",
  };
  const fix = <T,>(v: T): T => !fr ? v : typeof v === "string" ? nb(v) as T : Array.isArray(v) ? v.map(fix) as T
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)])) as T : v;
  return { t: fix(t), faq: fix(faq), answer: fix(answer), c: fix(c), name };
}

const p = "text-[16px] md:text-[17px] leading-[1.7] text-body";
const h3c = "font-bold text-[16px] md:text-[17px] text-ink";
const th = "text-start align-bottom font-bold text-ink px-2.5 md:px-4 py-2.5 bg-soft";
const td = "text-start px-2.5 md:px-4 py-2.5 border-t border-line align-top";
const table = "w-full text-[14px] md:text-[16px] leading-snug tabular-nums";
const link = "font-bold text-accent hover:text-accent-hover";
const pill = "inline-flex items-center min-h-[44px] px-4 rounded-full border border-line bg-white text-[15px] font-bold text-ink hover:border-line-strong hover:text-accent transition-colors";

export default async function ResidencePage({ lang, slug }: { lang: Lang; slug: string }) {
  const live = await liveOf(slug);
  const { info } = live;
  const { t, faq, answer, c, name } = textsFor(lang, live);
  const d = DICT[lang];
  const cards = await residenceCards(lang, live);
  const sizes = bySize(live.apts.map(a => ({ max_guests: a.guests, sqm: a.sqm, weeks: a.weeks })));
  const ownApts = live.apts.filter(a => a.own && OWN_DETAILS[a.id]);
  const both = live.weeks.some(w => w.own) && live.weeks.some(w => w.weekly);
  const spot = spotOf(info.key);
  const guides = info.guides.flatMap(k => GUIDE_PAIRS.filter(g => g.key === k));
  const going = GUIDE_PAIRS.find(g => g.key === "getting-there")!;
  const others = RESIDENCES.filter(r => r.slug !== info.slug);
  const url = `${SITE}${residencePath(lang, info)}`;
  const offer = (o: { price: number; path: string } | null, week: string) => o
    ? <Link href={`/${lang}/apartments/${o.path}?checkin=${week}&checkout=${addDays(week, 7)}`} className={link}>{fmtEur(o.price, lang)}</Link>
    : <span className="text-muted">–</span>;

  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "@id": `${url}#page`,
      url, name: t.h1, description: answer, inLanguage: lang,
      isPartOf: { "@id": WEBSITE_ID },
      provider: { "@id": ORG_ID },
      about: {
        "@type": "ApartmentComplex",
        "@id": `${SITE}/#residence-${info.slug}`,
        name: `Résidence ${name}`,
        address: { "@type": "PostalAddress", addressLocality: "Val Thorens", postalCode: "73440", addressRegion: "Savoie", addressCountry: "FR" },
        ...(spot ? { geo: { "@type": "GeoCoordinates", latitude: spot.lat, longitude: spot.lon } } : {}),
        containedInPlace: VAL_THORENS,
      },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: cards.length,
        itemListElement: cards.map((x, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}${x.href}`, name: x.name })),
      },
    },
    faqLd(faq),
    breadcrumbLd([[d.nav.home, `/${lang}`], [HUB[lang], `/${lang}/residences`], [name, residencePath(lang, info)]]),
  ];

  return (
    <div className="bg-white text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <header className="bg-soft border-b border-line">
        <div className={`${wrap} pt-6 md:pt-8 pb-8 md:pb-10`}>
          <Crumbs lang={lang} items={[{ label: d.nav.home, href: `/${lang}` }, { label: HUB[lang], href: `/${lang}/residences` }, { label: name }]} />
          <h1 className={`${h1} mt-4 md:mt-5 max-w-[900px]`} style={{ textWrap: "balance" }}>{t.h1}</h1>
          <p className="mt-4 max-w-[820px] text-[17px] md:text-[19px] leading-[1.65] text-body">{answer}</p>
        </div>
      </header>

      {cards.length > 0 && (
        <section aria-labelledby="apartments" className={`${wrap} pt-10 md:pt-14`}>
          <h2 id="apartments" className={h2}>{t.aptsH}</h2>
          <p className={`${p} mt-2 mb-6`}>{t.aptsP}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
            {cards.map((x, i) => <ApartmentCard key={x.id} c={x} lang={lang} cta={d.common.viewApt} eager={i < 3} heading="h3" />)}
          </div>
        </section>
      )}

      <div className={`${wrap} py-10 md:py-14`}>
        <div className="max-w-[820px] flex flex-col gap-10 md:gap-12">
          {ownApts.length > 0 && (
            <section aria-labelledby="own" className="flex flex-col gap-3">
              <h2 id="own" className={h2}>{t.ownH}</h2>
              <ul className="flex flex-col gap-3">
                {ownApts.map(a => (
                  <li key={a.id} className={p}>
                    <Link href={`/${lang}/apartments/${a.path}`} className={link}>{OWN_DETAILS[a.id].name}</Link>
                    {`${lang === "fr" ? "\u00a0" : ""}: ${[a.guests ? d.common.upTo(a.guests).toLowerCase() : "", a.sqm ? d.common.sqm(a.sqm) : "", OWN_DETAILS[a.id][lang]].filter(Boolean).join(", ")}.`}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="weeks" className="flex flex-col gap-3">
            <h2 id="weeks" className={h2}>{t.weeksH}</h2>
            {live.weeks.length === 0 ? <p className={p}>{t.none}</p> : (
              <>
                <p className={p}>{t.weeksP}</p>
                <div className={`${card} overflow-hidden`}>
                  <table className={table}>
                    <thead><tr>{[t.week, ...(both ? [t.ours, t.weekly] : [t.from]), t.free].map(x => <th key={x} scope="col" className={th}>{x}</th>)}</tr></thead>
                    <tbody>
                      {live.weeks.map(w => (
                        <tr key={w.week}>
                          <th scope="row" className={`${td} font-bold text-ink`}>{fmtRange(w.week, addDays(w.week, 7), lang)}</th>
                          {both ? <><td className={td}>{offer(w.own, w.week)}</td><td className={td}>{offer(w.weekly, w.week)}</td></> : <td className={td}>{offer(w.own ?? w.weekly, w.week)}</td>}
                          <td className={`${td} text-body`}>{w.free}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {sizes.length > 0 && (
            <section aria-labelledby="sizes" className="flex flex-col gap-3">
              <h2 id="sizes" className={h2}>{t.sizeH}</h2>
              <p className={p}>{t.sizeP}</p>
              <div className={`${card} overflow-hidden`}>
                <table className={table}>
                  <thead><tr>{t.sizeHead.map(x => <th key={x} scope="col" className={th}>{x}</th>)}</tr></thead>
                  <tbody>
                    {sizes.map(r => (
                      <tr key={r.min}>
                        <th scope="row" className={`${td} font-bold text-ink`}>{r.max === null ? `${r.min} ${t.more}` : r.min === r.max ? r.min : `${r.min} ${t.to} ${r.max}`}</th>
                        <td className={`${td} text-body`}>{r.count}</td>
                        <td className={`${td} text-body`}>{r.sqm ? (r.sqm[0] === r.sqm[1] ? `${r.sqm[0]} m²` : `${r.sqm[0]}–${r.sqm[1]} m²`) : "–"}</td>
                        <td className={`${td} text-ink`}>{r.best && <><b>{fmtEur(r.best.price, lang)}</b><span className="block text-[13px] text-muted">{fmtRange(r.best.week, addDays(r.best.week, 7), lang)}</span></>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section aria-labelledby="where" className="flex flex-col gap-4">
            <h2 id="where" className={h2}>{t.whereH}</h2>
            <p className={p}>{lang === "fr" ? `La résidence ${name}` : name} {lang === "fr" ? "est" : "is"} {c.where}. {t.alt} {t.district}</p>
            <h3 className={h3c}>{t.nearH}</h3>
            <ul className="flex flex-col gap-2">
              {c.near.map(x => <li key={x} className={`${p} flex items-start gap-2`}><Check className="mt-[7px]" />{x}</li>)}
            </ul>
            <h3 className={h3c}>{t.skiH}</h3>
            <p className={p}>{c.ski}</p>
            <h3 className={h3c}>{t.moodH}</h3>
            <p className={p}>{c.mood}</p>
            {spot && (
              <iframe src={osmEmbedUrl(spot)} title={t.mapTitle} loading="lazy" referrerPolicy="strict-origin-when-cross-origin"
                className="w-full h-[260px] md:h-[320px] rounded-[18px] border border-line bg-soft" />
            )}
            <a href={spot ? googleMapsPointUrl(spot) : googleMapsSearchUrl(name)} target="_blank" rel="noopener noreferrer" className={`${btn.pill} w-fit`}>{spot ? t.map : t.search}</a>
            <p className="text-[14px] leading-relaxed text-muted">{t.src} <a href={info.source} rel="noopener" className="underline underline-offset-2 hover:text-ink">{t.srcLink}</a>.</p>
          </section>

          <section aria-labelledby="go" className="flex flex-col gap-3">
            <h2 id="go" className={h2}>{t.goH}</h2>
            <ul className="flex flex-col gap-2">
              {t.go.map(x => <li key={x} className={`${p} flex items-start gap-2`}><Check className="mt-[7px]" />{x}</li>)}
            </ul>
            <Link href={`/${lang}/guide/${going[lang]}`} className={`${link} inline-flex items-center min-h-[44px] w-fit`}>{t.goLink} →</Link>
          </section>

          <section aria-labelledby="faq" className="flex flex-col gap-3">
            <h2 id="faq" className={h2}>{t.faqH}</h2>
            <dl className="flex flex-col gap-5">
              {faq.map(f => (
                <div key={f.q}>
                  <dt className={h3c}>{f.q}</dt>
                  <dd className={`${p} mt-1`}>{f.a}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>

      <section className="bg-soft border-t border-line">
        <div className={`${wrap} py-10 md:py-14 flex flex-col gap-8`}>
          <nav aria-labelledby="guides">
            <h2 id="guides" className="font-bold text-[18px] text-ink mb-3">{t.guidesH}</h2>
            <ul className="flex flex-wrap gap-2">
              {guides.map(g => <li key={g.key}><Link href={`/${lang}/guide/${g[lang]}`} className={pill}>{d.guides.short[g.key]}</Link></li>)}
              <li><Link href={`/${lang}/apartments`} className={pill}>{t.allApts}</Link></li>
            </ul>
          </nav>
          <nav aria-labelledby="others">
            <h2 id="others" className="font-bold text-[18px] text-ink mb-3">{t.otherH}</h2>
            <ul className="flex flex-wrap gap-2">
              {others.map(r => <li key={r.slug}><Link href={residencePath(lang, r)} className={pill}>{residenceLabel(r)}</Link></li>)}
              <li><Link href={`/${lang}/residences`} className={pill}>{t.all}</Link></li>
            </ul>
          </nav>
        </div>
      </section>
    </div>
  );
}
