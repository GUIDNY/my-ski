import Link from "next/link";
import { wrap, card, btn } from "@/components/ui";
import { getForecast, weatherOf, VT, type Day } from "@/lib/forecast";
import { LIFT_DATES } from "@/lib/deal-pricing";
import { SITE, breadcrumbLd, faqLd, ldJson } from "@/lib/site";
import BuildPackage from "@/components/BuildPackage";
import BookWeeks from "@/components/intl/BookWeeks";
import { loadPackageWeeks } from "@/lib/package-prices-server";
import { loadWeekOffers } from "@/lib/week-prices-server";

/*
 * "תחזית ואל טורנס" / "Val Thorens weather forecast" / "Météo Val Thorens":
 * the live 10-day forecast for the village and the top of the lifts, with
 * snow, wind and the freezing level, plus short answers people search for.
 * Data: Open-Meteo (credited), refreshed every 30 minutes.
 */

type L = "he" | "en" | "fr";

/* the official live cameras: names and places as listed on valthorens.com and les3vallees.com (checked 22.12.2026) */
const CAMS: Record<L, { h: string; p: string; list: [string, string][]; links: [string, string][]; note: string }> = {
  he: {
    h: "מצלמות חיות מואל טורנס",
    p: "רוצים לראות את השלג עכשיו? האתר הרשמי של ואל טורנס והאתר של שלושת העמקים מראים תמונה מהמצלמות בכפר ועל ההר. אלה המצלמות ששווה לפתוח קודם:",
    list: [
      ["Cime Caron", "בגובה 3,200 מ', ראש הרכבל והנקודה הגבוהה מבין המצלמות. טוב לבדוק ראות ועננים למעלה."],
      ["Rond-point des Pistes", "מרכז הכפר, כיכר המסלולים. רואים איך נראה הכפר עכשיו."],
      ["Funitel 3 Vallées", "ראש הרכבל, מעל הכפר."],
      ["Funitel de Thorens", "ראש הרכבל הזה, גם הוא מעל הכפר."],
      ["Plan Bouchet", "בגובה 2,346 מ', הצד של אורל."],
      ["Snowcam", "מצלמת השלג של הכפר."],
    ],
    links: [["כל המצלמות באתר הרשמי של ואל טורנס", "https://www.valthorens.com/en/webcams/"], ["המצלמות באתר של שלושת העמקים", "https://www.les3vallees.com/en/live/webcams/val-thorens"]],
    note: "האתרים באנגלית. בלילה התמונה חשוכה, ולפעמים מצלמה מסוימת לא פעילה.",
  },
  en: {
    h: "Val Thorens webcams",
    p: "Want to see the snow right now? The official Val Thorens site and Les 3 Vallées show live cameras in the village and on the mountain. The ones to open first:",
    list: [
      ["Cime Caron, 3,200 m", "Top of the cable car, the highest of the cameras: good for checking visibility and cloud."],
      ["Rond-point des Pistes", "The slopes roundabout in the resort centre."],
      ["Funitel 3 Vallées and Funitel de Thorens", "The top of the lifts above the village."],
      ["Plan Bouchet, 2,346 m", "The Orelle side."],
      ["Snowcam", "The resort's snow camera."],
    ],
    links: [["All the cameras on the official Val Thorens site", "https://www.valthorens.com/en/webcams/"], ["The cameras on the Les 3 Vallées site", "https://www.les3vallees.com/en/live/webcams/val-thorens"]],
    note: "The picture is dark at night, and a camera is sometimes offline.",
  },
  fr: {
    h: "Webcams de Val Thorens",
    p: "Envie de voir la neige en direct\u00a0? Le site officiel de Val Thorens et celui des 3\u00a0Vallées montrent des webcams au village et sur le domaine. Celles à ouvrir en premier\u00a0:",
    list: [
      ["Cime Caron, 3\u00a0200\u00a0m", "Le sommet du téléphérique, la plus haute des webcams\u00a0: idéale pour la visibilité et les nuages."],
      ["Rond-point des Pistes", "Le centre de la station."],
      ["Funitel 3\u00a0Vallées et Funitel de Thorens", "Les sommets au-dessus du village."],
      ["Plan Bouchet, 2\u00a0346\u00a0m", "Côté Orelle."],
      ["Snowcam", "La caméra neige de la station."],
    ],
    links: [["Toutes les webcams sur le site officiel de Val Thorens", "https://www.valthorens.com/webcams/"], ["Les webcams sur le site des 3\u00a0Vallées", "https://www.les3vallees.com/fr/live/webcams/val-thorens"]],
    note: "L’image est sombre la nuit, et une webcam est parfois hors ligne.",
  },
};
/* Hebrew only: the English and French pages already link to every guide in their language */
const HE_GUIDES: [string, string][] = [
  ["סקי-בינואר-בואל-טורנס", "סקי בינואר"],
  ["סקי-בפברואר-בואל-טורנס", "סקי בפברואר"],
  ["סקי-במרץ-ובפורים-בואל-טורנס", "סקי במרץ ובפורים"],
  ["סקי-באפריל-בואל-טורנס", "סקי באפריל"],
  ["מתי-לנסוע-לואל-טורנס", "מתי הכי כדאי לנסוע"],
  ["פתיחת-עונת-הסקי-בואל-טורנס", "מתי נפתחת העונה"],
  ["שעות-פתיחת-המעליות-בואל-טורנס", "שעות המעליות"],
  ["אירועים-בואל-טורנס", "אירועים בכפר החורף"],
  ["מה-לארוז-לחופשת-סקי", "מה לארוז"],
  ["שמש-וקור-בסקי", "שמש וקור על ההר"],
  ["נסיעה-ברכב-לואל-טורנס", "נסיעה ברכב בשלג"],
  ["רכבת-לואל-טורנס", "להגיע ברכבת"],
];
const LOC: Record<L, string> = { he: "he-IL", en: "en-GB", fr: "fr-FR" };
const BASE_PATH: Record<L, string> = { he: "/val-thorens-weather", en: "/en/val-thorens-weather", fr: "/fr/val-thorens-weather" };

