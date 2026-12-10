"use client";
import { useEffect, useMemo, useState } from "react";

/*
 * Live price breakdown in the quote builder, BEFORE the quote is made (Idan, 10.12.2026): what each
 * part costs, the total and per person, so the seller knows the deal at a glance. Same sources and
 * rules as the quote engine (n8n "מנוע הצעות מחיר"): ski pass from /api/ski-passes (1-5 days = daily
 * rate × days), equipment = lib/pricing equipCost, transfer = /api/transfers/options (the best
 * option, both legs), flight = /api/flight-price (+ the group surcharge from 3 tickets) and €120
 * luggage per traveller. The engine's numbers are the final ones; this is the preview.
 */
type Pass = { id: string; type: string; area: string; duration_days: number; price: number; available?: boolean };
type Flight = { price: number | null; nonstop?: boolean; airline?: string; departTime?: string; arriveTime?: string; groupFrom?: number; groupExtra?: number; error?: string };
export type PreviewOpts = {
  checkin: string; checkout: string; nights: number; guests: number; aptTotal: number; myCut: number;
  skipass: boolean; threeValleys: boolean; skiDays: number; equipment: boolean;
  transfer: boolean; outAirport: string; transferTotal: number; flights: boolean; flightAirport: string;
};

const eur = (n: number) => `€${Math.round(n).toLocaleString("en-US")}`;
const equipCost = (d: number) => (d <= 0 ? 0 : d <= 6 ? Math.min(30 * d, 120) : 120 + 20 * (d - 6));
const LUGGAGE = 120;
const AIRPORT: Record<string, string> = { GVA: "ז׳נבה", LYS: "ליון" };

let passCache: Pass[] | null = null;

