"use client";

import { useState } from "react";

/*
 * Ski passes of one order, person by person (ops.x_passes): who it's for, age
 * group, area, how many days from which day, and whether it was already bought.
 * Kept in the order's ops (merged on the server), so nothing else changes.
 */
export type PassRow = { name: string; age: "adult" | "child" | "senior" | "free"; area: "vt" | "3v"; days: number; from: string; bought: boolean; note?: string };
type Ops = Record<string, unknown> | null | undefined;
type OrderLike = { id: string; ski_pass?: boolean | null; guests?: number | null; nights?: number | null; checkin?: string | null; ops?: Ops };

export const AGE_LABEL: Record<PassRow["age"], string> = { adult: "מבוגר", child: "ילד", senior: "ותיק", free: "חינם (קטן/מבוגר מאוד)" };
export const AREA_LABEL: Record<PassRow["area"], string> = { vt: "ואל טורנס", "3v": "3 עמקים" };

export const passesOf = (o: { ops?: Ops }): PassRow[] => Array.isArray(o.ops?.x_passes) ? (o.ops!.x_passes as PassRow[]) : [];

/** one line for the order card: "6 · שלושת העמקים · נקנו 4/6", or what is missing */
export function passSummary(o: OrderLike): { text: string; warn: boolean } {
  const rows = passesOf(o);
  if (!rows.length) return { text: "לא נרשם למי ואיזה פס", warn: true };
  const areas = Array.from(new Set(rows.map(r => AREA_LABEL[r.area])));
  const bought = rows.filter(r => r.bought).length;
  const noName = rows.filter(r => !r.name.trim()).length;
  return {
    text: [`${rows.length} פסים`, areas.join(" + "), bought === rows.length ? "כולם נקנו" : `נקנו ${bought}/${rows.length}`, noName ? `${noName} בלי שם` : ""].filter(Boolean).join(" · "),
    warn: bought < rows.length || noName > 0,
  };
}

/** true when the order has passes and something is still open (not bought, no name, or not filled in at all) */
export const passOpen = (o: OrderLike) => !!o.ski_pass && passSummary(o).warn;

const addDay = (iso: string, n: number) => iso ? new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10) : "";

export default function OrderPasses({ o, save }: { o: OrderLike; save: (rows: PassRow[]) => Promise<void> }) {
  const saved = passesOf(o);
  const [rows, setRows] = useState<PassRow[]>(saved);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const dirty = JSON.stringify(rows) !== JSON.stringify(saved);

  const area: PassRow["area"] = o.ops && o.ops.x_pass3v ? "3v" : "vt";
  const blank = (name = ""): PassRow => ({ name, age: "adult", area, days: Math.max(1, Math.min(6, (o.nights || 7) - 1)), from: addDay(String(o.checkin || ""), 1), bought: false });
  const fromGuests = () => {
    const ci = o.ops && typeof o.ops.x_checkin === "object" ? (o.ops.x_checkin as { guests?: string[] }).guests || [] : [];
    const n = Math.max(ci.length, o.guests || 1);
    setRows(Array.from({ length: n }, (_, i) => blank(ci[i] || "")));
  };
  const set = (i: number, p: Partial<PassRow>) => setRows(rs => rs.map((r, j) => j === i ? { ...r, ...p } : r));
  const doSave = async (next = rows) => {
    setBusy(true);
    try { await save(next.map(r => ({ ...r, name: r.name.trim(), days: Math.max(1, Math.round(Number(r.days) || 1)) }))); setOk(true); setTimeout(() => setOk(false), 2000); }
    finally { setBusy(false); }
  };

  const inp = "rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[13px] focus:border-blue-500 focus:outline-none";
  return (
    <section className="mt-3 rounded-lg border border-slate-200 bg-white p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[11px] font-semibold tracking-wide text-slate-400">סקי פס</p>
        {!o.ski_pass && !rows.length && <span className="text-[12px] text-slate-400">לא הוזמן סקי פס בהזמנה הזו</span>}
        <span className="flex-1" />
        {!rows.length && <button onClick={fromGuests} className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[13px] font-semibold text-blue-700 hover:bg-blue-100">למלא לפי האורחים ({Math.max(o.guests || 1, 1)})</button>}
        <button onClick={() => setRows(rs => [...rs, blank()])} className="rounded-md border border-slate-200 px-2.5 py-1.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50">+ אדם</button>
        {rows.length > 0 && rows.some(r => !r.bought) && (
          <button onClick={() => setRows(rs => rs.map(r => ({ ...r, bought: true })))} className="rounded-md border border-emerald-200 px-2.5 py-1.5 text-[13px] font-medium text-emerald-700 hover:bg-emerald-50">סמן שכולם נקנו</button>
        )}
      </div>

      {rows.length > 0 && (
        <div className="mt-2 space-y-2">
          {rows.map((r, i) => (
            <div key={i} className={`grid grid-cols-2 gap-1.5 rounded-md p-2 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_70px_minmax(0,1.2fr)_auto_auto] sm:items-center ${r.bought ? "bg-emerald-50/60" : "bg-slate-50"}`}>
              <input value={r.name} onChange={e => set(i, { name: e.target.value })} placeholder="שם מלא (כמו בדרכון)" aria-label="שם" className={`${inp} col-span-2 sm:col-span-1`} />
              <select value={r.age} onChange={e => set(i, { age: e.target.value as PassRow["age"] })} aria-label="גיל" className={inp}>
                {Object.entries(AGE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <select value={r.area} onChange={e => set(i, { area: e.target.value as PassRow["area"] })} aria-label="אזור" className={inp}>
                {Object.entries(AREA_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <label className="flex items-center gap-1 text-[12px] text-slate-500">
                <input type="number" min={1} max={14} value={r.days} onChange={e => set(i, { days: Number(e.target.value) })} aria-label="ימים" className={`${inp} w-14`} />ימים
              </label>
              <label className="flex items-center gap-1 text-[12px] text-slate-500">מ-
                <input type="date" value={r.from} onChange={e => set(i, { from: e.target.value })} aria-label="מתאריך" className={inp} />
              </label>
              <button onClick={() => set(i, { bought: !r.bought })}
                className={`rounded-md px-2.5 py-1.5 text-[13px] font-semibold ${r.bought ? "bg-emerald-600 text-white" : "border border-amber-300 bg-amber-50 text-amber-800"}`}>
                {r.bought ? "✓ נקנה" : "לקנות"}
              </button>
              <button onClick={() => setRows(rs => rs.filter((_, j) => j !== i))} aria-label="הסרה" className="px-1.5 text-slate-400 hover:text-red-600">✕</button>
            </div>
          ))}
        </div>
      )}

      {(dirty || ok) && (
        <div className="mt-2 flex items-center gap-2">
          {dirty && <button onClick={() => doSave()} disabled={busy} className="rounded-md bg-blue-600 px-4 py-1.5 text-[13px] font-bold text-white hover:bg-blue-700 disabled:opacity-60">{busy ? "שומר…" : "שמירה"}</button>}
          {dirty && <button onClick={() => setRows(saved)} disabled={busy} className="text-[13px] text-slate-500 hover:text-slate-800">ביטול שינויים</button>}
          {ok && !dirty && <span className="text-[13px] font-semibold text-emerald-700">✓ נשמר</span>}
        </div>
      )}
    </section>
  );
}
