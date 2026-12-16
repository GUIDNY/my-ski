import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { getAirbnbCalendar } from "@/lib/airbnb-calendar";

/*
 * Open nights in our apartments for the next days (default 14), for the daily "hot dates" post
 * that the WAHA number (Shmuel) sends to the sellers' group (Idan, 16.12.2026: fill the next two
 * weeks). Prices are the site's (Airbnb's minus the commission, cleaning added once), so a seller
 * can quote them. Read only.
 * Auth: Bearer CRON_SECRET (the WAHA server). GET ?days=14
 */
export const dynamic = "force-dynamic";

const fmt = (iso: string) => { const [, m, d] = iso.split("-"); return `${Number(d)}.${Number(m)}`; };
const plus = (iso: string, n: number) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const idx = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
const parisToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET || "";
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ ok: false }, { status: 401 });
  const days = Math.min(45, Math.max(3, Number(req.nextUrl.searchParams.get("days")) || 14));
  const cal = await getAirbnbCalendar();
  if (!cal) return NextResponse.json({ ok: false, error: "calendar unavailable" }, { status: 502 });

  const today = parisToday();
  const db = createServerClient();
  const { data: apts } = await db.from("apartments").select("id, name, max_guests").in("id", cal.listings.map(l => l.apartmentId));
  const info = new Map((apts ?? []).map(a => [a.id, { name: String(a.name ?? "").trim(), guests: Number(a.max_guests) || null }]));
  const keep = 1 - cal.commission;

  type Run = { apartment: string; guests: number | null; checkin: string; checkout: string; nights: number; total: number; nightly: number[] };
  const runs: Run[] = [];
  const seen = new Set<string>();
  for (const l of cal.listings) {
    const a = info.get(l.apartmentId);
    if (!a || seen.has(l.apartmentId)) continue;
    seen.add(l.apartmentId);
    const closed = new Set(l.closed);
    const first = idx(cal.start, today);
    let cur: number[] = [], startI = -1;
    const flush = (endI: number) => {
      // 2 nights or more (shorter gaps are hard to sell); the gap job lowers min stay to fit
      if (cur.length >= 2) {
        const nightly = cur.map(p => Math.round(p * keep));
        runs.push({
          apartment: a.name, guests: a.guests, checkin: plus(cal.start, startI), checkout: plus(cal.start, endI), nights: cur.length,
          total: nightly.reduce((s, x) => s + x, 0) + Math.round(l.cleaning * keep), nightly,
        });
      }
      cur = []; startI = -1;
    };
    for (let i = first; i < first + days; i++) {
      const p = i >= 0 && i < l.prices.length ? l.prices[i] : 0;
      if (!closed.has(i) && p > 0) { if (startI < 0) startI = i; cur.push(p); }
      else if (startI >= 0) flush(i);
    }
    if (startI >= 0) flush(first + days);
  }
  runs.sort((x, y) => x.checkin.localeCompare(y.checkin) || x.total - y.total);

  const nights = runs.reduce((s, r) => s + r.nights, 0);
  const lines = runs.map(r => `• ${r.apartment}${r.guests ? ` (עד ${r.guests})` : ""}: ${fmt(r.checkin)}–${fmt(r.checkout)}, ${r.nights} לילות, €${r.total.toLocaleString("en-US")} לכל הדירה`);
  const text = runs.length
    ? `🔥 *לילות פנויים בשבועיים הקרובים* (${nights} לילות)\nמחיר אתר לכל הדירה, כולל ניקיון. אפשר גם רק חלק מהלילות.\n\n${lines.join("\n")}\n\nהצעה מהירה: skisharebook.com/seller/quote-builder`
    : "";
  return NextResponse.json({ ok: true, from: today, days, nights, runs, text }, { headers: { "Cache-Control": "no-store" } });
}
