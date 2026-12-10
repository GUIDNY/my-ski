"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";

/*
 * "זמינות ומחירים" — the calendar's main view for sellers (designed with ChatGPT, 2.12.2026):
 * a seat-map style board. One row per apartment (name + how many it takes), one column per
 * night. A free night shows only its price (our price: Airbnb's minus the commission, what the
 * site sells at). A booking is one continuous blue block with the guest's name; a night the
 * owner closed with no booking is grey with stripes. On top, "what's free for the customer?":
 * dates + people → the apartments free every night, with the total.
 * Data: /api/seller/calendar (rows carry price[] and closed[] per night).
 */
type Bar = { id: string; row: string; start: string; end: string; title: string; source: "site" | "airbnb" | "other"; status?: string };
type Row = { id: string; title: string; hostex: boolean; guests?: number | null; price?: (number | null)[]; closed?: boolean[]; cut?: number | null };
type Data = { ok: boolean; from: string; days: number; today: string; rows: Row[]; bars: Bar[]; prices?: boolean };

const DAY = 86400000;
const MONTHS_HE = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const t = (s: string) => Date.parse(s + "T12:00:00Z");
const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
const add = (s: string, n: number) => iso(t(s) + n * DAY);
const nightsBetween = (a: string, b: string) => Math.round((t(b) - t(a)) / DAY);
const wd = (s: string) => new Date(t(s)).getUTCDay();
const WD = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
const dm = (s: string) => `${Number(s.slice(8, 10))}.${Number(s.slice(5, 7))}`;
const eur = (n: number) => `€${Math.round(n).toLocaleString("en-US")}`;
const parisToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

function useCal(from: string, days: number, on = true) {
  const [res, setRes] = useState<{ key: string; data: Data | null; err: string } | null>(null);
  const key = `${from}|${days}`;
  const seq = useRef(0);
  useEffect(() => {
    if (!on) return;
    const my = ++seq.current;
    authFetch(`/api/seller/calendar?from=${from}&days=${days}`).then(r => r.json())
      .then(j => { if (my === seq.current) setRes({ key, data: j?.ok ? j : null, err: j?.ok ? "" : "לא הצלחתי לטעון את הלוח" }); })
      .catch(() => { if (my === seq.current) setRes({ key, data: null, err: "לא הצלחתי לטעון את הלוח" }); });
  }, [from, days, key, on]);
  return { data: res?.key === key ? res.data : res?.data ?? null, loading: res?.key !== key, err: res?.err ?? "" };
}

type Cell = { kind: "free"; price: number | null } | { kind: "booked"; bar: Bar; span: number } | { kind: "blocked"; span: number };

/** a row's nights in the window, bookings and blocks merged into spans */
function cells(row: Row, bars: Bar[], from: string, n: number, dataFrom: string): Cell[] {
  const out: Cell[] = [];
  const mine = bars.filter(b => b.row === row.id);
  const off = nightsBetween(dataFrom, from);
  for (let i = 0; i < n;) {
    const d = add(from, i);
    const bar = mine.find(b => b.start <= d && b.end > d);
    if (bar) {
      let j = i + 1;
      while (j < n && bar.end > add(from, j)) j++;
      out.push({ kind: "booked", bar, span: j - i }); i = j; continue;
    }
    if (row.closed?.[off + i]) {
      let j = i + 1;
      while (j < n && row.closed?.[off + j] && !mine.some(b => b.start <= add(from, j) && b.end > add(from, j))) j++;
      out.push({ kind: "blocked", span: j - i }); i = j; continue;
    }
    out.push({ kind: "free", price: row.price?.[off + i] ?? null }); i++;
  }
  return out;
}

