import type { Metadata } from "next";
import { redirect } from "next/navigation";
import CopyFlightCode from "@/components/CopyFlightCode";
import { airlineName, checkinUrl } from "@/lib/flight-checkin";
import { flightByCode } from "@/lib/flight-link";

/** The WhatsApp button "להעתקת הקוד": the airline's booking code, one tap to copy, then the airline's site */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "קוד ההזמנה לטיסה", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function FlightCodePage({ params }: { params: Promise<{ code: string }> }) {
  const o = await flightByCode((await params).code);
  if (!o?.flight?.pnr) redirect(o?.portal || "/my");
  return <CopyFlightCode pnr={o.flight.pnr} url={checkinUrl(o.flight)} airline={airlineName(o.flight)} portal={o.portal} en={o.en} />;
}
