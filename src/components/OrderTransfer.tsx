"use client";
import { useEffect, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { coolRunningsUrl } from "@/lib/coolrunnings";
import { awaitsWinteride, droppedByWinteride, hasOut, hasRet, missingForBooking, missingForQuote, type RideOption, type TransferDraft, type TransferLeg } from "@/lib/order-transfer";

/*
 * "🚐 הסעה" on an order: a transfer draft filled from the order, live
 * Winteride prices, and a real booking only after the admin confirms it
 * (api/orders/[id]/transfer).
 */

export type OrderTransferRow = {
  id: string; order_id: string | null; status: string | null; total_price: number | null;
  winteride_ref: string | null; winteride_status: string | null; vehicle_class: string | null;
};

const RIDE_HE: Record<string, string> = {
  shared: "שאטל משותף", sedan: "רכב פרטי (סדאן)", minivan: "מיניוואן", van: "ואן", "Premium minivan": "מיניוואן פרימיום", minibus: "מיניבוס", coach: "אוטובוס",
};
const rideHe = (n: string) => RIDE_HE[n] ?? n;
const eur = (cents: number) => `€${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const airportHe = (a: string) => (a === "GVA" ? "ז׳נבה" : a === "LYS" ? "ליון" : "");
const dayHe = (d: string) => d.split("-").reverse().slice(0, 2).map(Number).join(".");

/** a field's classes; a missing one is marked in amber */
const box = (filled: unknown = true) =>
  `w-full min-w-0 rounded-xl border px-3 py-2.5 text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${filled ? "border-gray-200 bg-white" : "border-amber-400 bg-amber-50"}`;

export function transferButton(t?: OrderTransferRow) {
  if (!t) return { label: "🚐 להכין הסעה", cls: "border-blue-200 text-blue-700 hover:bg-blue-50" };
  if (droppedByWinteride(t)) return { label: "⚠️ ההסעה בוטלה ב-Winteride", cls: "border-red-300 text-red-700 bg-red-50" };
  if (awaitsWinteride(t)) return { label: `🚐 מחכה לאישור Winteride · ${t.winteride_ref ?? ""}`, cls: "border-amber-300 text-amber-700 bg-amber-50" };
  if (t.status === "confirmed") return { label: `🚐 הסעה הוזמנה · ${t.winteride_ref ?? ""}`, cls: "border-emerald-300 text-emerald-700 bg-emerald-50" };
  if (t.status === "draft") return { label: "🚐 טיוטת הסעה", cls: "border-amber-300 text-amber-700 bg-amber-50" };
  return { label: "⚠️ לבדוק הסעה", cls: "border-red-300 text-red-700 bg-red-50" };
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className="block text-xs font-bold text-gray-500 mb-1">{label}</span>{children}</label>;
}

function Leg({ title, timeLabel, leg, locked, onChange }: { title: string; timeLabel: string; leg: TransferLeg; locked: boolean; onChange: (l: TransferLeg) => void }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-3.5">
      <p className="text-sm font-black text-gray-900 mb-2">{title}</p>
      <div className="grid grid-cols-2 gap-2.5">
        <Field label="שדה תעופה">
          <select disabled={locked} value={leg.airport} onChange={e => onChange({ ...leg, airport: e.target.value as TransferLeg["airport"] })} className={box(leg.airport)}>
            <option value="">לבחור</option><option value="GVA">ז׳נבה</option><option value="LYS">ליון</option>
          </select>
        </Field>
        <Field label="מספר טיסה (לא חובה)"><input disabled={locked} dir="ltr" value={leg.no} onChange={e => onChange({ ...leg, no: e.target.value })} className={box()} /></Field>
        <Field label="תאריך"><input disabled={locked} type="date" value={leg.date} onChange={e => onChange({ ...leg, date: e.target.value })} className={box(leg.date)} /></Field>
        <Field label={timeLabel}><input disabled={locked} type="time" value={leg.time} onChange={e => onChange({ ...leg, time: e.target.value })} className={box(leg.time)} /></Field>
      </div>
    </div>
  );
}

export default function OrderTransfer({ order, onClose, onSaved }: {
  order: { id: string; code: string; customer_name: string }; onClose: () => void; onSaved: () => void;
}) {
  const [d, setD] = useState<TransferDraft | null>(null);
  const [row, setRow] = useState<OrderTransferRow | null>(null);
  const [options, setOptions] = useState<RideOption[] | null>(null);
  const [busy, setBusy] = useState<"" | "quote" | "save" | "book" | "fix">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState("");
  const url = `/api/orders/${order.id}/transfer`;

  const call = async (method: string, body?: unknown) => {
    try {
      const r = await authFetch(url, { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
      return { ok: r.ok, j: await r.json().catch(() => ({ error: `שגיאה ${r.status}` })) };
    } catch {
      return { ok: false, j: { error: "אין חיבור לאתר", offline: true } };
    }
  };

  useEffect(() => {
    let live = true;
    (async () => {
      const r = await authFetch(`/api/orders/${order.id}/transfer`).catch(() => null);
      const j = await r?.json().catch(() => null);
      if (!live) return;
      if (!r?.ok || !j?.draft) { setMsg({ ok: false, text: j?.error || "ההזמנה לא נטענה" }); return; }
      setD(j.draft); setRow(j.transfer);
      if (j.transfer) return;
      // a flight number without its time or airport: ask for the real one (nothing is guessed)
      const find = async (leg: TransferLeg, direction: "arrival" | "departure") => {
        if (!leg.no || !leg.date || (leg.time && leg.airport)) return null;
        for (const ap of leg.airport ? [leg.airport] : (["GVA", "LYS"] as const)) {
          const q = new URLSearchParams({ flight_no: leg.no, date: leg.date, airport_code: ap, direction });
          const f = await fetch(`/api/transfers/flight?${q}`).then(x => x.json()).catch(() => null);
          if (f?.found && f.time) return { airport: ap, time: String(f.time) };
        }
        return null;
      };
      const [o, b] = await Promise.all([find(j.draft.out, "arrival"), find(j.draft.ret, "departure")]);
      if (live && (o || b)) setD(p => p && ({
        ...p,
        out: o ? { ...p.out, airport: p.out.airport || o.airport, time: p.out.time || o.time } : p.out,
        ret: b ? { ...p.ret, airport: p.ret.airport || b.airport, time: p.ret.time || b.time } : p.ret,
      }));
    })();
    return () => { live = false; };
  }, [order.id]);

  const status = row?.status ?? null;
  const locked = !!busy || (status !== null && status !== "draft");
  const needsCheck = status === "check" || status === "booking";
  /** a change of the trip makes the picked ride and its price old */
  const trip = (patch: Partial<TransferDraft>) => { setOptions(null); setMsg(null); setD(p => p && ({ ...p, ...patch, option: "", optionName: "", priceCents: 0, onRequest: false })); };
  const person = (patch: Partial<TransferDraft>) => setD(p => p && ({ ...p, ...patch }));

  const quote = async () => {
    if (!d) return;
    setBusy("quote"); setMsg(null);
    const { ok, j } = await call("POST", { action: "quote", draft: d });
    setBusy("");
    if (!ok) { setOptions(null); setMsg({ ok: false, text: j.error }); return; }
    setOptions(j.options);
    if (!j.options.length) setMsg({ ok: false, text: "אין רכב שמתאים למספר האנשים והתיקים" });
  };

  const save = async () => {
    if (!d) return false;
    const { ok, j } = await call("PUT", { draft: d });
    if (!ok) { setMsg({ ok: false, text: `לא נשמר: ${j.error}` }); return false; }
    setRow(j.transfer); setD(j.draft); onSaved();
    return true;
  };
  const saveClick = async () => {
    setBusy("save"); setMsg(null);
    if (await save()) setMsg({ ok: true, text: "הטיוטה נשמרה באתר. עוד לא הוזמן כלום ב-Winteride." });
    setBusy("");
  };

  const book = async () => {
    if (!d || missingForBooking(d).length) return;
    const lines = [
      `להזמין הסעה אמיתית ב-Winteride ל-${d.name}?`, "",
      hasOut(d) ? `הלוך: ${airportHe(d.out.airport)}, ${dayHe(d.out.date)}, נחיתה ${d.out.time}` : "",
      hasRet(d) ? `חזור: ${airportHe(d.ret.airport)}, ${dayHe(d.ret.date)}, המראה ${d.ret.time}` : "",
      `${rideHe(d.optionName)} · ${d.pax} נוסעים · סה״כ ${eur(d.priceCents)}`,
      d.onRequest ? "ההזמנה תחכה לאישור של Winteride." : "",
      "", "זו הזמנה מחייבת, והיא עשויה להיות מחויבת במסגרת האשראי של SkiShare.",
    ];
    if (!confirm(lines.filter((l, i) => l || i === 1 || i === lines.length - 2).join("\n"))) return;
    setBusy("book"); setMsg(null);
    if (!(await save())) { setBusy(""); return; }
    const { ok, j } = await call("POST", { action: "book", priceCents: d.priceCents });
    setBusy("");
    if (ok) {
      setRow(j.transfer);
      const b = j.booking ?? {};
      const other = b.price_total_cents && b.price_total_cents !== d.priceCents ? ` ⚠️ המחיר שחזר (${eur(b.price_total_cents)}) שונה ממה שאישרת.` : "";
      setMsg({ ok: !j.warning && !other, text: j.warning || `ההזמנה נוצרה: ${b.ref}${b.status ? ` (${b.status})` : ""}.${other}` });
    } else {
      if (j.draft) setD(j.draft);
      if (j.options) setOptions(j.options);
      // no clear answer reached this screen: show what the site saved
      if (j.check || j.offline) setRow(p => (p ? { ...p, status: "check" } : p));
      setMsg({ ok: false, text: j.offline ? "החיבור נקטע. ייתכן שההזמנה נוצרה: לא לנסות שוב לפני שבודקים ב-Winteride" : j.error });
    }
    onSaved();
  };

  const resolve = async (action: "reopen" | "found") => {
    let ref = "";
    if (action === "found") { ref = (prompt("מספר ההזמנה ב-Winteride:") || "").trim(); if (!ref) return; }
    else if (!confirm("בדקת ב-Winteride (My bookings) שההסעה הזו לא קיימת?\nאם היא קיימת ותזמין שוב, תהיה הזמנה כפולה.")) return;
    setBusy("fix");
    const { ok, j } = await call("POST", { action, ref });
    setBusy("");
    if (ok) { setRow(j.transfer); setMsg(null); onSaved(); } else setMsg({ ok: false, text: j.error });
  };

  const missQuote = d ? missingForQuote(d) : [];
  const missBook = d ? missingForBooking(d) : [];

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end md:items-center justify-center p-0 md:p-6" onClick={() => { if (!busy) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="order-transfer-title" onClick={e => e.stopPropagation()}
        className="bg-white w-full md:max-w-2xl rounded-t-3xl md:rounded-3xl p-5 md:p-7 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 id="order-transfer-title" className="text-lg font-black text-gray-900">🚐 הסעה ב-Winteride</h3>
            <p className="text-sm text-gray-500">{order.customer_name} · קוד {order.code}</p>
          </div>
          <button type="button" aria-label="סגירה" disabled={!!busy} onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none p-2">✕</button>
        </div>

        {status === "confirmed" && (
          <div className={`rounded-2xl px-4 py-3 text-sm mb-4 ${row && droppedByWinteride(row) ? "bg-red-50 text-red-800" : row && awaitsWinteride(row) ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>
            <p className="font-bold">{row && droppedByWinteride(row) ? "ההסעה בוטלה או נדחתה ב-Winteride" : row && awaitsWinteride(row) ? "ההזמנה נקלטה ומחכה לאישור Winteride" : "ההסעה הוזמנה"} · {row?.winteride_ref}</p>
            <p>{row?.winteride_status ? `סטטוס ב-Winteride: ${row.winteride_status}. ` : ""}לביטול: עוד כלים ← הסעות.</p>
          </div>
        )}
        {needsCheck && busy !== "book" && (
          <div className="rounded-2xl bg-red-50 text-red-800 px-4 py-3 text-sm mb-4 space-y-2">
            <p className="font-bold">לא ברור אם ההסעה הוזמנה</p>
            <p>לבדוק ב-<a href="https://partners.winteride.com/bookings" target="_blank" rel="noopener noreferrer" className="underline">My bookings</a> לפני שמזמינים שוב.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!!busy} onClick={() => resolve("found")} className="bg-white border border-red-200 rounded-xl px-3 py-2 font-bold">היא קיימת, להזין מספר</button>
              <button type="button" disabled={!!busy} onClick={() => resolve("reopen")} className="bg-white border border-red-200 rounded-xl px-3 py-2 font-bold">היא לא קיימת, חזרה לטיוטה</button>
            </div>
          </div>
        )}

        {!d ? <p className="py-10 text-center text-gray-400">{msg ? "" : "טוען…"}</p> : (
          <div className="space-y-3.5">
            <div role="group" aria-label="כיוון" className="grid grid-cols-3 gap-1.5 bg-gray-100 rounded-2xl p-1">
              {([["both", "הלוך וחזור"], ["out", "רק הלוך"], ["ret", "רק חזור"]] as const).map(([k, label]) => (
                <button key={k} type="button" disabled={locked} aria-pressed={d.trip === k} onClick={() => trip({ trip: k })}
                  className={`rounded-xl py-2 text-sm font-bold transition ${d.trip === k ? "bg-white text-blue-700 shadow-sm" : "text-gray-500"}`}>{label}</button>
              ))}
            </div>

            {hasOut(d) && <Leg title="הלוך: שדה התעופה ← ואל טורנס" timeLabel="שעת נחיתה (שעון צרפת)" leg={d.out} locked={locked} onChange={out => trip({ out })} />}
            {hasRet(d) && <Leg title="חזור: ואל טורנס ← שדה התעופה" timeLabel="שעת המראה (שעון צרפת)" leg={d.ret} locked={locked} onChange={ret => trip({ ret })} />}

            <div className="grid grid-cols-3 gap-2.5">
              <Field label="נוסעים"><input disabled={locked} type="number" min={1} max={49} value={d.pax} onChange={e => trip({ pax: Math.max(1, Number(e.target.value) || 1) })} className={box()} /></Field>
              <Field label="מזוודות"><input disabled={locked} type="number" min={0} max={60} value={d.luggage} onChange={e => trip({ luggage: Math.max(0, Number(e.target.value) || 0) })} className={box()} /></Field>
              <Field label="תיקי סקי"><input disabled={locked} type="number" min={0} max={60} value={d.ski} onChange={e => trip({ ski: Math.max(0, Number(e.target.value) || 0) })} className={box()} /></Field>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <Field label="שם הנוסע/ת (עדיף באנגלית, בשביל הנהג)"><input disabled={locked} dir="auto" value={d.name} onChange={e => person({ name: e.target.value })} className={box(d.name)} /></Field>
              <Field label="טלפון, עם קידומת (‎+972…)"><input disabled={locked} dir="ltr" type="tel" value={d.phone} onChange={e => person({ phone: e.target.value })} className={box(d.phone)} /></Field>
              <Field label="מייל (Winteride תשתמש בו לעדכונים)"><input disabled={locked} dir="ltr" type="email" value={d.email} onChange={e => person({ email: e.target.value })} className={box(d.email)} /></Field>
              {hasOut(d) && <Field label="כתובת הורדה בוואל טורנס"><input disabled={locked} dir="auto" value={d.address} onChange={e => person({ address: e.target.value })} className={box(d.address)} /></Field>}
            </div>
            {!hasOut(d) && <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2">ב״רק חזור״ אי אפשר לשלוח מכאן את כתובת האיסוף. אחרי ההזמנה צריך להוסיף אותה ב-Winteride.</p>}

            {!locked || busy ? (
              <>
                <button type="button" onClick={quote} disabled={!!busy || missQuote.length > 0}
                  className="w-full rounded-2xl border border-blue-200 bg-blue-50 text-blue-700 font-bold py-3 disabled:opacity-50">
                  {busy === "quote" ? (hasOut(d) && hasRet(d) ? "מביא מחירים… (הלוך-חזור לוקח כחצי דקה)" : "מביא מחירים…") : options || d.option ? "לרענן מחירים" : "להביא מחירים מ-Winteride"}
                </button>
                {missQuote.length > 0 && <p className="text-xs text-amber-700">כדי לקבל מחיר חסר: {missQuote.join(", ")}</p>}
                {coolRunningsUrl(d) && (
                  <div className="rounded-2xl border border-gray-200 p-3 space-y-2">
                    <a href={coolRunningsUrl(d)} target="_blank" rel="noopener noreferrer"
                      className="block w-full rounded-xl bg-gray-900 text-white text-center text-sm font-bold py-2.5 hover:bg-gray-800">
                      לפתוח הזמנה ב-Cool Runnings ↗
                    </a>
                    <p className="text-xs text-gray-500">שם רואים את המחיר, לוחצים Select בכל כיוון וממלאים את הטופס. לחיצה על פרט כאן מעתיקה אותו:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {([["שם", d.name], ["טלפון", d.phone], ["מייל", d.email], ["כתובת", d.address], ["טיסה הלוך", hasOut(d) ? d.out.no : ""], ["טיסה חזור", hasRet(d) ? d.ret.no : ""]] as [string, string][])
                        .filter(([, v]) => v).map(([k, v]) => (
                          <button key={k} type="button" onClick={() => { navigator.clipboard?.writeText(v).then(() => { setCopied(k); setTimeout(() => setCopied(""), 1500); }).catch(() => {}); }}
                            className="max-w-full truncate rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-gray-100">
                            {copied === k ? "הועתק ✓" : <><b>{k}:</b> <span dir="auto">{v}</span></>}
                          </button>
                        ))}
                    </div>
                    <p className="text-xs text-gray-500">{d.pax} נוסעים · {d.luggage} מזוודות · {d.ski} תיקי סקי. ההזמנה והתשלום נעשים באתר שלהם, לא מכאן.</p>
                  </div>
                )}
              </>
            ) : null}

            {options ? (
              <div role="radiogroup" aria-label="סוג הסעה" className="space-y-2">
                {options.map(o => (
                  <button key={o.key} type="button" role="radio" aria-checked={d.option === o.key && d.priceCents === o.priceCents} disabled={locked}
                    onClick={() => person({ option: o.key, optionName: o.name, priceCents: o.priceCents, onRequest: o.onRequest })}
                    className={`w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-right transition ${d.option === o.key && d.priceCents === o.priceCents ? "border-blue-600 ring-2 ring-blue-100" : "border-gray-200 hover:border-gray-300"}`}>
                    <span className="min-w-0">
                      <span className="block font-bold text-gray-900">{rideHe(o.name)}</span>
                      <span className="block text-xs text-gray-500">
                        {o.maxPax ? `עד ${o.maxPax} נוסעים, ${o.maxBags} מזוודות · ` : ""}
                        {o.onRequest ? <span className="text-amber-700">צריך אישור של Winteride</span> : <span className="text-emerald-700">זמין</span>}
                      </span>
                    </span>
                    <span className="shrink-0 font-black text-gray-900">{eur(o.priceCents)}</span>
                  </button>
                ))}
                {options.length > 0 && <p className="text-xs text-gray-500">המחיר לכל הקבוצה, {d.trip === "both" ? "הלוך וחזור" : "כיוון אחד"}.</p>}
              </div>
            ) : d.option ? (
              <p className="rounded-2xl border border-gray-200 px-4 py-3 text-sm"><b>{rideHe(d.optionName)}</b> · {eur(d.priceCents)}{d.onRequest ? " · צריך אישור של Winteride" : ""}</p>
            ) : null}

            {(status === null || status === "draft") && (
              <div className="flex flex-col-reverse md:flex-row gap-2 pt-1">
                <button type="button" onClick={saveClick} disabled={!!busy} className="md:flex-1 rounded-2xl border border-gray-200 font-bold py-3 text-gray-700 disabled:opacity-50">
                  {busy === "save" ? "שומר…" : "לשמור טיוטה"}
                </button>
                <button type="button" onClick={book} disabled={!!busy || missBook.length > 0} className="md:flex-1 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 disabled:opacity-40">
                  {busy === "book" ? "מזמין, לא לסגור…" : d.priceCents ? `להזמין ב-Winteride · ${eur(d.priceCents)}` : "להזמין ב-Winteride"}
                </button>
              </div>
            )}
            {(status === null || status === "draft") && missQuote.length === 0 && missBook.length > 0 && (
              <p className="text-xs text-amber-700">כדי להזמין חסר: {missBook.join(", ")}</p>
            )}
          </div>
        )}
        <p role="status" className={`text-sm font-bold ${msg ? "mt-3 rounded-xl px-3 py-2.5" : ""} ${msg ? (msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700") : ""}`}>{msg?.text}</p>
      </div>
    </div>
  );
}
