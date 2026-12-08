// A link to Cool Runnings' own quote page (coolrunnings.eu), filled with a
// trip, to compare their price with Winteride's. It only builds the link a
// person opens: their prices are not fetched from here. Their booking system
// answers only its own website, and we have no agreement with them.

import { hasOut, hasRet, type TransferDraft, type TransferLeg } from "./order-transfer";

const SITE = "https://www.coolrunnings.eu/make-booking#/search?q=";
/** place ids on their quote form (read from the form itself, 8.12.2026) */
const PLACE = { GVA: 1238, LYS: 1240, VT: 1237 } as const;

/** "" when the trip is not full enough for a price (airport, date and time of each way) */
export function coolRunningsUrl(d: TransferDraft): string {
  const ways: ["out" | "ret", TransferLeg][] = [...(hasOut(d) ? [["out", d.out] as ["out", TransferLeg]] : []), ...(hasRet(d) ? [["ret", d.ret] as ["ret", TransferLeg]] : [])];
  if (!d.pax || ways.some(([, l]) => !(l.airport && l.date && l.time))) return "";
  const Journeys = ways.map(([way, l]) => {
    const airport = PLACE[l.airport as "GVA" | "LYS"];
    return { FromId: way === "out" ? airport : PLACE.VT, ToId: way === "out" ? PLACE.VT : airport, DateTime: `${l.date} ${l.time}`, Adults: d.pax, Children: 0 };
  });
  return SITE + encodeURIComponent(JSON.stringify({ Journeys, Booking: { PromoCode: null }, IsReturn: Journeys.length > 1 }));
}
