"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { SHIFT_PEOPLE, SHIFT_DAYS, cleanWeek, type ShiftDoc, type ShiftWeek, type ShiftCell, type ShiftStatus } from "@/lib/shifts";

/*
 * משמרות מנהלים — טבלה אחת קטנה לשבוע (ראשון עד שבת): יום, גינדי, עמית.
 * נגיעה בתא מחליפה סטטוס, מתחתיו הערה קצרה. נשמר לבד. כל השבוע נכנס
 * בצילום מסך אחד מהטלפון.
 */

const ORDER: ShiftStatus[] = ["", "on", "part", "off", "sick"];
const LOOK: Record<ShiftStatus, { label: string; cls: string }> = {
  "": { label: "—", cls: "bg-white text-gray-300 border-gray-200" },
  on: { label: "זמין", cls: "bg-emerald-600 text-white border-emerald-600" },
  part: { label: "חלקי", cls: "bg-amber-500 text-white border-amber-500" },
  off: { label: "לא זמין", cls: "bg-gray-700 text-white border-gray-700" },
  sick: { label: "חולה", cls: "bg-red-600 text-white border-red-600" },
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
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<"" | "saving" | "saved" | "error">("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ week: string; data: ShiftWeek } | null>(null);

  useEffect(() => {
    authFetch("/api/admin/shifts").then(r => r.json()).then(j => { const w: ShiftDoc = j.weeks || {}; setWeeks(w); setDraft(cleanWeek(w[week])); setLoading(false); }).catch(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flush = async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    setState("saving");
    const r = await authFetch("/api/admin/shifts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r && r.ok) { setWeeks(w => ({ ...(j.weeks || w), [p.week]: p.data })); setState(pending.current ? "saving" : "saved"); }
    else setState("error");
  };
  // every change saves by itself a moment after the last touch
  const change = (next: ShiftWeek) => {
    setDraft(next);
    pending.current = { week, data: next };
    setState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  };
  const set = (p: string, i: number, patch: Partial<ShiftCell>) =>
    change({ ...draft, [p]: draft[p].map((c, j) => (j === i ? { ...c, ...patch } : c)) });

  const start = useMemo(() => fromKey(week), [week]);
  const todayKey = key(new Date());
  const thisWeek = key(sundayOf(new Date()));
  const open = async (k: string) => { await flush(); setWeek(k); setDraft(cleanWeek(weeks[k])); setState(""); };
  const copyPrev = () => {
    const prev = weeks[key(addDays(start, -7))];
    if (!prev) { alert("אין שבוע קודם שמור"); return; }
    change(cleanWeek(prev));
  };

  if (loading) return <p className="text-gray-400 p-6">טוען…</p>;
  return (
    <div className="max-w-xl">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h1 className="text-xl font-black text-gray-900">משמרות</h1>
        <span className={`text-xs font-bold ${state === "error" ? "text-red-600" : state === "saving" ? "text-amber-600" : "text-emerald-600"}`}>
          {state === "saving" ? "שומר…" : state === "saved" ? "נשמר ✓" : state === "error" ? "לא נשמר, לנסות שוב" : ""}
        </span>
      </div>

      <div className="mb-2 flex items-center gap-1.5">
        <button onClick={() => open(key(addDays(start, -7)))} className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm font-bold" aria-label="שבוע קודם">→</button>
        <div className="flex-1 rounded-lg bg-white border border-gray-200 px-3 py-1.5 text-center text-sm font-black text-gray-900">
          {short(start)} עד {short(addDays(start, 6))}
          {week === thisWeek && <span className="mr-2 text-xs font-bold text-blue-600">השבוע</span>}
        </div>
        <button onClick={() => open(key(addDays(start, 7)))} className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm font-bold" aria-label="שבוע הבא">←</button>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="grid grid-cols-[3.6rem_1fr_1fr] border-b border-gray-200 bg-gray-50 text-xs font-black text-gray-500">
          <div className="px-2 py-1.5">יום</div>
          {SHIFT_PEOPLE.map(p => <div key={p} className="px-2 py-1.5 border-r border-gray-200 text-gray-900">{p}</div>)}
        </div>
        {SHIFT_DAYS.map((day, i) => {
          const date = addDays(start, i);
          const isToday = key(date) === todayKey;
          return (
            <div key={day} className={`grid grid-cols-[3.6rem_1fr_1fr] border-b border-gray-100 last:border-b-0 ${isToday ? "bg-blue-50" : ""}`}>
              <div className="px-2 py-1.5 leading-tight">
                <div className={`text-sm font-black ${isToday ? "text-blue-700" : "text-gray-900"}`}>{day}</div>
                <div className="text-[11px] text-gray-400">{short(date)}</div>
              </div>
              {SHIFT_PEOPLE.map(p => {
                const c = draft[p][i];
                const look = LOOK[c.status];
                return (
                  <div key={p} className="min-w-0 border-r border-gray-100 px-1.5 py-1.5">
                    <button onClick={() => set(p, i, { status: ORDER[(ORDER.indexOf(c.status) + 1) % ORDER.length] })}
                      className={`w-full rounded-md border px-2 py-1 text-xs font-bold ${look.cls}`} aria-label={`${p} יום ${day}: ${look.label}`}>
                      {look.label}
                    </button>
                    <input value={c.note} onChange={e => set(p, i, { note: e.target.value })} maxLength={200} placeholder="הערה"
                      className="mt-1 w-full bg-transparent px-1 text-[12px] leading-tight text-gray-700 placeholder:text-gray-300 outline-none" />
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex items-center justify-between text-xs text-gray-400">
        <span>נגיעה בתא מחליפה: זמין ← חלקי ← לא זמין ← חולה</span>
        <span className="flex gap-3">
          {week !== thisWeek && <button onClick={() => open(thisWeek)} className="font-bold text-blue-600">השבוע</button>}
          <button onClick={copyPrev} className="font-bold text-gray-500">העתק משבוע קודם</button>
        </span>
      </div>
    </div>
  );
}
