"use client";
import { useEffect, useState } from "react";
import { AIRPORT_CITY, type DirectFlight, type ReturnLeg } from "@/lib/flight-format";
import { MANUAL_ID } from "@/lib/manual-flight";
export { AIRPORT_CITY, time24, type DirectFlight, type ReturnLeg, type FlightAirport } from "@/lib/flight-format";

export type FlightPriceState = {
  price: number | null;
  nonstop: boolean;
  url: string | null;
  airline: string | null;
  /** the outbound flight, as Google Flights shows it ("6:15 AM", "1:05 AM+1") */
  departTime: string | null;
  arriveTime: string | null;
  loading: boolean;
  /** the check itself failed (not "no flight found") */
  failed: boolean;
};

const EMPTY: FlightPriceState = { price: null, nonstop: false, url: null, airline: null, departTime: null, arriveTime: null, loading: false, failed: false };
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/**
 * The cheapest round trip from Google Flights for the dates: the cheapest
 * nonstop one when there is one (then `nonstop` is true), else the cheapest
 * with stops. See /api/flight-price.
 */
export function useFlightPrice(origin: string, dest: string, checkin: string, checkout: string): FlightPriceState {
  const key = checkin && checkout ? `${origin}|${dest}|${checkin}|${checkout}` : "";
  const [result, setResult] = useState<{ key: string; state: FlightPriceState }>({ key: "", state: EMPTY });
  // only a request that didn't reach our server is sent again. When the server says the
  // check failed, asking again at once only adds load on Google.
  const [attempt, setAttempt] = useState<{ key: string; n: number }>({ key: "", n: 0 });
  const tries = attempt.key === key ? attempt.n : 0;

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const retry = () => { if (!cancelled && tries < 1) { setTimeout(() => { if (!cancelled) setAttempt({ key, n: tries + 1 }); }, 4000); return true; } return false; };
    fetch(`/api/flight-price?origin=${origin}&dest=${dest}&checkin=${checkin}&checkout=${checkout}`)
      .then(r => r.json())
      .then(d => {
        if (cancelled) return;
        setResult({ key, state: {
          price: typeof d.price === "number" ? d.price : null,
          nonstop: !!d.nonstop,
          url: str(d.url),
          airline: str(d.airline),
          departTime: str(d.departTime),
          arriveTime: str(d.arriveTime),
          loading: false,
          failed: typeof d.price !== "number" && !!d.error,
        } });
      })
      .catch(() => { if (!cancelled && !retry()) setResult({ key, state: { ...EMPTY, failed: true } }); });
    return () => { cancelled = true; };
  }, [key, tries, origin, dest, checkin, checkout]);

  if (!key) return EMPTY;
  return result.key === key ? result.state : { ...EMPTY, loading: true };
}

export type DirectFlightState = {
  /** idle: no dates · loading · found · none: no direct flight on these dates · error: could not check */
  status: "idle" | "loading" | "found" | "none" | "error";
  flight: DirectFlight | null;
};

/** The flight an admin typed in, by the id in the link. "missing": no such flight for these dates. */
function useManualFlight(id: string, checkin: string, checkout: string): { status: "off" | "loading" | "found" | "missing" | "error"; flight: DirectFlight | null } {
  const key = MANUAL_ID.test(id) && checkin && checkout ? `${id}|${checkin}|${checkout}` : "";
  const [result, setResult] = useState<{ key: string; status: "found" | "missing" | "error"; flight: DirectFlight | null }>({ key: "", status: "missing", flight: null });
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    fetch(`/api/manual-flight?id=${id}&checkin=${checkin}&checkout=${checkout}`)
      .then(async r => {
        const d = r.ok ? await r.json() : null;
        if (cancelled) return;
        if (d?.flight) setResult({ key, status: "found", flight: d.flight });
        else setResult({ key, status: r.status === 404 ? "missing" : "error", flight: null });
      })
      .catch(() => { if (!cancelled) setResult({ key, status: "error", flight: null }); });
    return () => { cancelled = true; };
  }, [key, id, checkin, checkout]);
  if (!key) return { status: "off", flight: null };
  return result.key === key ? result : { status: "loading", flight: null };
}

/**
 * A flight is only ever offered when it is direct both ways, at its real
 * price. The first airport with a direct flight is shown at once; if the other
 * one later has a cheaper direct flight, the offer moves to it. A flight an admin
 * typed in (manualId, from the link) comes instead of asking Google.
 */
export function useDirectFlight(checkin: string, checkout: string, manualId = ""): DirectFlightState {
  const manual = useManualFlight(manualId, checkin, checkout);
  const ask = manual.status === "off" || manual.status === "missing";
  const gva = useFlightPrice("TLV", "GVA", ask ? checkin : "", ask ? checkout : "");
  const lys = useFlightPrice("TLV", "LYS", ask ? checkin : "", ask ? checkout : "");
  if (!checkin || !checkout) return { status: "idle", flight: null };
  if (manual.status === "found" || manual.status === "loading" || manual.status === "error") return { status: manual.status, flight: manual.flight };
  const options = ([["GVA", gva], ["LYS", lys]] as const)
    .filter(([, s]) => s.nonstop && s.price !== null)
    .map(([airport, s]): DirectFlight => ({
      airport, city: AIRPORT_CITY[airport], price: s.price as number,
      airline: s.airline, url: s.url, departTime: s.departTime, arriveTime: s.arriveTime,
    }))
    .sort((a, b) => a.price - b.price);
  // a direct flight is shown as soon as one airport has it (2.12.2026: Geneva rarely has a
  // direct flight, and checking that it doesn't took 30-40 s while Lyon's was ready)
  if (options.length) return { status: "found", flight: options[0] };
  if (gva.loading || lys.loading) return { status: "loading", flight: null };
  return { status: gva.failed || lys.failed ? "error" : "none", flight: null };
}

/**
 * The return flight behind a direct round trip (its times), read on demand:
 * it takes a while, so only once someone actually adds the flight.
 */
export function useReturnLeg(flight: DirectFlight | null, checkin: string, checkout: string, enabled: boolean): { leg: ReturnLeg | null; loading: boolean } {
  const airport = flight?.airport ?? "";
  const typed = flight?.manual?.ret ?? null;
  const key = enabled && !typed && airport && checkin && checkout ? `${airport}|${checkin}|${checkout}` : "";
  const [result, setResult] = useState<{ key: string; leg: ReturnLeg | null }>({ key: "", leg: null });

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    fetch(`/api/flight-return?origin=TLV&dest=${airport}&checkin=${checkin}&checkout=${checkout}`)
      .then(r => r.json())
      .then(d => {
        if (cancelled) return;
        const r = d && d.ok && d.return ? d.return : null;
        setResult({ key, leg: r ? { departTime: str(r.departTime), arriveTime: str(r.arriveTime), airline: str(r.airline), no: str(r.no), outNo: str(d.outbound?.no) } : null });
      })
      .catch(() => { if (!cancelled) setResult({ key, leg: null }); });
    return () => { cancelled = true; };
  }, [key, airport, checkin, checkout]);

  if (typed) return { leg: typed, loading: false };
  if (!key) return { leg: null, loading: false };
  return result.key === key ? { leg: result.leg, loading: false } : { leg: null, loading: true };
}