const T = {
  he: {
    crumbs: ["דף הבית", "תחזית ואל טורנס"], home: "/",
    h1: "מזג אוויר ואל טורנס: תחזית ל-10 ימים, שלג וטמפרטורה",
    lead: "מזג האוויר ומצב השלג בואל טורנס, לפי שעות ול-10 ימים, מתעדכנים כל חצי שעה: בכפר (2,300 מ') ובראש המעליות (3,200 מ'), עם שלג צפוי, רוח וגובה קו הקיפאון.",
    now: "עכשיו בואל טורנס", village: "בכפר, 2,300 מ'", top: "בראש ההר, 3,200 מ'", feels: "מרגיש כמו", wind: "רוח", kmh: 'קמ"ש',
    snow7: "שלג צפוי ב-7 הימים הקרובים", past7: "ירדו בשבעת הימים האחרונים:", cm: 'ס"מ', table: "התחזית ל-10 ימים",
    cols: ["יום", "מזג אוויר", "בכפר", "בראש ההר", "שלג", "רוח", "קו קיפאון"],
    hourly: "מזג האוויר לפי שעות: 24 השעות הקרובות", hCols: ["שעה", "מזג אוויר", "בכפר", "מרגיש כמו", "שלג", "רוח"], hNote: "בכפר, 2,300 מ'. שעון צרפת, שעה אחת אחרי ישראל. עמודת השלג: כמה צפוי לרדת בשעתיים שמתחילות באותה שעה.", tomorrow: "מחר",
    today: "היום", m: "מ'", updated: "עודכן", source: "נתוני התחזית: Open-Meteo (CC BY 4.0). תחזית היא הערכה, ולפני יום סקי כדאי לבדוק גם את האתר הרשמי של ואל טורנס.",
    ctaH: "בא לכם לתפוס את השלג הזה?", ctaP: "דירות בואל טורנס עם סקי פס, הסעה וציוד, במחיר לאדם.", ctaA: "לדירות בואל טורנס", ctaB: "מזג האוויר בכל חודש",
    monthlyHref: "/guide/מזג-אוויר-ושלג-בואל-טורנס", aptsHref: "/apartments",
    faqH: "שאלות על מזג האוויר בואל טורנס",
  },
  en: {
    crumbs: ["Home", "Val Thorens weather"], home: "/en",
    h1: "Val Thorens weather forecast and snow report",
    lead: "The Val Thorens forecast, updated every 30 minutes: in the village (2,300 m) and at the top of the lifts (3,200 m), with snowfall, wind and the freezing level.",
    now: "Right now in Val Thorens", village: "Village, 2,300 m", top: "Top of the lifts, 3,200 m", feels: "Feels like", wind: "Wind", kmh: "km/h",
    snow7: "Snow expected in the next 7 days", past7: "Fell in the last 7 days:", cm: "cm", table: "10-day forecast",
    cols: ["Day", "Weather", "Village", "Top", "Snow", "Wind", "Freezing level"],
    hourly: "Hourly forecast: the next 24 hours", hCols: ["Time", "Weather", "Village", "Feels like", "Snow", "Wind"], hNote: "Village, 2,300 m. French time. Snow: what is expected over the two hours that start then.", tomorrow: "Tomorrow",
    today: "Today", m: "m", updated: "Updated", source: "Forecast data: Open-Meteo (CC BY 4.0). A forecast is an estimate; before a ski day, also check the official Val Thorens website.",
    ctaH: "Want to catch this snow?", ctaP: "Apartments in Val Thorens with ski pass, transfer and equipment, priced per person.", ctaA: "Val Thorens apartments", ctaB: "All guides",
    monthlyHref: "/en/guide", aptsHref: "/en/apartments",
    faqH: "Val Thorens weather: questions",
  },
  fr: {
    crumbs: ["Accueil", "Météo Val Thorens"], home: "/fr",
    h1: "Météo Val Thorens : enneigement et prévisions neige à 10 jours",
    lead: "Les prévisions météo de Val Thorens, mises à jour toutes les 30 minutes : au village (2 300 m) et en haut des pistes (3 200 m), avec chutes de neige, vent et limite pluie-neige.",
    now: "En ce moment à Val Thorens", village: "Village, 2 300 m", top: "Sommet, 3 200 m", feels: "Ressenti", wind: "Vent", kmh: "km/h",
    snow7: "Neige attendue sur 7 jours", past7: "Tombés ces 7 derniers jours :", cm: "cm", table: "Prévisions à 10 jours",
    cols: ["Jour", "Temps", "Village", "Sommet", "Neige", "Vent", "Isotherme 0 °C"],
    hourly: "Météo heure par heure : les prochaines 24 heures", hCols: ["Heure", "Temps", "Village", "Ressenti", "Neige", "Vent"], hNote: "Au village, 2 300 m. Heure de Paris. Neige : quantité attendue sur les deux heures qui suivent.", tomorrow: "Demain",
    today: "Aujourd’hui", m: "m", updated: "Mis à jour", source: "Données : Open-Meteo (CC BY 4.0). Une prévision reste une estimation ; avant une journée de ski, consultez aussi le site officiel de Val Thorens.",
    ctaH: "Envie de profiter de cette neige ?", ctaP: "Appartements à Val Thorens avec forfait, transfert et matériel, prix par personne.", ctaA: "Appartements à Val Thorens", ctaB: "Tous les guides",
    monthlyHref: "/fr/guide", aptsHref: "/fr/apartments",
    faqH: "Météo de Val Thorens : questions",
  },
} as const;