export default function Availability({ mobile }: { mobile: boolean }) {
  const [today] = useState(parisToday);
  // a whole month at a time (Idan, 2.12.2026): this month and the next 4, one tap each
  const months = useMemo(() => Array.from({ length: 5 }, (_, i) => { const d = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1 + i, 1)); return d.toISOString().slice(0, 7); }), [today]);
  const [ym, setYm] = useState(() => parisToday().slice(0, 7));
  const start = `${ym}-01`;
  const span = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
  const { data, loading, err } = useCal(start, span);
  const rows = useMemo(() => (data?.rows ?? []).filter(r => r.hostex), [data]);
  const days = Array.from({ length: span }, (_, i) => add(start, i));

  // ── what's free for the customer ──
  const [qIn, setQIn] = useState("");
  const [qOut, setQOut] = useState("");
  const [qPeople, setQPeople] = useState(4);
  const [asked, setAsked] = useState<{ a: string; b: string; n: number } | null>(null);
  const qNights = asked ? nightsBetween(asked.a, asked.b) : 0;
  const q = useCal(asked?.a ?? start, Math.max(7, Math.min(62, qNights || 7)), !!asked && qNights > 0 && qNights <= 62);
  const results = useMemo(() => {
    if (!asked || !q.data || qNights <= 0) return null;
    return q.data.rows.filter(r => r.hostex).map(r => {
      const nights = Array.from({ length: qNights }, (_, i) => add(asked.a, i));
      const taken = nights.some((d, i) => r.closed?.[i] || q.data!.bars.some(b => b.row === r.id && b.start <= d && b.end > d));
      const prices = nights.map((_, i) => r.price?.[i] ?? null);
      const known = prices.every(p => p != null);
      const total = known ? prices.reduce((s: number, p) => s + (p ?? 0), 0) : null;
      // the seller's cut (Idan 10.12.2026): a % of the apartment price, higher on apartments Airbnb sells badly
      const mine = total != null && r.cut ? Math.round(total * r.cut) : null;
      return { r, free: !taken, fits: !r.guests || r.guests >= asked.n, total, mine };
    }).filter(x => x.free).sort((a, b) => Number(b.fits) - Number(a.fits) || (b.mine ?? -1) - (a.mine ?? -1) || (a.total ?? 1e9) - (b.total ?? 1e9));
  }, [asked, q.data, qNights]);

  return (
    <div>
      {/* ── quick search ── */}
      <section className="rounded-2xl bg-white border border-line p-4 md:p-5 mb-4">
        <h2 className="font-display font-extrabold text-[17px] text-ink mb-3">מה פנוי ללקוח?</h2>
        <form className="flex flex-wrap items-end gap-2 md:gap-3" onSubmit={e => { e.preventDefault(); if (qIn && qOut && qOut > qIn) setAsked({ a: qIn, b: qOut, n: qPeople }); }}>
          <label className="text-[13px] font-bold text-body">הגעה<input type="date" value={qIn} min={today} onChange={e => { setQIn(e.target.value); if (!qOut || qOut <= e.target.value) setQOut(add(e.target.value, 7)); }} className="block mt-1 h-11 rounded-xl border border-line-strong px-3 text-[15px] bg-white" /></label>
          <label className="text-[13px] font-bold text-body">עזיבה<input type="date" value={qOut} min={qIn || today} onChange={e => setQOut(e.target.value)} className="block mt-1 h-11 rounded-xl border border-line-strong px-3 text-[15px] bg-white" /></label>
          <label className="text-[13px] font-bold text-body">אנשים
            <select value={qPeople} onChange={e => setQPeople(Number(e.target.value))} className="block mt-1 h-11 rounded-xl border border-line-strong px-3 text-[15px] bg-white">
              {[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <button className="h-11 px-5 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-bold">חיפוש דירות פנויות</button>
          {qIn && qOut && qOut > qIn && <span className="text-[13px] text-muted pb-3">{nightsBetween(qIn, qOut)} לילות</span>}
        </form>
        {asked && (qNights > 62 ? <p className="mt-3 text-sm text-warn font-bold">אפשר לחפש עד 62 לילות.</p> : !results ? <p className="mt-3 text-sm text-muted">בודק…</p> : (
          <div className="mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="text-[13px] text-body">{dm(asked.a)}–{dm(asked.b)} · {qNights} לילות · {asked.n} אנשים{qNights < 4 && <b className="text-warn"> · רוב הדירות דורשות לפחות 4 לילות</b>}</div>
              <a href={`/seller/quote-builder?in=${asked.a}&out=${asked.b}&n=${asked.n}`} className="h-9 px-4 rounded-xl bg-accent hover:bg-accent-hover text-white text-[13px] font-bold inline-flex items-center">להכין הצעת מחיר ←</a>
            </div>
            {results.length === 0 ? <p className="rounded-xl bg-soft px-4 py-4 text-sm text-body">אין דירה שלנו פנויה בכל הלילות האלה. אפשר לנסות שבוע אחר, או את דירות הסוכנות בחיפוש באתר.</p> : (
              <ul className="grid sm:grid-cols-2 gap-2">
                {results.map(({ r, fits, total, mine }, i) => (
                  <li key={r.id} className={`rounded-xl border p-3 ${fits ? "border-[#BFE3CF] bg-ok-soft" : "border-line bg-white"}`}>
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0"><span className="font-bold text-ink block truncate">{r.title}</span><span className="text-[12px] text-body">{r.guests ? `עד ${r.guests} אנשים` : ""}{!fits && <b className="text-warn"> · קטנה מדי</b>}</span></span>
                      <span className="text-left shrink-0">{total != null ? <><span className="font-display font-extrabold text-ink tabular-nums block">{eur(total)}</span><span className="text-[11px] text-body">{eur(total / qNights)} ללילה</span></> : <span className="text-[12px] text-muted">אין מחיר</span>}</span>
                    </div>
                    {mine != null && (
                      <div className="mt-2 pt-2 border-t border-black/5 flex items-center justify-between gap-2 text-[13px]">
                        <span className="text-body">הרווח שלך{r.cut ? ` (${Math.round(r.cut * 100)}%)` : ""}{i === 0 && fits && <b className="mr-1.5 inline-block rounded-full bg-accent text-white text-[11px] px-2 py-0.5">הכי משתלם לך</b>}</span>
                        <b className="font-display font-extrabold text-ok tabular-nums text-[15px]">{eur(mine)}</b>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[12px] text-muted mt-2">המחיר לכל הדירה, לפי המחיר באתר, בלי ניקיון וסקי פס. הרווח שלך הוא אחוז ממחיר הדירה: דירות שפחות נמכרות ב-Airbnb נותנות לך יותר. כדי למכור, מכינים הצעה.</p>
          </div>
        ))}
      </section>

      {/* ── the board ── */}
      <section className="rounded-2xl bg-white border border-line overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-3 md:px-4 py-3 border-b border-line">
          <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="חודש">
            {months.map(m => (
              <button key={m} type="button" role="tab" aria-selected={m === ym} onClick={() => setYm(m)}
                className={`shrink-0 h-10 px-4 rounded-xl text-sm font-bold ${m === ym ? "bg-ink text-white" : "border border-line-strong text-ink hover:bg-soft"}`}>{MONTHS_HE[+m.slice(5, 7) - 1]}</button>
            ))}
          </div>
          <div className="hidden md:block font-display font-extrabold text-ink text-lg">{MONTHS_HE[+ym.slice(5, 7) - 1]} {ym.slice(0, 4)}</div>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-3 md:px-4 py-2 text-[12px] text-body border-b border-line bg-soft">
          <span className="flex items-center gap-1.5"><span className="w-4 h-3 rounded-sm bg-white border border-line-strong" />פנוי, המחיר ללילה</span>
          <span className="flex items-center gap-1.5"><span className="w-4 h-3 rounded-sm bg-accent" />תפוס</span>
          <span className="flex items-center gap-1.5"><span className="w-4 h-3 rounded-sm bg-ok" />הזמנה מהאתר</span>
          <span className="flex items-center gap-1.5"><span className="w-4 h-3 rounded-sm bg-[repeating-linear-gradient(135deg,#CBD5E3_0_3px,#EEF2F7_3px_7px)]" />חסום</span>
          <span className="flex items-center gap-1.5"><b className="text-muted">—</b>פנוי, אין מחיר באתר (בודקים לפני שמציעים)</span>
        </div>
        {err && !data ? <p className="p-4 text-sm font-bold text-danger">{err}</p> : !data ? <p className="p-6 text-sm text-muted">טוען…</p> : (
          <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-50" : ""}`}>
            <table className="border-collapse text-[11px] w-full" style={{ minWidth: 130 + span * (mobile ? 34 : 32) }}>
              <thead>
                <tr>
                  <th className="sticky right-0 z-10 bg-white text-right px-2 md:px-3 py-2 font-bold text-muted min-w-[110px] md:min-w-[150px] border-b border-line">דירה</th>
                  {days.map(d => (
                    <th key={d} className={`px-0 py-1.5 font-bold text-center border-b border-line ${wd(d) === 6 ? "border-r-2 border-r-ink/25" : ""} ${d === today ? "bg-accent-soft text-accent" : wd(d) === 6 ? "text-ink" : "text-muted"}`}>
                      <div className="text-[10px] font-normal">{WD[wd(d)]}</div><div className="tabular-nums text-[12px]">{Number(d.slice(8, 10))}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id} className="border-b border-line last:border-0">
                    <th className="sticky right-0 z-10 bg-white text-right px-3 py-2 font-normal">
                      <div className="font-bold text-ink text-[13px] leading-tight">{r.title}</div>
                      {r.guests ? <div className="text-[11px] text-muted">עד {r.guests} אנשים</div> : null}
                    </th>
                    {cells(r, data.bars, start, span, data.from).map((c, i, all) => {
                      const at = add(start, all.slice(0, i).reduce((n, x) => n + (x.kind === "free" ? 1 : x.span), 0));
                      if (c.kind === "free" && at < today) return <td key={i} className="p-[1.5px] h-10"><div className="h-full rounded-[5px] bg-soft" /></td>;
                      if (c.kind === "free") return (
                        <td key={i} className="p-[1.5px] h-10"><div className="h-full rounded-[5px] border border-line bg-white flex items-center justify-center font-bold tabular-nums text-ink text-[11px]">{c.price != null ? c.price : <span className="text-muted">—</span>}</div></td>
                      );
                      if (c.kind === "blocked") return (
                        <td key={i} colSpan={c.span} className="p-[1.5px] h-10"><div className="h-full rounded-md bg-[repeating-linear-gradient(135deg,#CBD5E3_0_3px,#EEF2F7_3px_7px)] flex items-center justify-center text-[11px] font-bold text-muted">{c.span > 1 ? "חסום" : ""}</div></td>
                      );
                      const site = c.bar.source === "site";
                      return (
                        <td key={i} colSpan={c.span} className="p-[1.5px] h-10">
                          <div title={`${c.bar.title} · ${dm(c.bar.start)}–${dm(c.bar.end)}`} className={`h-full rounded-[5px] px-1.5 flex items-center justify-center text-white text-[11px] font-bold overflow-hidden whitespace-nowrap ${site ? "bg-ok" : "bg-accent"}`}>
                            <span className="truncate">{c.span > 1 ? c.bar.title : ""}</span>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.prices === false && <p className="px-4 py-2 text-[12px] text-warn border-t border-line">המחירים לא נטענו כרגע. הזמינות מעודכנת.</p>}
        <p className="px-4 py-2.5 text-[12px] text-muted border-t border-line">מחיר ללילה באירו, למחיר האתר. רוב הדירות: לפחות 4 לילות, והרבה אורחים מגיעים משבת לשבת (הקו הכהה).</p>
      </section>
    </div>
  );
}
