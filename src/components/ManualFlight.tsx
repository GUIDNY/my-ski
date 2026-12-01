"use client";
import { useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { useIsAdmin } from "@/lib/useIsAdmin";
import { FLIGHT_MARGIN_EUR, GROUP_FLIGHT_FROM, GROUP_FLIGHT_MARGIN_EUR } from "@/lib/flight-margin";
import { dayLabel, type FlightAirport } from "@/lib/flight-format";
import { btn } from "@/components/ui";

const field = "w-full min-w-0 min-h-[44px] rounded-xl border border-line-strong bg-white px-3 text-[16px] text-ink";
const EMPTY = { airport: "LYS" as FlightAirport, price: "", airline: "", outDepart: "", outArrive: "", retDepart: "", retArrive: "" };

/*
 * Admin only (customers see nothing): type in a direct flight for these dates.
 * The flight gets an id; onChange gives it to the page ("" = taken out).
 * With quoteId it is saved on that site quote.
 */
export default function ManualFlight({ checkin, checkout, current, onChange, quoteId }: {
  checkin: string; checkout: string;
  /** there is a typed flight now */
  current: boolean;
  onChange: (id: string) => void;
  quoteId?: string;
}) {
  const admin = useIsAdmin();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!admin || !checkin || !checkout) return null;

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setV(o => ({ ...o, [k]: e.target.value }));
  const price = Math.round(Number(v.price));

  const send = async (run: () => Promise<Response>, done: (j: { id?: string }) => void) => {
    setBusy(true); setError("");
    try {
      const res = await run();
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setError(j.error || "לא הצלחנו לשמור, אפשר לנסות שוב"); return; }
      done(j);
    } catch {
      setError("לא הצלחנו לשמור, אפשר לנסות שוב");
    } finally {
      setBusy(false);
    }
  };
  const save = () => send(
    () => authFetch("/api/admin/manual-flight", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...v, checkin, checkout, ...(quoteId ? { quoteId } : {}) }) }),
    j => { if (j.id) { setOpen(false); setV(EMPTY); onChange(j.id); } },
  );
  const remove = () => {
    setError("");
    if (!quoteId) { onChange(""); return; }
    send(() => authFetch(`/api/admin/manual-flight?quoteId=${encodeURIComponent(quoteId)}`, { method: "DELETE" }), () => onChange(""));
  };

  const time = (label: string, k: "outDepart" | "outArrive" | "retDepart" | "retArrive") => (
    <label className="flex flex-col gap-1 min-w-0 text-[14px] text-body">{label}
      <input type="time" value={v[k]} onChange={set(k)} className={field} />
    </label>
  );

  return (
    <div className="mt-3 rounded-2xl border border-line bg-white p-3.5 text-start" dir="rtl">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <button type="button" onClick={() => { setOpen(o => !o); setError(""); }} aria-expanded={open} className={`${btn.link} min-h-[40px] text-[15px]`}>
          {open ? "סגירה" : current ? "החלפת הטיסה הידנית" : "הוספת טיסה ידנית"}
        </button>
        {current && !open && <button type="button" onClick={remove} disabled={busy} className="min-h-[40px] text-[15px] font-bold text-danger disabled:opacity-50">הסרה</button>}
        <span className="text-[13px] text-muted">רק מנהל רואה את זה</span>
      </div>
      {open && (
        <div className="mt-2 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 min-w-0 text-[14px] text-body">יעד (טיסה ישירה)
              <select value={v.airport} onChange={set("airport")} className={field}>
                <option value="LYS">ליון</option>
                <option value="GVA">ז&apos;נבה</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 min-w-0 text-[14px] text-body">חברת תעופה
              <input value={v.airline} onChange={set("airline")} maxLength={60} placeholder="Transavia" className={field} />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-[14px] text-body">המחיר שמצאת, באירו, לאדם הלוך וחזור
            <input type="number" inputMode="numeric" min={1} max={5000} value={v.price} onChange={set("price")} className={field} />
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="font-bold text-[14px] text-ink">הלוך, {dayLabel(checkin)}</span>
            <div className="grid grid-cols-2 gap-3">{time("המראה", "outDepart")}{time("נחיתה", "outArrive")}</div>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="font-bold text-[14px] text-ink">חזור, {dayLabel(checkout)}</span>
            <div className="grid grid-cols-2 gap-3">{time("המראה", "retDepart")}{time("נחיתה", "retArrive")}</div>
          </div>
          <p className="text-[13px] leading-snug text-muted">
            {price > 0 ? <>הלקוח יראה <b className="text-ink">€{price + FLIGHT_MARGIN_EUR} לאדם</b>, ומ-{GROUP_FLIGHT_FROM} נוסעים <b className="text-ink">€{price + GROUP_FLIGHT_MARGIN_EUR} לאדם</b>, כולל התוספת שלנו. </> : `נוסיף למחיר €${FLIGHT_MARGIN_EUR} לאדם, ומ-${GROUP_FLIGHT_FROM} נוסעים €${GROUP_FLIGHT_MARGIN_EUR}. `}
            {quoteId ? "ההצעה תתעדכן גם בקישור שכבר אצל הלקוח." : "הטיסה תופיע רק בקישור הזה ובהצעה שתיצרו ממנו."} מזוודה לא כלולה במחיר הזה, אלא נוספת בנפרד.
          </p>
          <button type="button" onClick={save} disabled={busy || !(price > 0)} className={`${btn.primary} w-full`}>{busy ? "שומרים…" : "שמירת הטיסה"}</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-[14px] text-danger">{error}</p>}
    </div>
  );
}
