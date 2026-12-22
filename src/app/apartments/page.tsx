import { createServerClient } from "@/lib/supabase-server";
import { PUBLIC_APARTMENT_COLUMNS } from "@/lib/apartment-fields";
import { withListedSize } from "@/lib/apartment-display";
import { rulesWithAirbnb } from "@/lib/airbnb-calendar";
import { fromNight } from "@/lib/intl/pricing-view";
import { cheapestOwnWeeks, loadOwnWeeks } from "@/lib/own-weeks-server";
import type { Apartment, SkiPass } from "@/types";
import ApartmentsClient from "./ApartmentsClient";
import ApartmentsGuide, { apartmentsIntro } from "./ApartmentsGuide";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/*
 * "דירות בואל טורנס": all the apartments, loaded on the server, so the page
 * arrives with the list and plain links to every apartment, for people and
 * for search engines. Around it, the text (prices by week, what fits, what
 * can be added, questions), built from the same live data. Picking dates and
 * filtering happen in the browser on top.
 */
export default async function ApartmentsPage({ searchParams }: Props) {
  // dates and guests are read from the address by the list; the dates also here, for the first prices
  const q = await searchParams;
  const iso = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  const checkin = iso(q.checkin), checkout = iso(q.checkout);
  const db = createServerClient();
  const [{ data }, { data: passes }, ownRows] = await Promise.all([
    db.from("apartments").select(PUBLIC_APARTMENT_COLUMNS)
      .eq("available", true).order("created_at", { ascending: false }),
    db.from("ski_passes").select("*").eq("available", true).eq("type", "adult"),
    loadOwnWeeks(),
  ]);
  const apartments = ((data ?? []) as unknown as Apartment[]).map(withListedSize);
  // our apartments are priced per night from the Airbnb calendar: without dates
  // the card shows the cheapest night of the season (as the English pages do)
  const own = apartments.filter(a => a.source !== "la_cime");
  const rules = await rulesWithAirbnb(db, own.map(a => a.id));
  const today = new Date().toISOString().slice(0, 10);
  const fromNights: Record<string, number> = {};
  if (rules) for (const a of own) {
    const p = fromNight(a, rules.get(a.id) ?? [], today);
    if (p) fromNights[a.id] = Math.round(p);
  }
  // only the rules that touch the stay, so the page stays light
  const initialRules = rules && checkin && checkout && checkin < checkout ? {
    key: `${checkin}|${checkout}`,
    rules: Object.fromEntries(own.map(a => [a.id, (rules.get(a.id) ?? []).filter(r =>
      r.source !== "airbnb" || r.type !== "date_range" || ((r.start_date ?? "") <= checkout && (r.end_date ?? "9999") >= checkin))])),
  } : null;
  return (
    <>
      {/* the cards show one photo and three amenities: the rest (descriptions, all the photos) stays on the apartment pages,
          so the list of 250+ apartments doesn't weigh megabytes */}
      <ApartmentsClient initialApartments={apartments.map(a => ({ ...a, description: "", images: (a.images ?? []).slice(0, 1), amenities: (a.amenities ?? []).slice(0, 3) }))} intro={apartmentsIntro()} fromNights={fromNights} initialRules={initialRules} />
      <ApartmentsGuide apartments={apartments} passes={(passes ?? []) as SkiPass[]} ownWeeks={cheapestOwnWeeks(ownRows)} ownRows={ownRows} />
    </>
  );
}
