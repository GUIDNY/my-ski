import { cleanFlight } from "./flight-checkin";
import { orderLang, portalUrl } from "./order-lang";
import { createServerClient } from "./supabase-server";

/** An order's flight for the WhatsApp buttons (/go/flight, /go/code); the same details as in the personal area */
export async function flightByCode(raw: string) {
  const code = String(raw || "").toLowerCase();
  if (!/^[a-z0-9]{4,12}$/.test(code)) return null;
  const { data: o } = await createServerClient().from("orders").select("code, status, customer_name, customer_phone, ops").eq("code", code).maybeSingle();
  if (!o || !["approved", "hold"].includes(String(o.status))) return null;
  return { flight: cleanFlight((o.ops as { x_flight?: unknown } | null)?.x_flight), en: orderLang(o) === "en", portal: portalUrl("https://skisharebook.com", o) };
}
