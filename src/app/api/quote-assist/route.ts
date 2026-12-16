import { NextRequest, NextResponse } from "next/server";
import { sellerAccess } from "@/lib/api-auth";
import { createServerClient } from "@/lib/supabase-server";
import { getAirbnbCalendar } from "@/lib/airbnb-calendar";

/*
 * AI helper for the quote builder (Idan, 16.12.2026): paste a customer's message (or write what
 * they want in a few words) and get the quote builder's fields back: dates, people, ski pass,
 * equipment, transfer, flights, name and language, plus what is still missing to ask the customer.
 * For admins and sellers. Reads text only; nothing is saved or sent.
 */
export const maxDuration = 60;

const GEMINI = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;

const iso = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const bool = (v: unknown) => (typeof v === "boolean" ? v : null);

export async function POST(req: NextRequest) {
  const access = await sellerAccess(req);
  if (access instanceof NextResponse) return access;
  if (!process.env.GEMINI_API_KEY) return NextResponse.json({ ok: false, error: "AI is not configured" }, { status: 500 });
  const b = await req.json().catch(() => ({}));
  if (b.action === "scan") return scan(b);
  const text = String(b.text ?? "").trim().slice(0, 6000);
  if (text.length < 3) return NextResponse.json({ ok: false, error: "empty" }, { status: 400 });

  const today = new Date().toISOString().slice(0, 10);
  const prompt = `Today is ${today}. You help a salesperson at SkiShare, a company selling ski holidays in Val Thorens, France (apartments, ski pass, airport transfer, ski equipment, direct flights from Tel Aviv to Geneva or Lyon). Below is a customer's message (Hebrew, English or French), or the salesperson's short note on what the customer wants. Read it and return ONLY valid JSON:
{
 "checkin": "YYYY-MM-DD" or null,
 "checkout": "YYYY-MM-DD" or null,
 "datesGuessed": true if you had to pick dates from a vague description, else false,
 "guests": number or null,
 "skipass": true/false/null (true unless they say they don't ski or don't want a pass),
 "threeValleys": true/false/null (true if they mention 3 Vallées / שלושת העמקים, false if only Val Thorens),
 "skiDays": number or null (only if they say how many ski days),
 "equipment": true/false/null (false if they have their own equipment or say no),
 "transfer": true/false/null (false if they say they rent a car or arrange it themselves),
 "flights": true/false/null (false if they already have flights or will book them; true if they ask for flights),
 "airport": "GVA" or "LYS" or null,
 "clientName": string or null,
 "lang": "he" or "en" (en if the message is not in Hebrew),
 "summary": one short Hebrew sentence: what the customer wants,
 "missing": array of short Hebrew questions to ask the customer about what is still unknown and matters for the price (dates, number of people, ages of children, flights...), at most 3,
 "flexible": null, or when the customer gives a period instead of exact dates (e.g. "any time until March", "sometime in February"): {"from": "YYYY-MM-DD", "to": "YYYY-MM-DD" (last possible check-out), "nights": number of nights they want (default 7)},
 "guestsOptions": array of group sizes to look at when they give alternatives (e.g. "a couple or 4" -> [2,4]), else [],
 "noSaturday": true if they keep Shabbat / won't travel or check in/out on Saturday, else false,
 "noBunkBeds": true if they don't want bunk beds, else false,
 "cheapest": true if price matters most / they ask for the cheapest, else false,
 "notes": array of short Hebrew notes about special wishes (budget, no Saturday travel, ski-in/ski-out, spa, separate beds, kosher...), at most 4
}
Dates: Hebrew style is day.month ("17-21.1" is 17 to 21 January). If no year, take the next time those dates come after today. If only a fairly specific vague period is given ("a week in mid January"), pick 7 nights that fit and set datesGuessed true. If the period is wide (a month or more, "any time until March", "whenever it is cheapest"), leave checkin/checkout null and fill "flexible" instead. Never start before tomorrow. If the check-out is not given but the number of nights is, compute it.

The message:
"""
${text}
"""`;

  try {
    const res = await fetch(GEMINI("gemini-2.5-flash"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.1, thinkingConfig: { thinkingBudget: 0 } },
      }),
      signal: AbortSignal.timeout(45_000),
    });
    const j = await res.json().catch(() => null);
    const raw = String(j?.candidates?.[0]?.content?.parts?.[0]?.text ?? "").replace(/```json|```/g, "").trim();
    let p: Record<string, unknown> = {};
    try { p = JSON.parse(raw); } catch { return NextResponse.json({ ok: false, error: "לא הצלחתי להבין את ההודעה, נסה לנסח אחרת" }, { status: 502 }); }
    let checkin = iso(p.checkin), checkout = iso(p.checkout);
    if (checkin && checkout && checkout <= checkin) checkout = null;
    if (checkin && checkin < today) checkin = checkout = null;
    const guests = Number(p.guests);
    const strs = (v: unknown, n: number) => (Array.isArray(v) ? v.filter(x => typeof x === "string" && x.trim()).slice(0, n) as string[] : []);
    return NextResponse.json({
      ok: true,
      checkin, checkout,
      datesGuessed: p.datesGuessed === true,
      guests: guests > 0 && guests <= 40 ? Math.round(guests) : null,
      skipass: bool(p.skipass), threeValleys: bool(p.threeValleys),
      skiDays: Number(p.skiDays) > 0 && Number(p.skiDays) <= 8 ? Math.round(Number(p.skiDays)) : null,
      equipment: bool(p.equipment), transfer: bool(p.transfer), flights: bool(p.flights),
      airport: p.airport === "GVA" || p.airport === "LYS" ? p.airport : null,
      clientName: typeof p.clientName === "string" && p.clientName.trim() ? p.clientName.trim().slice(0, 60) : null,
      lang: p.lang === "en" ? "en" : "he",
      summary: typeof p.summary === "string" ? p.summary.slice(0, 300) : "",
      missing: strs(p.missing, 3),
      notes: strs(p.notes, 4),
      flexible: flex(p.flexible, today),
      guestsOptions: (Array.isArray(p.guestsOptions) ? p.guestsOptions : []).map(Number).filter(n => n > 0 && n <= 40).slice(0, 3),
      noSaturday: p.noSaturday === true, noBunkBeds: p.noBunkBeds === true, cheapest: p.cheapest === true,
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "AI did not answer" }, { status: 504 });
  }
}

