import Link from "next/link";
import type { WeekOffer } from "@/lib/week-prices-server";

/*
 * The booking block of the English and French pages: the next open weeks,
 * the cheapest apartment still free in each (the whole apartment, Saturday to
 * Saturday), what that comes to per person when it is full, and a link to
 * that week's apartments. Rendered on the server; those pages rebuild hourly.
 */

type Lang = "en" | "fr";
const MONTHS = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  fr: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
};
const parts = (iso: string) => iso.split("-").map(Number) as [number, number, number];
const plusWeek = (iso: string) => {
  const [y, m, d] = parts(iso);
  const t = new Date(Date.UTC(y, m - 1, d + 7));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
};
const group = (n: number, sep: string) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);

const T = {
  en: {
    title: "Book your week in Val Thorens",
    sub: (d: string) => `Real prices from the apartments still free on ${d}: the whole apartment for 7 nights, Saturday to Saturday. You book and pay by card on this site.`,
    day: (iso: string) => { const [, m, d] = parts(iso); return `${d} ${MONTHS.en[m - 1]}`; },
    asOf: (iso: string) => { const [y, m, d] = parts(iso); return `${d} ${MONTHS.en[m - 1]} ${y}`; },
    eur: (n: number) => `€${group(n, ",")}`,
    from: "from", sleeps: (n: number) => `sleeps ${n}`, each: (p: string, n: number) => `${p} each for ${n}`,
    free: (n: number) => (n === 1 ? "1 apartment free" : `${n} apartments free`), see: "See this week", all: "All apartments and dates",
  },
  fr: {
    title: "Réservez votre semaine à Val Thorens",
    sub: (d: string) => `Prix réels des appartements encore libres au ${d} : l'appartement entier pour 7 nuits, du samedi au samedi. Réservation et paiement par carte sur ce site.`,
    day: (iso: string) => { const [, m, d] = parts(iso); return `${d === 1 ? "1er" : d} ${MONTHS.fr[m - 1]}`; },
    asOf: (iso: string) => { const [y, m, d] = parts(iso); return `${d === 1 ? "1er" : d} ${MONTHS.fr[m - 1]} ${y}`; },
    eur: (n: number) => `${group(n, " ")} €`,
    from: "dès", sleeps: (n: number) => `${n} couchages`, each: (p: string, n: number) => `${p} par personne à ${n}`,
    free: (n: number) => (n === 1 ? "1 appartement libre" : `${n} appartements libres`), see: "Voir cette semaine", all: "Tous les appartements et dates",
  },
};

export default function BookWeeks({ lang, offers, max = 3, className = "" }: { lang: Lang; offers: { asOf: string; weeks: WeekOffer[] } | null; max?: number; className?: string }) {
  const weeks = (offers?.weeks ?? []).slice(0, max);
  if (!offers || weeks.length === 0) return null;
  const t = T[lang];
  return (
    <section aria-label={t.title} className={`rounded-card border border-line bg-white overflow-hidden ${className}`}>
      <div className="px-4 md:px-6 pt-5 md:pt-6 pb-4 flex flex-col gap-1.5">
        <h2 className="font-display font-bold text-[22px] md:text-[26px] leading-tight tracking-tight text-ink">{t.title}</h2>
        <p className="text-[15px] md:text-[16px] leading-relaxed text-body">{t.sub(t.asOf(offers.asOf))}</p>
      </div>
      <ul className="border-t border-line">
        {weeks.map(w => {
          const href = `/${lang}/apartments?checkin=${w.week}&checkout=${plusWeek(w.week)}`;
          return (
            <li key={w.week} className="border-b border-line last:border-0">
              <Link href={href} className="group flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-4 md:px-6 py-3.5 hover:bg-soft transition-colors">
                <span className="flex flex-col">
                  <span className="font-bold text-[16px] md:text-[17px] text-ink">{t.day(w.week)} – {t.day(plusWeek(w.week))}</span>
                  <span className="text-[14px] text-muted">{t.free(w.open)}</span>
                </span>
                <span className="flex flex-col items-end tabular-nums">
                  <span className="font-bold text-[17px] md:text-[19px] text-ink">{t.from} {t.eur(w.price)}</span>
                  {w.guests > 1 && <span className="text-[14px] text-muted">{t.sleeps(w.guests)} · {t.each(t.eur(Math.round(w.price / w.guests)), w.guests)}</span>}
                </span>
                <span className="w-full md:w-auto font-bold text-[15px] text-accent group-hover:text-accent-hover">{t.see} →</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="px-4 md:px-6 py-4 bg-soft border-t border-line">
        <Link href={`/${lang}/apartments`} className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-[14px] bg-accent hover:bg-accent-hover text-white font-bold text-[16px] transition-colors">{t.all}</Link>
      </div>
    </section>
  );
}
