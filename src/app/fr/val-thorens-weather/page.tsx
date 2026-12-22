import type { Metadata } from "next";
import WeatherPage from "@/components/WeatherPage";
import { pageMetadata } from "@/lib/intl/metadata";
import { getForecast } from "@/lib/forecast";
import { fmtDay } from "@/lib/intl/format";

export const revalidate = 1800;

// the description opens with today's numbers and their date, so the search result itself answers
// "how cold, how much snow"; the plain text when the forecast can't be read
export async function generateMetadata(): Promise<Metadata> {
  const f = await getForecast().catch(() => null);
  const d = f?.days[0];
  const r = Math.round;
  const live = f && d
    ? `Météo à Val Thorens le ${fmtDay(d.date, "fr")} : de ${r(d.min)} à ${r(d.max)} °C au village, ${r(d.topMin)} °C au sommet, et ${r(f.snow7) >= 1 ? `environ ${r(f.snow7)} cm de neige attendus` : "pas de nouvelle neige attendue"} sur 7 jours. `
    : "Météo de Val Thorens en ce moment : températures au village et au sommet, et neige attendue. ";
  return pageMetadata("fr", "/val-thorens-weather", {
    title: "Météo Val Thorens : neige et prévisions à 10 jours | SkiShare",
    description: live + "Prévisions à 10 jours et heure par heure, enneigement, vent, isotherme 0 °C et webcams en direct, mises à jour toutes les 30 minutes.",
  });
}

export default function Page() {
  return <WeatherPage lang="fr" />;
}
