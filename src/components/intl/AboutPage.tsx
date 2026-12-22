import Link from "next/link";
import Crumbs from "./Crumbs";
import { wrap, card, btn, h2 } from "@/components/ui";
import { CONTACT_EMAIL, SITE_URL, type Lang } from "@/lib/intl/config";
import { GOOGLE_PROFILE, ORG_ID, SOCIAL, breadcrumbLd, faqLd, ldJson } from "@/lib/site";

/*
 * Who SkiShare is, in English and French: the same plain facts as the Hebrew
 * /about, kept to what the English and French site offers (apartments, booked
 * and paid by card on the site). The page a person or an AI assistant reads to
 * describe the company.
 */

const T = {
  en: {
    home: "Home", crumb: "About",
    h1: "SkiShare: an Israeli company renting apartments in Val Thorens",
    lead: "SkiShare (Ski Share Ltd.) is an Israeli company that works in one ski resort only: Val Thorens, in the French Alps. We rent our own apartments there, for the dates you choose, and more apartments by the full week, Saturday to Saturday. Every apartment is on this site with its photos, size and price, and you book and pay by card here.",
    cta: "See the apartments", mail: "Email us",
    factsTitle: "SkiShare in short",
    facts: [
      ["Company", "Ski Share Ltd. (סקי שר בע״מ), Israel. Working since 2022, first as a sole trader; the company was registered in 2026"],
      ["Where", "Val Thorens only, in Les 3 Vallées, France"],
      ["What we rent", "Our own apartments (you choose the dates) and weekly apartments, Saturday to Saturday"],
      ["Booking and payment", "On this site, by card through PayPlus (a 1.9% card fee is shown before you pay)"],
      ["Languages", "Hebrew, English and French"],
      ["Contact", CONTACT_EMAIL],
    ],
    whatTitle: "What you will find here",
    what: [
      { t: "Apartments in Val Thorens", d: "Every apartment with photos, how many it sleeps, its size and the price for your dates.", href: "/apartments", cta: "All apartments" },
      { t: "Guides to Val Thorens", d: "When to go, lift pass prices, how to get there, where to stay, pistes and families.", href: "/guide", cta: "All guides" },
      { t: "Live weather and snow", d: "The 10-day forecast for the village and the top of the lifts, updated every 30 minutes.", href: "/val-thorens-weather", cta: "The forecast" },
    ],
    faqTitle: "Questions about SkiShare",
    faq: [
      { q: "What is SkiShare?", a: "SkiShare is an Israeli company renting apartments in Val Thorens, France. Some are our own apartments, which we manage ourselves, and the others are rented by the full week, Saturday to Saturday. You book and pay on this site." },
      { q: "Does SkiShare rent anywhere else?", a: "No. We work in Val Thorens only, so we know every apartment we rent." },
      { q: "Can I book a ski holiday from Israel with SkiShare?", a: "Yes. SkiShare is an Israeli company. On the Hebrew side of skisharebook.com you can add a lift pass, equipment, an airport transfer from Geneva or Lyon (€180 per person return) and a direct flight from Tel Aviv, when there is one for your dates, to an apartment in Val Thorens. Support is in Hebrew, on WhatsApp." },
      { q: "How do I pay?", a: "By card, with PayPlus. A 1.9% card fee is added to the total and shown before you pay." },
      { q: "Is SkiShare a marketplace or an agency?", a: "It is a company that rents apartments directly: you book with us, pay us, and write to us with any question about your booking." },
      { q: "Where can I read reviews?", a: "On our Google Business Profile (the business is listed there under its Hebrew name, סקי שר) and on Trustpilot. Most reviews are in Hebrew." },
    ],
    more: "Elsewhere", google: "Google reviews", hebrew: "The Hebrew site",
  },
  fr: {
    home: "Accueil", crumb: "À propos",
    h1: "SkiShare : une société israélienne qui loue des appartements à Val Thorens",
    lead: "SkiShare (Ski Share Ltd.) est une société israélienne qui travaille dans une seule station : Val Thorens, dans les Alpes françaises. Nous y louons nos propres appartements, aux dates de votre choix, et d'autres appartements à la semaine, du samedi au samedi. Chaque appartement est présenté sur ce site avec ses photos, sa surface et son prix, et vous réservez et payez par carte ici.",
    cta: "Voir les appartements", mail: "Nous écrire",
    factsTitle: "SkiShare en bref",
    facts: [
      ["Société", "Ski Share Ltd. (סקי שר בע״מ), Israël. En activité depuis 2022, d'abord en entreprise individuelle ; société enregistrée en 2026"],
      ["Où", "Val Thorens uniquement, dans Les 3 Vallées, en France"],
      ["Ce que nous louons", "Nos propres appartements (vous choisissez les dates) et des appartements à la semaine, du samedi au samedi"],
      ["Réservation et paiement", "Sur ce site, par carte via PayPlus (des frais de carte de 1,9 % sont affichés avant le paiement)"],
      ["Langues", "Hébreu, anglais et français"],
      ["Contact", CONTACT_EMAIL],
    ],
    whatTitle: "Ce que vous trouverez ici",
    what: [
      { t: "Appartements à Val Thorens", d: "Chaque appartement avec ses photos, son nombre de couchages, sa surface et le prix pour vos dates.", href: "/apartments", cta: "Tous les appartements" },
      { t: "Guides de Val Thorens", d: "Quand partir, prix des forfaits, comment venir, où loger, pistes et familles.", href: "/guide", cta: "Tous les guides" },
      { t: "Météo et neige en direct", d: "Les prévisions à 10 jours pour le village et le sommet des remontées, mises à jour toutes les 30 minutes.", href: "/val-thorens-weather", cta: "Les prévisions" },
    ],
    faqTitle: "Questions sur SkiShare",
    faq: [
      { q: "Qu'est-ce que SkiShare ?", a: "SkiShare est une société israélienne qui loue des appartements à Val Thorens, en France. Certains sont nos propres appartements, que nous gérons nous-mêmes, et les autres se louent à la semaine, du samedi au samedi. Vous réservez et payez sur ce site." },
      { q: "Peut-on réserver un séjour au ski depuis Israël avec SkiShare ?", a: "Oui. SkiShare est une société israélienne. Sur la partie en hébreu de skisharebook.com, on peut ajouter à un appartement à Val Thorens un forfait, du matériel, un transfert depuis l'aéroport de Genève ou de Lyon (180 € par personne aller-retour) et un vol direct depuis Tel-Aviv, quand il y en a un à vos dates. Le service est en hébreu, sur WhatsApp." },
      { q: "SkiShare loue-t-elle ailleurs ?", a: "Non. Nous travaillons uniquement à Val Thorens, et nous connaissons donc chaque appartement que nous louons." },
      { q: "Comment payer ?", a: "Par carte, avec PayPlus. Des frais de carte de 1,9 % s'ajoutent au total et sont affichés avant le paiement." },
      { q: "SkiShare est-elle une place de marché ou une agence ?", a: "C'est une société qui loue des appartements en direct : vous réservez chez nous, vous nous payez, et vous nous écrivez pour toute question sur votre réservation." },
      { q: "Où lire des avis ?", a: "Sur notre fiche Google (l'entreprise y figure sous son nom hébreu, סקי שר) et sur Trustpilot. La plupart des avis sont en hébreu." },
    ],
    more: "Ailleurs", google: "Avis Google", hebrew: "Le site en hébreu",
  },
};

