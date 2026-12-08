"use client";
import { useEffect, useMemo, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { SHIFT_PEOPLE, SHIFT_DAYS, cleanWeek, type ShiftDoc, type ShiftWeek, type ShiftCell, type ShiftStatus } from "@/lib/shifts";

/* משמרות מנהלים — מי זמין לאיירבינבי ולניהול העסק, כל השבוע, ראשון עד שבת, עם הערה לכל יום. */

const STATUS: { v: ShiftStatus; label: string; on: string }[] = [
  { v: "on", label: "זמין", on: "bg-emerald-600 text-white border-emerald-600" },
  { v: "part", label: "חלקי", on: "bg-amber-500 text-white border-amber-500" },
  { v: "off", label: "לא זמין", on: "bg-gray-700 text-white border-gray-700" },
  { v: "sick", label: "חולה", on: "bg-red-600 text-white border-red-600" },
];
const CELL_BG: Record<ShiftStatus, string> = {
  "": "bg-white", on: "bg-emerald-50", part: "bg-amber-50", off: "bg-gray-100", sick: "bg-red-50",
};

const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const sundayOf = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); x.setDate(x.getDate() - x.getDay()); return x; };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fromKey = (k: string) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const short = (d: Date) => `${d.getDate()}.${d.getMonth() + 1}`;

export default function ShiftsAdmin() {
  const [weeks, setWeeks] = useState<ShiftDoc>({});
  const [week, setWeek] = useState(() => key(sundayOf(new Date())));
  const [draft, setDraft] = useState<ShiftWeek>(() => cleanWeek(null));
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState("");

  useEffect(() => {
    authFetch("/api/admin/shifts").then(r => r.json()).then(j => { const w: ShiftDoc = j.weeks || {}; setWeeks(w); setDraft(cleanWeek(w[week])); setLoading(false); }).catch(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // moving to another week loads its saved cells into the draft
  const open = (k: string) => { setWeek(k); setDraft(cleanWeek(weeks[k])); setDirty(false); };

  const start = useMemo(() => fromKey(week), [week]);
  const todayKey = key(new Date());
  const thisWeek = key(sundayOf(new Date()));

  const go = (n: number) => {
    if (dirty && !confirm("יש שינויים שלא נשמרו. לעבור בלי לשמור?")) return;
    open(key(addDays(start, n * 7)));
  };
  const set = (p: string, i: number, patch: Partial<ShiftCell>) => {
    setDraft(d => ({ ...d, [p]: d[p].map((c, j) => (j === i ? { ...c, ...patch } : c)) }));
    setDirty(true);
  };
  const copyPrev = () => {
    const prev = weeks[key(addDays(start, -7))];
    if (!prev) { alert("אין שבוע קודם שמור"); return; }
    setDraft(cleanWeek(prev)); setDirty(true);
  };
  const save = async () => {
    setSaving(true);
    const r = await authFetch("/api/admin/shifts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ week, data: draft }) });
    const j = await r.json().catch(() => ({}));
    setSaving(false);
    if (r.ok) { setWeeks(j.weeks || { ...weeks, [week]: draft }); setDirty(false); setSavedAt(new Date().toLocaleTimeString("he-IL")); }
    else alert(j.error || "השמירה נכשלה");
  };

  if (loading) return <p className="text-gray-400 p-6">טוען…</p>;
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black text-gray-900">משמרות</h1>
          <p className="text-gray-500 text-sm mt-1">מי על האיירבינבי ועל ניהול העסק, ראשון עד שבת. ליד כל יום אפשר לכתוב הערה: זמין בין 9 ל-14, זמין עד 17:00, חולה וכו׳.</p>
        </div>
        <div className="flex items-center gap-3">
          {dirty && <span className="text-xs text-amber-600 font-bold">יש שינויים שלא נשמרו</span>}
          {!dirty && savedAt && <span className="text-xs text-emerald-600 font-bold">נשמר {savedAt} ✓</span>}
          <button onClick={save} disabled={saving || !dirty} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold px-5 py-2.5 rounded-xl text-sm">
            {saving ? "שומר…" : "שמירה"}
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button onClick={() => go(-1)} className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-bold hover:bg-gray-50">→ שבוע קודם</button>
        <div className="rounded-xl bg-white border border-gray-200 px-4 py-2 text-sm font-black text-gray-900">
          {short(start)} עד {short(addDays(start, 6))}
          {week === thisWeek && <span className="mr-2 text-xs font-bold text-blue-600">השבוע</span>}
        </div>
        <button onClick={() => go(1)} className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-bold hover:bg-gray-50">שבוע הבא ←</button>
        {week !== thisWeek && <button onClick={() => { if (!dirty || confirm("יש שינויים שלא נשמרו. לעבור בלי לשמור?")) open(thisWeek); }} className="text-sm font-bold text-blue-600 px-2">חזרה להשבוע</button>}
        <button onClick={copyPrev} className="mr-auto text-sm font-bold text-gray-500 hover:text-gray-800 px-2">להעתיק מהשבוע הקודם</button>
      </div>

      <div className="space-y-3">
        {SHIFT_DAYS.map((day, i) => {
          const date = addDays(start, i);
          const isToday = key(date) === todayKey;
          return (
            <div key={day} className={`rounded-2xl border bg-white overflow-hidden ${isToday ? "border-blue-400 ring-2 ring-blue-100" : "border-gray-200"}`}>
              <div className="flex items-center gap-2 px-4 py-2 border-b border-gray-100 bg-gray-50">
                <span className="font-black text-gray-900">יום {day}</span>
                <span className="text-sm text-gray-500">{short(date)}</span>
                {isToday && <span className="text-xs font-bold text-blue-600">היום</span>}
              </div>
              <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-gray-100">
                {SHIFT_PEOPLE.map(p => {
                  const c = draft[p][i];
                  return (
                    <div key={p} className={`p-3 ${CELL_BG[c.status]}`}>
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className="font-bold text-gray-900 w-14">{p}</span>
                        {STATUS.map(s => (
                          <button key={s.v} onClick={() => set(p, i, { status: c.status === s.v ? "" : s.v })}
                            className={`rounded-full border px-3 py-1 text-xs font-bold ${c.status === s.v ? s.on : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"}`}>
                            {s.label}
                          </button>
                        ))}
                      </div>
                      <input value={c.note} onChange={e => set(p, i, { note: e.target.value })} maxLength={200}
                        placeholder="הערה: זמין בין… / זמין עד… / חולה…"
                        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm" />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