const NB = " ";
// LRM first: a minus sign stays on the left of the number in the Hebrew (RTL) page
const deg = (n: number) => (Number.isFinite(n) ? `\u200E${Math.round(n) === 0 ? 0 : Math.round(n)}°` : "–");
const ilDate = (iso: string) => { const [y, m, d] = iso.split("-"); return `${Number(d)}.${Number(m)}.${y}`; };

function faqs(lang: L, snow7: number | null, past7: number | null, d0?: Day) {
  const [vo, vc] = LIFT_DATES.val_thorens, [to, tc] = LIFT_DATES.trois_vallees;
  if (lang === "he") return [
    { q: "מה התחזית לואל טורנס השבוע?", a: snow7 === null ? "התחזית מתעדכנת כאן כל חצי שעה." : `בשבעת הימים הקרובים צפויים בכפר כ-${snow7} ס"מ שלג${d0 ? `, והיום הטמפרטורה בכפר בין \u2066${Math.round(d0.min)}\u2069 ל-\u2066${Math.round(d0.max)}\u2069 מעלות` : ""}. הטבלה למעלה מתעדכנת כל חצי שעה.` },
    ...(past7 === null ? [] : [{ q: "כמה שלג ירד בואל טורנס בשבוע האחרון?", a: `בשבעת הימים האחרונים ירדו בכפר, בגובה 2,300 מ', כ-${past7} ס"מ שלג, לפי ההערכה של Open-Meteo. את עומק השלג על המסלולים ואת המסלולים הפתוחים מפרסם האתר הרשמי של ואל טורנס.` }]),
    { q: "כמה קר בואל טורנס בחורף?", a: "לפי Météo-France, בתחנה בכפר בינואר, החודש הקר ביותר, המינימום הממוצע הוא מינוס 10.3 מעלות והמקסימום הממוצע מינוס 2.1. בראש המעליות, בגובה 3,200 מ', קר יותר." },
    { q: "מתי נפתחת עונת הסקי בואל טורנס?", a: `המעליות של ואל טורנס ואורל פתוחות מ-${ilDate(vo)} עד ${ilDate(vc)}, ושלושת העמקים כולם מ-${ilDate(to)} עד ${ilDate(tc)}.` },
    { q: "מתי יש הכי הרבה שלג בואל טורנס?", a: "בתחנה בכפר השלג הכי עמוק מפברואר עד אפריל, בממוצע 140 עד 152 ס\"מ. ואל טורנס הוא כפר הסקי הגבוה באירופה, ולכן השלג בו מחזיק טוב גם בתחילת העונה ובסופה." },
    { q: "מה זה קו הקיפאון בתחזית?", a: "הגובה שבו הטמפרטורה יורדת ל-0 מעלות. כשהוא מתחת לכפר (2,300 מ'), המשקעים יורדים כשלג. כשהוא הרבה מעל, יכול לרדת גשם גם בכפר." },
  ];
  if (lang === "en") return [
    { q: "What is the Val Thorens forecast this week?", a: snow7 === null ? "The forecast here is updated every 30 minutes." : `About ${snow7} cm of snow is expected in the village over the next 7 days${d0 ? `, and today the village sits between ${Math.round(d0.min)} and ${Math.round(d0.max)} °C` : ""}. The table above updates every 30 minutes.` },
    ...(past7 === null ? [] : [{ q: "How much snow has fallen in Val Thorens this week?", a: `About ${past7} cm fell in the village (2,300 m) over the last 7 days, by Open-Meteo's estimate. The snow depth on the pistes and the open slopes are published on the official Val Thorens website.` }]),
    { q: "How cold is Val Thorens in winter?", a: "According to Météo-France, at the village station in January, the coldest month, the average low is −10.3 °C and the average high −2.1 °C. At the top of the lifts, 3,200 m, it is colder." },
    { q: "When does the Val Thorens ski season open?", a: `The Val Thorens and Orelle lifts run from ${ilDate(vo)} to ${ilDate(vc)}, and the whole 3 Vallées from ${ilDate(to)} to ${ilDate(tc)}.` },
    { q: "When is there the most snow in Val Thorens?", a: "At the village station the snow is deepest from February to April, 140 to 152 cm on average. Val Thorens is the highest ski resort in Europe, so the snow holds well at both ends of the season too." },
    { q: "What is the freezing level?", a: "The altitude where the temperature drops to 0 °C. When it is below the village (2,300 m), precipitation falls as snow; when it is well above, it can rain in the village." },
  ];
  return [
    { q: `Quelle est la météo à Val Thorens cette semaine${NB}?`, a: snow7 === null ? "Les prévisions sont mises à jour ici toutes les 30 minutes." : `Environ ${snow7}${NB}cm de neige sont attendus au village sur les 7 prochains jours${d0 ? `, et aujourd’hui il fait entre ${Math.round(d0.min)} et ${Math.round(d0.max)}${NB}°C au village` : ""}. Le tableau est mis à jour toutes les 30 minutes.` },
    ...(past7 === null ? [] : [{ q: `Combien de neige est tombée à Val Thorens cette semaine${NB}?`, a: `Environ ${past7}${NB}cm sont tombés au village (2${NB}300${NB}m) ces 7 derniers jours, selon l’estimation d’Open-Meteo. La hauteur de neige sur les pistes et les pistes ouvertes sont publiées sur le site officiel de Val Thorens.` }]),
    { q: `Fait-il froid à Val Thorens en hiver${NB}?`, a: `Selon Météo-France, à la station du village en janvier, le mois le plus froid, la minimale moyenne est de −10,3${NB}°C et la maximale moyenne de −2,1${NB}°C. En haut des pistes, à 3${NB}200${NB}m, il fait plus froid.` },
    { q: `Quand ouvre la saison de ski à Val Thorens${NB}?`, a: `Les remontées de Val Thorens et Orelle sont ouvertes du ${ilDate(vo)} au ${ilDate(vc)}, et tout le domaine des 3${NB}Vallées du ${ilDate(to)} au ${ilDate(tc)}.` },
    { q: `Quand y a-t-il le plus de neige à Val Thorens${NB}?`, a: `À la station du village, la neige est la plus épaisse de février à avril, 140 à 152${NB}cm en moyenne. Val Thorens est la station la plus haute d’Europe, la neige y tient bien en début et en fin de saison.` },
    { q: `Qu’est-ce que l’isotherme 0${NB}°C${NB}?`, a: `L’altitude où la température passe à 0${NB}°C. Quand elle est sous le village (2${NB}300${NB}m), les précipitations tombent en neige${NB}; bien au-dessus, il peut pleuvoir au village.` },
  ];
}

