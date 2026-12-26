import type { Metadata } from "next";
import WeatherPage from "@/components/WeatherPage";
import { pageMeta } from "@/lib/page-meta";
import { alternatesFor } from "@/lib/intl/metadata";
import { getForecast } from "@/lib/forecast";

// the forecast changes all day: rebuild at most every 30 minutes (an ASCII path, so revalidate is fine here)
export const revalidate = 1800;

const REST = "תחזית ל-10 ימים ולפי שעות, מצב השלג, רוח, קו קיפאון ומצלמות חיות. מתעדכן כל חצי שעה.";
const deg = (n: number) => { const r = Math.round(n); return r < 0 ? `מינוס ${-r}` : `${r}`; };
// "ל-3" but "למינוס 4"
const to = (n: number) => (Math.round(n) < 0 ? `ל${deg(n)}` : `ל-${deg(n)}`);

// the description opens with today's numbers and their date (2,950 impressions a month at 1.6% clicks, 22.12.2026):
// the search result itself should answer "how cold, how much snow". The plain text when the forecast can't be read.
export async function generateMetadata(): Promise<Metadata> {
  const f = await getForecast().catch(() => null);
  const d = f?.days[0];
  const [, m, day] = d?.date.split("-") ?? [];
  const live = f && d && m && day
    ? `מזג האוויר בואל טורנס ב-${Number(day)}.${Number(m)}: בין ${deg(d.min)} ${to(d.max)} מעלות בכפר, ${deg(d.topMin)} בראש ההר, ${Math.round(f.snow7) >= 1 ? `וכ-${Math.round(f.snow7)} ס"מ שלג צפויים בשבוע הקרוב` : "ולא צפוי שלג חדש בשבוע הקרוב"}. `
    : "מזג האוויר בואל טורנס עכשיו: טמפרטורה בכפר ובראש ההר וכמה שלג צפוי. ";
  return pageMeta({
    // today's numbers in the title: the query sits at position 7–8 with almost no clicks next to the weather sites
    title: f && d && m && day
      ? `מזג אוויר ואל טורנס היום, ${Number(day)}.${Number(m)}: ${deg(d.min)} עד ${deg(d.max)} מעלות, ${Math.round(f.snow7) >= 1 ? `${Math.round(f.snow7)} ס"מ שלג בדרך` : "תחזית ל-10 ימים"} | SkiShare`
      : "מזג אוויר ואל טורנס: תחזית ל-10 ימים, שלג ומצלמות | SkiShare",
    description: live + REST,
    path: "/val-thorens-weather",
    languages: alternatesFor("/val-thorens-weather"),
  });
}

export default function Page() {
  return <WeatherPage lang="he" />;
}