export default function QuotePreview(o: PreviewOpts) {
  const days = o.skiDays > 0 ? o.skiDays : Math.max(o.nights - 1, 0);
  const [passes, setPasses] = useState<Pass[] | null>(passCache);
  useEffect(() => {
    if (passCache) return;
    fetch("/api/ski-passes").then(r => r.json()).then(j => { passCache = Array.isArray(j) ? j : []; setPasses(passCache); }).catch(() => setPasses([]));
  }, []);

  // flight: one airport at a time, like the engine (parallel checks give wrong answers)
  const fKey = o.flights && o.checkin && o.checkout ? `${o.checkin}|${o.checkout}|${o.flightAirport}` : "";
  const [fl, setFl] = useState<{ key: string; state: "busy" | "done"; best: (Flight & { dest: string }) | null; none: boolean } | null>(null);
  useEffect(() => {
    if (!fKey) return;
    let off = false;
    (async () => {
      setFl({ key: fKey, state: "busy", best: null, none: false });
      const dests = o.flightAirport ? [o.flightAirport] : ["LYS", "GVA"];
      const found: (Flight & { dest: string })[] = [];
      let failed = false;
      for (const d of dests) {
        try {
          const r: Flight = await fetch(`/api/flight-price?origin=TLV&dest=${d}&checkin=${o.checkin}&checkout=${o.checkout}`).then(x => x.json());
          if (r && !r.error && r.nonstop === true && typeof r.price === "number") found.push({ ...r, dest: d });
          else if (!(r && !r.error && r.nonstop === false && typeof r.price === "number")) failed = true;
        } catch { failed = true; }
        if (off) return;
      }
      const best = found.sort((a, b) => (a.price ?? 0) - (b.price ?? 0))[0] ?? null;
      if (!off) setFl({ key: fKey, state: "done", best, none: !best && !failed });
    })();
    return () => { off = true; };
  }, [fKey, o.checkin, o.checkout, o.flightAirport]);
  const flight = fl?.key === fKey ? fl : null;

  // transfer: to the flight's airport when there is one
  const tAirport = (flight?.best?.dest) || o.outAirport || "GVA";
  const tKey = o.transfer && !o.transferTotal && o.checkin && o.checkout ? `${tAirport}|${o.checkin}|${o.checkout}|${o.guests}|${o.equipment}` : "";
  const [tr, setTr] = useState<{ key: string; price: number | null; name: string; busy: boolean } | null>(null);
  useEffect(() => {
    if (!tKey) return;
    let off = false;
    fetch("/api/transfers/options?shape=legacy", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ airport: tAirport, outDate: o.checkin, retDate: o.checkout, pax: o.guests, luggage: o.guests, ski: o.equipment ? 0 : o.guests }),
    }).then(r => r.json()).then(j => {
      const p = Array.isArray(j?.private) && j.private[0] ? j.private[0] : null;
      if (!off) setTr({ key: tKey, price: p ? p.price_cents / 100 : null, name: p?.class || "", busy: false });
    }).catch(() => { if (!off) setTr({ key: tKey, price: null, name: "", busy: false }); });
    return () => { off = true; };
  }, [tKey, tAirport, o.checkin, o.checkout, o.guests, o.equipment]);
  const transfer = tr?.key === tKey ? tr : null;

  const pass = useMemo(() => {
    if (!o.skipass || !passes || days <= 0) return null;
    const area = o.threeValleys ? "trois_vallees" : "val_thorens";
    const opts = passes.filter(p => p && p.available !== false && p.type === "adult" && p.area === area && Number(p.price) > 0).sort((a, b) => a.duration_days - b.duration_days);
    let unit: number | null = null;
    const exact = opts.find(p => p.duration_days === days);
    const day = opts.find(p => p.duration_days === 1);
    if (exact) unit = Number(exact.price);
    else if (day && days <= 5) unit = Math.round(Number(day.price) * days * 100) / 100;
    else {
      const p = opts.find(x => x.duration_days >= days) ?? opts[opts.length - 1];
      if (p) unit = days > p.duration_days ? Math.round((Number(p.price) / p.duration_days) * days) : Number(p.price);
    }
    return unit == null ? null : { unit, total: unit * o.guests };
  }, [o.skipass, o.threeValleys, passes, days, o.guests]);

  const g = o.guests;
  const equipUnit = o.equipment ? equipCost(days) : 0;
  const fUnit = flight?.best?.price != null ? flight.best.price + (g >= (flight.best.groupFrom ?? 3) ? (flight.best.groupExtra ?? 35) : 0) : null;
  const tPrice = o.transfer ? (o.transferTotal > 0 ? o.transferTotal : transfer?.price ?? null) : 0;

  type Line = { label: string; note?: string; total: number | null; wait?: boolean; warn?: string };
  const lines: Line[] = [{ label: "לינה", note: `${o.nights} לילות`, total: o.aptTotal }];
  if (o.skipass) lines.push({ label: `סקי פס ${o.threeValleys ? "3 עמקים" : "ואל טורנס"}`, note: pass ? `${days} ימים · ${eur(pass.unit)} לאדם` : `${days} ימים`, total: pass?.total ?? null, wait: !passes });
  if (o.equipment) lines.push({ label: "ציוד סקי", note: `${days} ימים · ${eur(equipUnit)} לאדם`, total: equipUnit * g });
  if (o.transfer) lines.push({ label: `הסעה ${AIRPORT[tAirport] || ""}`, note: o.transferTotal > 0 ? "מחיר שהוקלד" : transfer?.name ? `${transfer.name}, הלוך-חזור` : "הלוך-חזור", total: tPrice, wait: !o.transferTotal && (!transfer || transfer.busy), warn: !o.transferTotal && transfer && !transfer.busy && transfer.price == null ? "לא הצלחתי לתמחר, ייכתב בהצעה 'לבירור'" : undefined });
  if (o.flights) {
    if (!flight || flight.state === "busy") lines.push({ label: "טיסה ישירה", note: "בודק טיסות… (עד דקה)", total: null, wait: true });
    else if (flight.best && fUnit != null) {
      const b = flight.best;
      lines.push({ label: `טיסה ישירה ${AIRPORT[b.dest] || b.dest}`, note: `${b.airline || ""} ${b.departTime ? `יציאה ${b.departTime}` : ""} · ${eur(fUnit)} לאדם${g >= (b.groupFrom ?? 3) ? " (משוער לקבוצה)" : ""}`.trim(), total: fUnit * g });
      lines.push({ label: "כבודה", note: `${eur(LUGGAGE)} לאדם`, total: LUGGAGE * g });
    } else lines.push({ label: "טיסה ישירה", total: null, warn: flight.none ? "אין טיסה ישירה בתאריכים האלה" : "לא הצלחתי לבדוק טיסה כרגע, ההצעה תצא בלי טיסה" });
  }
  const known = lines.reduce((s, l) => s + (l.total ?? 0), 0);
  const pending = lines.some(l => l.wait);

  return (
    <div className="border-t border-gray-100 pt-4">
      <b className="text-gray-900 text-sm">כמה זה יוצא ללקוח</b>
      <ul className="mt-2 flex flex-col gap-1.5 text-sm">
        {lines.map((l, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span className="min-w-0"><span className="text-gray-800">{l.label}</span>{l.note && <span className="block text-[11px] text-gray-500">{l.note}</span>}{l.warn && <span className="block text-[11px] text-amber-600 font-bold">{l.warn}</span>}</span>
            <span className="font-bold tabular-nums shrink-0">{l.wait ? <span className="text-gray-400 font-normal">…</span> : l.total == null ? "—" : eur(l.total)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-xl bg-gray-900 text-white px-4 py-3">
        <div className="flex justify-between items-baseline"><span className="text-sm">סה״כ{pending ? " (עוד בודק)" : ""}</span><b className="text-xl tabular-nums">{eur(known)}</b></div>
        {g > 1 && <div className="flex justify-between text-sm text-white/80 mt-0.5"><span>לאדם ({g})</span><b className="tabular-nums">{eur(known / g)}</b></div>}
      </div>
      {o.myCut > 0 && <div className="mt-2 text-sm flex justify-between"><span>הרווח שלך מהלינה</span><b className="text-emerald-700 tabular-nums">{eur(o.myCut)}</b></div>}
      <p className="text-[11px] text-gray-400 mt-2">מחירים חיים לפי האתר. המחיר הסופי הוא מה שיופיע בהצעה.</p>
    </div>
  );
}