export default async function WeatherPage({ lang }: { lang: L }) {
  const t = T[lang];
  const f = await getForecast();
  // the next open weeks with their prices: packages per person in Hebrew, apartments in English and French
  const packages = lang === "he" ? await loadPackageWeeks().catch(() => null) : null;
  const offers = lang === "he" ? null : await loadWeekOffers().catch(() => null);
  const dir = lang === "he" ? "rtl" : "ltr";
  const dayName = (iso: string, i: number) => i === 0 ? t.today
    : new Date(iso + "T12:00:00").toLocaleDateString(LOC[lang], { weekday: "short", day: "numeric", month: "numeric" });
  const q = faqs(lang, f ? f.snow7 : null, f ? f.past7 : null, f?.days[0]);
  const url = `${SITE}${BASE_PATH[lang]}`;
  const pageLd = {
    "@context": "https://schema.org", "@type": "WebPage", "@id": `${url}#page`, url, name: t.h1, inLanguage: LOC[lang],
    about: { "@type": "Place", name: "Val Thorens", geo: { "@type": "GeoCoordinates", latitude: VT.lat, longitude: VT.lon, elevation: VT.village } },
    ...(f ? { dateModified: `${f.updated}:00` } : {}),
  };

  return (
    <div dir={dir} className="bg-white text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(pageLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([[t.crumbs[0], t.home], [t.crumbs[1], BASE_PATH[lang]]])) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(faqLd(q)) }} />

      <header className="bg-soft border-b border-line">
        <div className={`${wrap} pt-6 md:pt-8 pb-8 md:pb-10 flex flex-col gap-3 max-w-[900px]`}>
          <nav aria-label="breadcrumb" className="text-[14px] text-muted"><Link href={t.home} className="hover:underline">{t.crumbs[0]}</Link> › {t.crumbs[1]}</nav>
          <h1 className="font-display font-extrabold text-[30px] leading-[1.12] md:text-[44px] tracking-tight text-ink">{t.h1}</h1>
          <p className="text-[16px] md:text-[18px] leading-relaxed text-body">{t.lead}</p>
        </div>
      </header>

      <main className={`${wrap} py-8 md:py-12 flex flex-col gap-10`}>
        {f ? (
          <>
            <section className="grid gap-4 md:grid-cols-3">
              <div className={`${card} p-5 md:col-span-2 flex flex-wrap items-center gap-6`}>
                <span className="text-[56px] leading-none" aria-hidden="true">{weatherOf(f.now.code).icon}</span>
                <div className="flex flex-col gap-1">
                  <span className="text-[14px] text-muted">{t.now} · {t.village}</span>
                  <span className="font-display font-extrabold text-[44px] leading-none tabular-nums">{deg(f.now.temp)}</span>
                  <span className="text-[15px] text-body">{weatherOf(f.now.code)[lang]} · {t.feels} {deg(f.now.feels)} · {t.wind} {Math.round(f.now.wind)} {t.kmh}</span>
                </div>
                <div className="flex flex-col gap-1 ms-auto">
                  <span className="text-[14px] text-muted">{t.top}</span>
                  <span className="font-display font-extrabold text-[30px] leading-none tabular-nums">{deg(f.now.topTemp)}</span>
                </div>
              </div>
              <div className={`${card} p-5 flex flex-col justify-center gap-1 bg-accent-soft border-accent/20`}>
                <span className="text-[14px] text-muted">{t.snow7}</span>
                <span className="font-display font-extrabold text-[40px] leading-none text-accent tabular-nums">{f.snow7} {t.cm}</span>
                {f.past7 !== null && <span className="text-[15px] text-body mt-1">{t.past7} <b className="tabular-nums whitespace-nowrap">{f.past7} {t.cm}</b></span>}
              </div>
            </section>

            {f.hours.length > 0 && (
              <section className="flex flex-col gap-4">
                <h2 className="font-display font-bold text-[22px] md:text-[28px] tracking-tight">{t.hourly}</h2>
                <div className={`${card} overflow-x-auto`}>
                  <table className="w-full min-w-[520px] text-[15px]">
                    <thead>
                      <tr className="bg-soft text-muted text-[13px]">
                        {t.hCols.map(c => <th key={c} scope="col" className="px-3 py-2.5 font-bold text-start">{c}</th>)}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {f.hours.map(x => {
                        const w = weatherOf(x.code);
                        return (
                          <tr key={x.time}>
                            <th scope="row" className="px-3 py-2.5 font-bold text-start whitespace-nowrap tabular-nums">{x.time.slice(0, 10) !== f.updated.slice(0, 10) ? `${t.tomorrow} ` : ""}{x.time.slice(11, 16)}</th>
                            <td className="px-3 py-2.5 whitespace-nowrap"><span aria-hidden="true">{w.icon}</span> {w[lang]}</td>
                            <td className="px-3 py-2.5 tabular-nums font-bold">{deg(x.temp)}</td>
                            <td className="px-3 py-2.5 tabular-nums">{deg(x.feels)}</td>
                            <td className={`px-3 py-2.5 tabular-nums whitespace-nowrap ${x.snow >= 0.5 ? "font-bold text-accent" : "text-muted"}`}>{x.snow >= 0.1 ? `${x.snow.toFixed(1)} ${t.cm}` : "–"}</td>
                            <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">{Math.round(x.wind)} {t.kmh}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-[13px] text-muted">{t.hNote}</p>
              </section>
            )}

            <section className="flex flex-col gap-4">
              <h2 className="font-display font-bold text-[22px] md:text-[28px] tracking-tight">{t.table}</h2>
              <div className={`${card} overflow-x-auto`}>
                <table className="w-full min-w-[640px] text-[15px]">
                  <thead>
                    <tr className="bg-soft text-muted text-[13px]">
                      {t.cols.map(c => <th key={c} scope="col" className="px-3 py-2.5 font-bold text-start">{c}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {f.days.map((d, i) => {
                      const w = weatherOf(d.code);
                      return (
                        <tr key={d.date}>
                          <th scope="row" className="px-3 py-3 font-bold text-start whitespace-nowrap">{dayName(d.date, i)}</th>
                          <td className="px-3 py-3 whitespace-nowrap"><span aria-hidden="true">{w.icon}</span> {w[lang]}</td>
                          <td className="px-3 py-3 tabular-nums whitespace-nowrap"><b>{deg(d.max)}</b> / {deg(d.min)}</td>
                          <td className="px-3 py-3 tabular-nums whitespace-nowrap"><b>{deg(d.topMax)}</b> / {deg(d.topMin)}</td>
                          <td className={`px-3 py-3 tabular-nums whitespace-nowrap ${d.snow >= 1 ? "font-bold text-accent" : "text-muted"}`}>{d.snow >= 0.5 ? `${Math.round(d.snow)} ${t.cm}` : "–"}</td>
                          <td className="px-3 py-3 tabular-nums whitespace-nowrap">{Math.round(d.wind)}{d.gusts > d.wind + 15 ? ` (${Math.round(d.gusts)})` : ""} {t.kmh}</td>
                          <td className="px-3 py-3 tabular-nums whitespace-nowrap">{d.freezing !== null ? `${d.freezing.toLocaleString("en-US")} ${t.m}` : "–"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-[13px] text-muted">{t.updated}: {f.updated.replace("T", " ")} · {t.source}</p>
            </section>
          </>
        ) : (
          <p className="text-[16px] text-body">{t.source}</p>
        )}

        <section className="flex flex-col gap-4 max-w-[860px]" aria-labelledby="webcams">
          <h2 id="webcams" className="font-display font-bold text-[22px] md:text-[28px] tracking-tight scroll-mt-24">{CAMS[lang].h}</h2>
          <p className="text-[16px] leading-relaxed text-body">{CAMS[lang].p}</p>
          <ul className="flex flex-col gap-2 text-[16px] leading-relaxed text-body list-disc ps-5">
            {CAMS[lang].list.map(([name, what]) => <li key={name}><b className="text-ink"><bdi>{name}</bdi></b>: {what}</li>)}
          </ul>
          <div className="flex flex-wrap gap-3">
            {CAMS[lang].links.map(([label, href]) => <a key={href} href={href} target="_blank" rel="noopener" className={btn.outline}>{label}</a>)}
          </div>
          <p className="text-[13px] text-muted">{CAMS[lang].note}</p>
        </section>

        {lang === "he" && (
          <section className="flex flex-col gap-4 max-w-[860px]">
            <h2 className="font-display font-bold text-[22px] md:text-[28px] tracking-tight">מתכננים חופשה לפי מזג האוויר?</h2>
            <p className="text-[16px] leading-relaxed text-body">התחזית טובה לעשרה ימים. לתאריכים רחוקים יותר מסתכלים על מה שקורה בדרך כלל באותו חודש, ועל מה שצריך להכין:</p>
            <ul className="flex flex-wrap gap-2.5">
              {HE_GUIDES.map(([slug, label]) => <li key={slug}><Link href={encodeURI(`/guide/${slug}`)} className="inline-flex items-center min-h-11 px-4 rounded-full border border-line bg-white text-[15px] font-bold text-ink hover:border-accent hover:text-accent">{label}</Link></li>)}
            </ul>
          </section>
        )}

        {/* the open weeks with real prices, and a way into the booking */}
        <div className="max-w-[860px] w-full">
          {lang === "he"
            ? <BuildPackage initial={packages} title="השבועות הפנויים הקרובים, במחיר לאדם" />
            : <BookWeeks lang={lang} offers={offers} max={4} />}
        </div>

        <section className={`${card} p-6 md:p-8 flex flex-wrap items-center justify-between gap-5`}>
          <div className="flex flex-col gap-1.5 max-w-[560px]">
            <h2 className="font-display font-bold text-[22px] md:text-[26px]">{t.ctaH}</h2>
            <p className="text-[16px] text-body">{t.ctaP}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href={t.aptsHref} className={btn.primary}>{t.ctaA}</Link>
            <Link href={t.monthlyHref} className={btn.outline}>{t.ctaB}</Link>
          </div>
        </section>

        <section className="flex flex-col gap-4 max-w-[860px]">
          <h2 className="font-display font-bold text-[22px] md:text-[28px] tracking-tight">{t.faqH}</h2>
          <div className="flex flex-col gap-3">
            {q.map(x => (
              <div key={x.q} className={`${card} p-5`}>
                <h3 className="font-bold text-[17px] text-ink mb-1.5">{x.q}</h3>
                <p className="text-[16px] leading-relaxed text-body">{x.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