export default function AboutPage({ lang }: { lang: Lang }) {
  const t = T[lang];
  const url = `${SITE_URL}/${lang}/about`;
  const aboutLd = {
    "@context": "https://schema.org", "@type": "AboutPage", "@id": `${url}#page`, url, name: t.h1, inLanguage: lang,
    about: { "@id": ORG_ID }, mainEntity: { "@id": ORG_ID },
  };
  return (
    <div className="bg-white text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(aboutLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([[t.home, `/${lang}`], [t.crumb, `/${lang}/about`]])) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(faqLd(t.faq)) }} />

      <header className="bg-soft border-b border-line">
        <div className={`${wrap} pt-6 md:pt-8 pb-9 md:pb-12`}>
          <Crumbs lang={lang} items={[{ label: t.home, href: `/${lang}` }, { label: t.crumb }]} />
          <div className="max-w-[820px] mt-5 md:mt-6 flex flex-col gap-4">
            <h1 className="font-display font-extrabold text-[32px] leading-[1.12] md:text-[46px] md:leading-[1.08] tracking-tight text-ink" style={{ textWrap: "balance" }}>{t.h1}</h1>
            <p className="text-[17px] md:text-[19px] leading-relaxed text-body">{t.lead}</p>
            <div className="flex flex-wrap gap-3 mt-1">
              <Link href={`/${lang}/apartments`} className={btn.primary}>{t.cta}</Link>
              <a href={`mailto:${CONTACT_EMAIL}`} className={btn.outline}>{t.mail}</a>
            </div>
          </div>
        </div>
      </header>

      <main className={`${wrap} py-10 md:py-14 flex flex-col gap-12`}>
        <section className="flex flex-col gap-4 max-w-[820px]">
          <h2 className={h2}>{t.factsTitle}</h2>
          <dl className={`${card} divide-y divide-line`}>
            {t.facts.map(([k, v]) => (
              <div key={k} className="grid sm:grid-cols-[200px_1fr] gap-x-6 gap-y-1 px-5 py-3.5">
                <dt className="font-bold text-[15px] text-ink">{k}</dt>
                <dd className="text-[16px] leading-relaxed text-body wrap-anywhere">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="flex flex-col gap-5">
          <h2 className={h2}>{t.whatTitle}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {t.what.map(w => (
              <Link key={w.href} href={`/${lang}${w.href}`} className={`${card} p-5 flex flex-col gap-2 hover:border-line-strong transition-colors`}>
                <h3 className="font-display font-bold text-[19px] text-ink">{w.t}</h3>
                <p className="text-[16px] leading-relaxed text-body flex-1">{w.d}</p>
                <span className="text-[15px] font-bold text-accent">{w.cta} →</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-4 max-w-[820px]">
          <h2 className={h2}>{t.faqTitle}</h2>
          <div className="flex flex-col gap-3">
            {t.faq.map(f => (
              <div key={f.q} className={`${card} p-5`}>
                <h3 className="font-bold text-[17px] text-ink mb-1.5">{f.q}</h3>
                <p className="text-[16px] leading-relaxed text-body">{f.a}</p>
              </div>
            ))}
          </div>
          <p className="text-[15px] text-muted">
            {t.more}: <a href={GOOGLE_PROFILE} target="_blank" rel="noopener" className="underline">{t.google}</a> ·{" "}
            <a href={SOCIAL.trustpilot} target="_blank" rel="noopener" className="underline">Trustpilot</a> ·{" "}
            <a href={SOCIAL.instagram} target="_blank" rel="noopener me" className="underline">Instagram</a> ·{" "}
            <a href={SOCIAL.facebook} target="_blank" rel="noopener me" className="underline">Facebook</a> ·{" "}
            <Link href="/about" hrefLang="he" className="underline">{t.hebrew}</Link>
          </p>
        </section>
      </main>
    </div>
  );
}
