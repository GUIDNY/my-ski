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
    ? `Val Thorens weather on ${fmtDay(d.date, "en")}: ${r(d.min)} to ${r(d.max)} °C in the village, ${r(d.topMin)} °C at the top, and ${r(f.snow7) >= 1 ? `about ${r(f.snow7)} cm of snow expected` : "no new snow expected"} over the next 7 days. `
    : "Val Thorens weather now: temperature in the village and at the top, and how much snow is expected. ";
  return pageMetadata("en", "/val-thorens-weather", {
    title: "Val Thorens weather forecast and snow report, 10 days | SkiShare",
    description: live + "10-day and hourly forecast, snow report, wind, freezing level and live webcams, updated every 30 minutes.",
  });
}

export default function Page() {
  return <WeatherPage lang="en" />;
}
