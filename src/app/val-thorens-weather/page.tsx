import WeatherPage from "@/components/WeatherPage";
import { pageMeta } from "@/lib/page-meta";
import { alternatesFor } from "@/lib/intl/metadata";

// the forecast changes all day: rebuild at most every 30 minutes (an ASCII path, so revalidate is fine here)
export const revalidate = 1800;

export const metadata = pageMeta({
  title: "מזג אוויר ואל טורנס: תחזית ל-10 ימים, שלג ומצלמות | SkiShare",
  description: "מזג האוויר בואל טורנס עכשיו, לפי שעות ובעשרת הימים הקרובים: טמפרטורה בכפר ובראש ההר, מצב השלג וכמה שלג צפוי, רוח, קו קיפאון וקישורים למצלמות החיות. מתעדכן כל חצי שעה.",
  path: "/val-thorens-weather",
  languages: alternatesFor("/val-thorens-weather"),
});

export default function Page() {
  return <WeatherPage lang="he" />;
}
