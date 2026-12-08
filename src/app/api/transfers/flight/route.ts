import { NextRequest, NextResponse } from "next/server";
import { lookupFlight } from "@/lib/winteride";
import { knownLegs, pickKnown } from "@/lib/known-flight-time";
import { createServerClient } from "@/lib/supabase-server";
import { zonedMs } from "@/lib/flight-checkin";

/* A flight's time for the transfers form (read-only): GET ?flight_no&date&direction&airport_code.
   Answers { found, time } in Europe/Paris time, or { found: false }. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const flight_no = (sp.get("flight_no") || "").toUpperCase().replace(/\s+/g, "");
  const date = sp.get("date") || "";
  const direction = sp.get("direction") === "departure" ? "departure" : "arrival";
  const airport_code = sp.get("airport_code") === "LYS" ? "LYS" : "GVA";
  if (!/^[A-Z0-9]{2}\d{1,4}$/.test(flight_no) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ found: false });
  try {
    const r = await lookupFlight({ flight_no, date, direction, airport_code });
    // the schema isn't documented: take the first HH:MM-looking time it gives
    const f = (r.flight ?? r) as Record<string, unknown>;
    const raw = [f.time, f.scheduled_time, f.arrival_time, f.departure_time, f.scheduled].find(v => typeof v === "string") as string | undefined;
    // a full timestamp ("2027-01-15T07:45:00.000Z") is UTC: shown in the airport's own time (Geneva and Lyon: Europe/Paris)
    const iso = raw && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw) && /(Z|[+-]\d{2}:?\d{2})$/.test(raw) ? new Date(raw) : null;
    const time = iso && !isNaN(iso.getTime())
      ? new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hour12: false }).format(iso)
      : raw?.match(/(\d{2}):(\d{2})/)?.[0] ?? null;
    const found = f.found !== false && !!time;
    if (!found) {
      const k = await fromOrders();
      if (k) return k;
    }
    // full=1: the whole public flight record (airline, both airports and times), for the admin's flight form
    if (sp.get("full") === "1") return NextResponse.json({ found, time: found ? time : null, flight: f });
    return NextResponse.json({ found, time: found ? time : null }, { headers: { "Cache-Control": "public, s-maxage=3600" } });
  } catch {
    return (await fromOrders()) ?? NextResponse.json({ found: false });
  }

  /** Winteride doesn't know it: the same weekly flight in our own orders (lib/known-flight-time) */
  async function fromOrders() {
    const { data } = await createServerClient().from("orders").select("ops").not("ops->x_flight", "is", null).limit(2000);
    const k = pickKnown(knownLegs((data ?? []).map(r => (r.ops as { x_flight?: unknown } | null)?.x_flight), direction), flight_no, date, airport_code);
    if (!k) return null;
    // the admin's flight form reads a full timestamp, on the asked date
    const flight = { found: true, source: "our_orders", seen_on: k.date, flight_no, airport_code, direction, time: new Date(zonedMs(date, k.time, "Europe/Paris")).toISOString() };
    return sp.get("full") === "1" ? NextResponse.json({ found: true, time: k.time, flight }) : NextResponse.json({ found: true, time: k.time, source: "our_orders" });
  }
}
