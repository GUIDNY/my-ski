// Server-only client for the Winteride Partner API (transfer pricing + bookings).
// Never import this from a "use client" component — it holds a live API key
// that creates real, billable bookings once POST /bookings is called.

const BASE_URL = process.env.WINTERIDE_BASE_URL ?? "https://winteride.com/api/partner/v1";

function authHeaders(): HeadersInit {
  return {
    Authorization: `Bearer ${process.env.WINTERIDE_API_KEY}`,
    "Content-Type": "application/json",
  };
}

/** status = the HTTP status Winteride answered with, null when there was no clear answer (network, timeout, not JSON) */
export class WinterideError extends Error {
  constructor(message: string, public status: number | null, public code = "") { super(message); this.name = "WinterideError"; }
}

async function winterideFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, { ...init, headers: { ...authHeaders(), ...(init?.headers ?? {}) }, signal: init?.signal ?? AbortSignal.timeout(45_000) });
  } catch {
    throw new WinterideError("Winteride did not answer", null);
  }
  const data = await res.json().catch(() => null);
  // errors are { error: "code", message } (older ones: { error: { message } })
  if (!res.ok) throw new WinterideError(data?.error?.message ?? data?.message ?? `Winteride API error (${res.status})`, res.status, typeof data?.error === "string" ? data.error : "");
  if (!data) throw new WinterideError("Winteride's answer could not be read", null);
  return data as T;
}

export type WinterideVehicleQuote = {
  class: string;
  vehicle_class_id: string;
  max_pax: number;
  max_luggage: number;
  on_request: boolean;
  price_cents: number;
  currency: string;
};

export type WinterideQuote = {
  in_season: boolean;
  flight: { flight_no: string | null; found: boolean; time: string | null };
  travel: { drive_minutes: number; km: number };
  private: WinterideVehicleQuote[];
  shared: { available: boolean; reason?: string; price_cents?: number; currency?: string; seats_remaining?: number; on_request?: boolean } | null;
  supplements: { id: string; name: string; price_cents: number }[];
};

export type QuoteParams = {
  airport_code: string;
  resort_slug: string;
  date: string; // YYYY-MM-DD
  pax: number;
  out_direction: "arrival" | "departure";
  flight_no?: string;
  luggage?: number;
  ski?: number;
};

// Pricing only — does NOT create a booking or charge anything. The partner API
// reads the leg as `direction` (arrival = airport → resort); out_direction is
// sent too, as before. A flight number also prices a shared seat.
export function getQuote(params: QuoteParams) {
  return winterideFetch<WinterideQuote>("/quotes", { method: "POST", body: JSON.stringify({ ...params, direction: params.out_direction }) });
}

/** A flight's scheduled time (Europe/Paris) for a date: lands (arrival) or takes off (departure). */
export function lookupFlight(p: { flight_no: string; date: string; direction: "arrival" | "departure"; airport_code: string }) {
  const q = new URLSearchParams(p).toString();
  return winterideFetch<Record<string, unknown>>(`/flights/lookup?${q}`);
}

export type WinterideBooking = {
  ref: string;
  booking_id: string;
  paid_by: string;
  price_total_cents: number;
  status: string;
  allocation?: unknown;
};

export type CreateBookingParams = QuoteParams & {
  chosen_class?: string; // vehicle_class_id from the quote the customer picked (not for a shared seat)
  customer: { name: string; phone?: string; email?: string };
  luggage?: number;
  ski?: number;
  supplements?: string[]; // supplement ids from the quote's `supplements` list
  service_type?: "private" | "shared";
};

// Creates a REAL, billable, confirmed booking on the partner account. Only
// call this after a human (admin) has approved the request — never from a
// public-facing route.
export function createBooking(params: CreateBookingParams) {
  return winterideFetch<WinterideBooking>("/bookings", { method: "POST", body: JSON.stringify(params) });
}

export function cancelBooking(ref: string) {
  return winterideFetch<{ status: string }>(`/bookings/${ref}/cancel`, { method: "POST", body: JSON.stringify({}) });
}

/** A price for a whole trip, one way or both (see lib/order-transfer). Read-only. */
export function quoteTrip(trip: Record<string, unknown>) {
  return winterideFetch<WinterideQuote>("/quotes", { method: "POST", body: JSON.stringify(trip) });
}

/** Books a whole trip. REAL and billable: only after an admin confirmed it, see createBooking. */
export function bookTrip(booking: Record<string, unknown>) {
  return winterideFetch<WinterideBooking>("/bookings", { method: "POST", body: JSON.stringify(booking) });
}
