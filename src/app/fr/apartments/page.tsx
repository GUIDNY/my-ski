import type { Metadata } from "next";
import ApartmentsPage from "@/components/intl/ApartmentsPage";
import { DICT } from "@/lib/intl/dict";
import { pageMetadata } from "@/lib/intl/metadata";
import { fmtEur } from "@/lib/intl/format";
import { loadWeekPrices } from "@/lib/week-prices-server";

// a static page, regenerated in the background at most every 5 minutes; the
// dates and guests of a search (?checkin&checkout&guests) are applied in the browser
export const revalidate = 300;

// the description says the lowest weekly price open now (the plain one when the prices can't be read)
export async function generateMetadata(): Promise<Metadata> {
  const weeks = (await loadWeekPrices(true).catch(() => null))?.weeks ?? [];
  const low = weeks.length ? Math.min(...weeks.map(w => w[1])) : null;
  return pageMetadata("fr", "/apartments", { title: DICT.fr.meta.listTitle, description: low ? DICT.fr.meta.listDescFrom(fmtEur(low, "fr")) : DICT.fr.meta.listDesc });
}

export default function Page() {
  return <ApartmentsPage lang="fr" />;
}
