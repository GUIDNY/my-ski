import { AIRPORT_CITY, type DirectFlight, type FlightAirport } from "./flight-format";
import { flightSell } from "./flight-margin";

/*
 * A direct flight an admin typed in. The browser and the links carry only its
 * id; the price and the times always come from the manual_flights table, and
 * only for the dates it was saved for.
 */
export const MANUAL_ID = /^[a-z0-9]{10}$/;

export type ManualFlightRow = {
  id: string; airport: FlightAirport; checkin: string; checkout: string; price_eur: number | string;
  airline: string | null; out_depart: string | null; out_arrive: string | null; ret_depart: string | null; ret_arrive: string | null;
  created_at: string;
};

/** "01:05" after a 22:00 takeoff lands the next day */
const landing = (depart: string | null, arrive: string | null) => (depart && arrive && arrive < depart ? `${arrive} (+1)` : arrive);

/** the saved flight as the site shows every direct flight, with our margin */
export function manualFlight(r: ManualFlightRow): DirectFlight {
  return {
    airport: r.airport, city: AIRPORT_CITY[r.airport], price: Number(flightSell(Number(r.price_eur))),
    airline: r.airline, url: null, departTime: r.out_depart, arriveTime: landing(r.out_depart, r.out_arrive),
    manual: {
      id: r.id, checkedAt: r.created_at,
      ret: { departTime: r.ret_depart, arriveTime: landing(r.ret_depart, r.ret_arrive), airline: r.airline },
    },
  };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** what the admin typed, checked: the values to save, or what is wrong */
export function readManualInput(b: Record<string, unknown>): { values: Pick<ManualFlightRow, "airport" | "airline" | "out_depart" | "out_arrive" | "ret_depart" | "ret_arrive"> & { price_eur: number } } | { error: string } {
  if (b.airport !== "LYS" && b.airport !== "GVA") return { error: "צריך לבחור ליון או ז'נבה" };
  const price = Number(b.price);
  if (!Number.isFinite(price) || price < 1 || price > 5000) return { error: "צריך מחיר לאדם, בין €1 ל-€5,000" };
  const t = (k: string) => String(b[k] ?? "").trim() || null;
  const times = { out_depart: t("outDepart"), out_arrive: t("outArrive"), ret_depart: t("retDepart"), ret_arrive: t("retArrive") };
  if (Object.values(times).some(v => v && !TIME.test(v))) return { error: "אחת השעות לא תקינה" };
  if (!times.out_depart !== !times.out_arrive || !times.ret_depart !== !times.ret_arrive) return { error: "בכל כיוון צריך גם המראה וגם נחיתה, או להשאיר את שתיהן ריקות" };
  return { values: { airport: b.airport, price_eur: Math.round(price), airline: String(b.airline ?? "").trim().slice(0, 60) || null, ...times } };
}