function flex(v: unknown, today: string): { from: string; to: string; nights: number } | null {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  let from = iso(o.from) || today;
  const to = iso(o.to);
  if (!to) return null;
  if (from <= today) from = plus(today, 1);
  const nights = Math.min(14, Math.max(2, Math.round(Number(o.nights) || 7)));
  return to > from ? { from, to, nights } : null;
}

const plus = (d: string, n: number) => { const [y, m, dd] = d.split("-").map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };
const gap = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
const isSat = (d: string) => new Date(d + "T12:00:00Z").getUTCDay() === 6;
const BUNK = /קומותי|bunk|superpos/i;

/*
 * Flexible dates (Idan, 16.12.2026: "any time until March, cheapest, a couple or 4, no bunk beds,
 * Shabbat"): scan the whole period and return the cheapest stays. Our apartments from the Airbnb
 * calendar (the site's price: Airbnb's minus the commission, cleaning once, as the quote page shows),
 * any check-in day; agency apartments Saturday to Saturday from their weekly price (not when the
 * customer won't travel on Saturday). Lodging only; the builder adds the rest.
 */
async function scan(b: Record<string, unknown>) {
  const from = iso(b.from), to = iso(b.to);
  const guests = Math.min(40, Math.max(1, Math.round(Number(b.guests) || 2)));
  const nights = Math.min(14, Math.max(2, Math.round(Number(b.nights) || 7)));
  const noSat = b.noSaturday === true, noBunk = b.noBunkBeds === true;
  if (!from || !to || gap(from, to) < nights) return NextResponse.json({ ok: false, error: "bad period" }, { status: 400 });
  const db = createServerClient();
  const [cal, aptsRes] = await Promise.all([
    getAirbnbCalendar(),
    db.from("apartments").select("id, name, max_guests, source, description, available_weeks").eq("available", true),
  ]);
  const apts = aptsRes.data ?? [];
  type Opt = { apartmentId: string; name: string; maxGuests: number; checkin: string; checkout: string; nights: number; total: number; perPerson: number; agency: boolean };
  const all: Opt[] = [];
  const fits = (a: { max_guests: unknown; description: unknown }) =>
    (Number(a.max_guests) || 0) >= guests && !(noBunk && BUNK.test(String(a.description ?? "")));

  if (cal) {
    const keep = 1 - cal.commission;
    const byId = new Map(apts.map(a => [a.id, a]));
    const seen = new Set<string>();
    for (const l of cal.listings) {
      const a = byId.get(l.apartmentId);
      if (!a || seen.has(l.apartmentId) || !fits(a)) continue;
      seen.add(l.apartmentId);
      const closed = new Set(l.closed);
      const first = Math.max(0, gap(cal.start, from)), last = gap(cal.start, to) - nights; // last check-in index
      for (let i = first; i <= last && i + nights <= l.prices.length; i++) {
        const ci = plus(cal.start, i), co = plus(cal.start, i + nights);
        if (noSat && (isSat(ci) || isSat(co))) continue;
        let sum = 0, ok = true;
        for (let k = i; k < i + nights; k++) { if (closed.has(k) || !(l.prices[k] > 0)) { ok = false; break; } sum += l.prices[k]; }
        if (!ok) continue;
        const total = Math.round(sum * keep + l.cleaning * keep);
        all.push({ apartmentId: a.id, name: String(a.name ?? "").trim(), maxGuests: Number(a.max_guests) || 0, checkin: ci, checkout: co, nights, total, perPerson: Math.round(total / guests), agency: false });
      }
    }
  }
  if (!noSat && nights >= 6 && nights <= 8) {
    for (const a of apts) {
      if (a.source !== "la_cime" || !fits(a)) continue;
      for (const w of (a.available_weeks ?? []) as { week: string; price: number }[]) {
        if (!(w.price > 0) || w.week < from || plus(w.week, 7) > to) continue;
        const total = Math.round(w.price);
        all.push({ apartmentId: a.id, name: String(a.name ?? "").trim(), maxGuests: Number(a.max_guests) || 0, checkin: w.week, checkout: plus(w.week, 7), nights: 7, total, perPerson: Math.round(total / guests), agency: true });
      }
    }
  }
  // cheapest first, at most 2 per apartment and 2 per check-in date, so the list shows real choices
  all.sort((x, y) => x.total / x.nights - y.total / y.nights);
  const out: Opt[] = [], perApt = new Map<string, number>(), perDate = new Map<string, number>();
  for (const o of all) {
    if ((perApt.get(o.apartmentId) ?? 0) >= 2 || (perDate.get(o.checkin) ?? 0) >= 2) continue;
    if (out.some(x => x.apartmentId === o.apartmentId && x.checkin < o.checkout && o.checkin < x.checkout)) continue;
    out.push(o);
    perApt.set(o.apartmentId, (perApt.get(o.apartmentId) ?? 0) + 1);
    perDate.set(o.checkin, (perDate.get(o.checkin) ?? 0) + 1);
    if (out.length >= 8) break;
  }
  return NextResponse.json({ ok: true, guests, nights, options: out, calendar: !!cal });
}
