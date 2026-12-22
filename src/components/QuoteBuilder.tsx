"use client";
import { useEffect, useRef, useState } from "react";
import { AGENCY_MARKUP } from "@/lib/profit";
import { authFetch } from "@/lib/auth-fetch";
import QuotePreview from "@/components/QuotePreview";

/*
 * Admin quote builder for groups: pick the dates, see every free apartment with the price we'd
 * sell it at, tick the ones you want together (as many as you like), and build a quote with them.
 * Same engine as the WhatsApp bots (ski pass, transfer, equipment, flights, payment links);
 * nothing goes to the customer, you get the link to send.
 */

type Free = { id: string; name: string; max_guests: number; beds: number | null; total: number; per_night: number; isLaCime: boolean; week: string | null; priceSource: string; image: string | null; cut?: number | null };
type Assist = { ok: boolean; error?: string; checkin: string | null; checkout: string | null; datesGuessed: boolean; guests: number | null; skipass: boolean | null; threeValleys: boolean | null; skiDays: number | null; equipment: boolean | null; transfer: boolean | null; flights: boolean | null; airport: string | null; clientName: string | null; lang: "he" | "en"; summary: string; missing: string[]; notes: string[];
  flexible: { from: string; to: string; nights: number } | null; guestsOptions: number[]; noSaturday: boolean; noBunkBeds: boolean; cheapest: boolean };
type ScanOpt = { apartmentId: string; name: string; maxGuests: number; checkin: string; checkout: string; nights: number; total: number; perPerson: number; agency: boolean };
const dm = (d: string) => { const [, m, x] = d.split("-"); return `${Number(x)}.${Number(m)}`; };
const DOW = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
const dow = (d: string) => DOW[new Date(d + "T12:00:00Z").getUTCDay()];
type Made = { ok: boolean; reason?: string; message?: string; proposalId?: string; proposalNumber?: string; total?: number; perPerson?: number; apartments?: string; summary?: string };

const eur = (n: number) => `€${Math.round(n).toLocaleString("en-US")}`;
const SOURCE: Record<string, string> = { airbnb: "שלנו · מחיר Airbnb נטו", site: "שלנו · מחיר אתר", agency: "סוכנות · שבת-שבת" };
const input = "w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-blue-400";

/** api: the admin route, or the sellers' one (same engine, the quote is marked with the seller) */
export default function QuoteBuilder({ api = "/api/admin/quote-builder", seller = false }: { api?: string; seller?: boolean }) {
  const [checkin, setCheckin] = useState("");
  const [checkout, setCheckout] = useState("");
  const [guests, setGuests] = useState(seller ? 4 : 16);
  const [free, setFree] = useState<Free[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [kind, setKind] = useState<"all" | "own" | "agency">("all");
  const [skipass, setSkipass] = useState(true);
  const [threeValleys, setThreeValleys] = useState(false);
  const [equipment, setEquipment] = useState(true);
  const [transfer, setTransfer] = useState(true);
  const [flights, setFlights] = useState(false);
  const [skiDays, setSkiDays] = useState(0); // 0 = nights - 1
  const [outAirport, setOutAirport] = useState("");
  const [retAirport, setRetAirport] = useState("");
  const [transferTotal, setTransferTotal] = useState(""); // empty = live price
  const [airport, setAirport] = useState("");
  const [clientName, setClientName] = useState("");
  const [phone, setPhone] = useState("");
  const [lang, setLang] = useState<"he" | "en">("he");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Made | null>(null);
  // AI helper: paste the customer's message, it fills the fields and searches (Idan, 16.12.2026)
  const [askText, setAskText] = useState("");
  const [asking, setAsking] = useState(false);
  const [assist, setAssist] = useState<Assist | null>(null);
  // flexible dates: the cheapest stays over the whole period, per group size
  const [scans, setScans] = useState<{ guests: number; options: ScanOpt[] }[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const pendingPick = useRef<string | null>(null);

  const nights = checkin && checkout ? Math.round((+new Date(checkout) - +new Date(checkin)) / 86400000) : 0;

  const load = async () => {
    setError(""); setMade(null);
    if (!checkin || !checkout || nights <= 0) { setError("בחר תאריך הגעה ועזיבה"); return; }
    setLoading(true);
    try {
      const r = await authFetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "options", checkin, checkout }) });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.ok || !Array.isArray(j.free)) { setError(j?.error || "לא הצלחנו לבדוק זמינות, נסה שוב"); setFree(null); return; }
      setFree(j.free);
      const want = pendingPick.current;
      pendingPick.current = null;
      if (want && j.free.some((f: Free) => f.id === want)) setPicked([want]);
      else setPicked(p => p.filter(id => j.free.some((f: Free) => f.id === id)));
    } finally { setLoading(false); }
  };

  // opened from the bookings board with ?in=&out=&n= : fill in and search right away (Idan, 10.12.2026)
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const q = new URLSearchParams(window.location.search);
    const a = q.get("in") || "", b = q.get("out") || "", n = Number(q.get("n"));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b) || b <= a) return;
    // after the first paint, then search once the dates are in (the button reads them from state)
    setTimeout(() => {
      setCheckin(a); setCheckout(b); if (n > 0) setGuests(Math.min(40, n));
      setTimeout(() => document.getElementById("qb-load")?.click(), 50);
    }, 0);
  }, []);

  const ask = async () => {
    if (askText.trim().length < 3) return;
    setAsking(true); setAssist(null); setScans(null); setError("");
    try {
      const r = await authFetch("/api/quote-assist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: askText }) });
      const j: Assist | null = await r.json().catch(() => null);
      if (!j?.ok) { setError(j?.error || "העוזר לא הצליח לקרוא את ההודעה, נסה שוב"); return; }
      setAssist(j);
      if (j.checkin) setCheckin(j.checkin);
      if (j.checkout) setCheckout(j.checkout);
      if (j.guests) setGuests(j.guests);
      if (j.skipass != null) setSkipass(j.skipass);
      if (j.threeValleys != null) setThreeValleys(j.threeValleys);
      if (j.skiDays) setSkiDays(j.skiDays);
      if (j.equipment != null) setEquipment(j.equipment);
      if (j.transfer != null) setTransfer(j.transfer);
      if (j.flights != null) setFlights(j.flights);
      if (j.airport) { setAirport(j.airport); setOutAirport(j.airport === "LYS" ? "LYS" : ""); }
      if (j.clientName) setClientName(j.clientName);
      setLang(j.lang);
      setPicked([]);
      // search once the dates are in state (the button reads them from state)
      if (j.checkin && j.checkout) setTimeout(() => document.getElementById("qb-load")?.click(), 50);
      else if (j.flexible) {
        const sizes = j.guestsOptions.length ? j.guestsOptions : [j.guests || 2];
        if (j.guestsOptions.length) setGuests(sizes[0]);
        setScanning(true);
        try {
          const res = await Promise.all(sizes.map(async g => {
            const r2 = await authFetch("/api/quote-assist", { method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "scan", from: j.flexible!.from, to: j.flexible!.to, nights: j.flexible!.nights, guests: g, noSaturday: j.noSaturday, noBunkBeds: j.noBunkBeds }) });
            const s2 = await r2.json().catch(() => null);
            return { guests: g, options: (s2?.ok && Array.isArray(s2.options) ? s2.options : []) as ScanOpt[] };
          }));
          setScans(res);
        } finally { setScanning(false); }
      }
    } finally { setAsking(false); }
  };

  const takeOption = (g: number, o: ScanOpt) => {
    pendingPick.current = o.apartmentId;
    setCheckin(o.checkin); setCheckout(o.checkout); setGuests(g); setMade(null);
    setTimeout(() => { document.getElementById("qb-load")?.click(); document.getElementById("qb-load")?.scrollIntoView({ behavior: "smooth", block: "center" }); }, 50);
  };

  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));
  const chosen = picked.map(id => free?.find(f => f.id === id)).filter(Boolean) as Free[];
  const cap = chosen.reduce((s, f) => s + (f.max_guests || 0), 0);
  const aptTotal = chosen.reduce((s, f) => s + f.total, 0);
  // agency apartments are let Saturday to Saturday only: other dates show only ours (Idan, 10.12.2026)
  const sat = (d: string) => !!d && new Date(d + "T12:00:00Z").getUTCDay() === 6;
  const satWeek = sat(checkin) && sat(checkout);
  const mine = (f: Free) => (f.cut ? Math.round(f.total * f.cut) : null);
  const shown = (free || [])
    .filter(f => (seller && !satWeek ? !f.isLaCime : true))
    .filter(f => kind === "all" || (kind === "agency") === f.isLaCime)
    // a seller sees, among the apartments that fit the group: on Saturday-to-Saturday dates the agency
    // apartments first, cheapest first (Idan, 10.12.2026: "top priority almost always"); then what pays him most
    .sort((a, b) => (seller
      ? Number((b.max_guests || 0) >= guests) - Number((a.max_guests || 0) >= guests)
        || (satWeek ? Number(b.isLaCime) - Number(a.isLaCime) || (a.isLaCime && b.isLaCime ? a.total - b.total : 0) : 0)
        || (mine(b) ?? -1) - (mine(a) ?? -1)
      : 0));
  // ready-made picks over the apartments shown: one apartment for everyone, the cheapest mix, and (sellers) what pays most
  const ideas = (() => {
    if (!free || !shown.length) return [] as { label: string; ids: string[]; total: number; cap: number; my: number }[];
    const out: { label: string; ids: string[]; total: number; cap: number; my: number }[] = [];
    const sum = (l: Free[]) => ({ ids: l.map(f => f.id), total: l.reduce((s, f) => s + f.total, 0), cap: l.reduce((s, f) => s + (f.max_guests || 0), 0), my: l.reduce((s, f) => s + (mine(f) ?? 0), 0) });
    const fit = shown.filter(f => (f.max_guests || 0) >= guests).sort((a, b) => a.total - b.total);
    if (fit[0]) out.push({ label: "דירה אחת לכולם, הכי זולה", ...sum([fit[0]]) });
    if (!fit.length || guests > 4) {
      // cheapest per bed first, until everyone has a bed
      const mix: Free[] = [];
      for (const f of [...shown].filter(f => f.max_guests > 0).sort((a, b) => a.total / a.max_guests - b.total / b.max_guests)) {
        if (mix.reduce((s, x) => s + x.max_guests, 0) >= guests) break;
        mix.push(f);
      }
      const m = sum(mix);
      if (mix.length > 1 && m.cap >= guests && (!fit[0] || m.total < fit[0].total)) out.push({ label: `הכי זול לכולם (${mix.length} דירות)`, ...m });
    }
    if (seller) {
      const best = [...fit].sort((a, b) => (mine(b) ?? 0) - (mine(a) ?? 0))[0];
      if (best && mine(best) && best.id !== fit[0]?.id) out.push({ label: "הכי משתלם לך", ...sum([best]) });
    }
    return out;
  })();
  const myTotal = chosen.reduce((s, f) => s + (mine(f) ?? 0), 0);

  const create = async () => {
    setError(""); setMade(null);
    if (!chosen.length) { setError("בחר לפחות דירה אחת"); return; }
    if (cap < guests && !confirm(`בדירות שבחרת יש מקום ל-${cap} אנשים, ובקבוצה ${guests}. ליצור הצעה בכל זאת?`)) return;
    setBusy(true);
    try {
      const r = await authFetch(api, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create", checkin, checkout, guests, pick: picked,
          skipass, skiDays, skiArea: threeValleys ? "trois_vallees" : "val_thorens", equipment, transfer, flights,
          airport: flights ? airport : outAirport, returnAirport: transfer ? retAirport : "", transferTotal: transfer ? Number(transferTotal) || 0 : 0,
          clientName, contact: phone, lang,
        }),
      });
      const j: Made | null = await r.json().catch(() => null);
      if (!j?.ok || !j.proposalId) { setError(j?.message || j?.reason || "יצירת ההצעה נכשלה"); return; }
      setMade(j);
    } finally { setBusy(false); }
  };

  const link = made?.proposalId ? `https://skisharebook.com/p/${made.proposalId}` : "";
  const waDigits = phone.replace(/\D/g, "").replace(/^0/, "972");
  const waText = lang === "en" ? `Here is your ski holiday quote:\n${link}` : `הנה הצעת המחיר לחופשת הסקי:\n${link}`;

  return (
    <div dir="rtl">
      <div className="mb-6">
        <h1 className="text-2xl font-black text-gray-900">{seller ? "בונה הצעות" : "בונה הצעות לקבוצות"}</h1>
        <p className="text-gray-500 text-sm mt-1">{seller
          ? "תאריכים ומספר אנשים, ומיד רואים את הדירות הפנויות, מסודרות לפי הרווח שלך. מסמנים דירה, סקי פס, טיסה, ומקבלים הצעה עם לינק לשלוח ללקוח."
          : "בוחרים תאריכים, מסמנים את הדירות שרוצים לשלב, ומקבלים הצעה מלאה עם סקי פס, ציוד, הסעה וקישורי תשלום. שום דבר לא נשלח ללקוח, אתה מקבל את הלינק."}</p>
      </div>

      {/* 0. AI helper */}
      <div className="bg-gradient-to-l from-violet-50 to-blue-50 rounded-2xl border border-violet-100 p-5 mb-5">
        <b className="text-gray-900 text-sm">✨ עוזר AI: הדבק הודעה של לקוח, או כתוב בקצרה מה הוא רוצה</b>
        <textarea className={`${input} mt-2 min-h-[84px]`} value={askText} onChange={e => setAskText(e.target.value)}
          placeholder="לדוגמה: זוג, שבוע בסוף ינואר, צריכים טיסות ומזוודה, בלי ציוד" />
        <div className="flex items-center gap-3 mt-2 flex-wrap">
          <button onClick={ask} disabled={asking || askText.trim().length < 3} className="bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white font-bold rounded-xl px-5 py-2 text-sm">
            {asking ? "קורא את ההודעה…" : "מלא לי את ההצעה"}
          </button>
          {assist && <button onClick={() => { setAskText(""); setAssist(null); setScans(null); }} className="text-xs text-gray-500 underline">נקה</button>}
        </div>
        {assist && (
          <div className="mt-3 text-sm text-gray-800 flex flex-col gap-1.5">
            {assist.summary && <div><b>מה הלקוח רוצה:</b> {assist.summary}</div>}
            {assist.datesGuessed && <div className="text-amber-700">⚠️ הלקוח לא נתן תאריכים מדויקים, בחרתי שבוע שמתאים. כדאי לוודא איתו.</div>}
            {!assist.checkin && !assist.flexible && <div className="text-amber-700">⚠️ אין תאריכים בהודעה. בחר תאריכים למטה כדי לראות דירות.</div>}
            {assist.flexible && <div><b>תאריכים גמישים:</b> {dm(assist.flexible.from)}–{dm(assist.flexible.to)}, {assist.flexible.nights} לילות{assist.noSaturday ? " · בלי כניסה/יציאה בשבת" : ""}{assist.noBunkBeds ? " · בלי מיטות קומתיים" : ""}</div>}
            {assist.notes.length > 0 && <div><b>שים לב:</b> {assist.notes.join(" · ")}</div>}
            {assist.missing.length > 0 && <div><b>לשאול את הלקוח:</b><ul className="list-disc mr-5">{assist.missing.map(m => <li key={m}>{m}</li>)}</ul></div>}
          </div>
        )}
      </div>

      {(scanning || scans) && (
        <div className="bg-white rounded-2xl border border-violet-100 shadow-sm p-5 mb-5">
          <b className="text-gray-900">✨ האפשרויות הכי זולות בתקופה (לינה בלבד)</b>
          {scanning && <p className="text-sm text-gray-500 mt-2">סורק את כל התקופה…</p>}
          {scans?.map(s => (
            <div key={s.guests} className="mt-3">
              <div className="text-sm font-bold text-violet-800 mb-1.5">ל-{s.guests} אנשים</div>
              {!s.options.length ? <p className="text-sm text-gray-400">לא נמצאה דירה פנויה שמתאימה</p> : (
                <div className="flex flex-col gap-1.5">
                  {s.options.map(o => (
                    <div key={o.apartmentId + o.checkin} className="flex items-center justify-between gap-3 text-sm rounded-xl border border-gray-100 px-3 py-2 hover:bg-violet-50/40">
                      <div className="min-w-0">
                        <div className="font-semibold text-gray-900 truncate">{o.name}</div>
                        <div className="text-xs text-gray-500">{dow(o.checkin)} {dm(o.checkin)} – {dow(o.checkout)} {dm(o.checkout)} · {o.nights} לילות · עד {o.maxGuests} · {o.agency ? "סוכנות" : "שלנו"}</div>
                      </div>
                      <div className="text-left flex-shrink-0">
                        <div className="font-black">{eur(o.total)}</div>
                        <div className="text-[11px] text-gray-500">{eur(o.perPerson)} לאדם</div>
                      </div>
                      <button onClick={() => takeOption(s.guests, o)} className="bg-violet-600 text-white text-xs font-bold rounded-lg px-3 py-1.5 flex-shrink-0">בנה הצעה</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 1. dates and group */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-5 grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
        <label className="text-sm font-semibold text-gray-700">הגעה<input type="date" className={input} value={checkin} onChange={e => setCheckin(e.target.value)} /></label>
        <label className="text-sm font-semibold text-gray-700">עזיבה<input type="date" className={input} value={checkout} min={checkin || undefined} onChange={e => setCheckout(e.target.value)} /></label>
        <label className="text-sm font-semibold text-gray-700">כמה אנשים<input type="number" min={1} max={40} className={input} value={guests} onChange={e => setGuests(Math.max(1, Math.min(40, Number(e.target.value) || 1)))} /></label>
        <button id="qb-load" onClick={load} disabled={loading} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold rounded-xl py-2.5 text-sm">
          {loading ? "בודק זמינות…" : free ? "רענן דירות" : "הצג דירות פנויות"}
        </button>
        {nights > 0 && <div className="col-span-2 md:col-span-4 text-xs text-gray-500">{nights} לילות</div>}
      </div>

      {error && <div className="mb-5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3">{error}</div>}

      {free && (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
          {/* 2. apartments */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100 flex-wrap">
              <b className="text-gray-900">{shown.length} דירות פנויות</b>
              {seller && !satWeek && <span className="text-xs text-gray-500 w-full order-last">לא שבת עד שבת, אז מוצגות רק הדירות שלנו (דירות הסוכנות רק משבת לשבת).</span>}
              <div className={`flex gap-1.5 ${seller && !satWeek ? "hidden" : ""}`}>
                {([["all", "הכל"], ["own", "שלנו"], ["agency", "סוכנות"]] as const).map(([k, l]) => (
                  <button key={k} onClick={() => setKind(k)} className={`text-xs font-bold px-3 py-1.5 rounded-full ${kind === k ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"}`}>{l}</button>
                ))}
              </div>
            </div>
            {ideas.length > 0 && (
              <div className="px-5 py-3 border-b border-gray-100 bg-violet-50/40 flex flex-col gap-2">
                <b className="text-xs text-violet-800">✨ אפשרויות מוכנות ל-{guests} אנשים</b>
                {ideas.map(o => (
                  <div key={o.label} className="flex items-center justify-between gap-3 text-sm bg-white rounded-xl border border-violet-100 px-3 py-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-gray-900">{o.label}</div>
                      <div className="text-xs text-gray-500 truncate">{o.ids.map(id => free?.find(f => f.id === id)?.name).join(" + ")} · מקום ל-{o.cap}</div>
                    </div>
                    <div className="text-left flex-shrink-0">
                      <div className="font-black">{eur(o.total)}</div>
                      <div className="text-[11px] text-gray-500">לינה · {eur(o.total / Math.max(guests, 1))} לאדם{seller && o.my ? ` · לך ${eur(o.my)}` : ""}</div>
                    </div>
                    <button onClick={() => setPicked(o.ids)} className="bg-violet-600 text-white text-xs font-bold rounded-lg px-3 py-1.5 flex-shrink-0">בחר</button>
                  </div>
                ))}
              </div>
            )}
            {!shown.length ? <div className="p-10 text-center text-gray-400 text-sm">אין דירות פנויות בתאריכים האלה</div> : (
              <div className="divide-y divide-gray-50">
                {shown.map((f, i) => {
                  const on = picked.includes(f.id);
                  const my = mine(f);
                  return (
                    <label key={f.id} className={`flex items-center gap-3 px-5 py-3 cursor-pointer ${on ? "bg-blue-50/60" : "hover:bg-gray-50"}`}>
                      <input type="checkbox" checked={on} onChange={() => toggle(f.id)} className="w-5 h-5 accent-blue-600 flex-shrink-0" />
                      {f.image ? <img src={f.image} alt="" className="w-14 h-14 rounded-lg object-cover flex-shrink-0" /> : <div className="w-14 h-14 rounded-lg bg-gray-100 flex-shrink-0" />}
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-gray-900 text-sm truncate">{f.name}</div>
                        <div className="text-xs text-gray-500">עד {f.max_guests} אנשים{f.beds && f.isLaCime ? ` · ${f.beds} חדרי שינה` : ""} · {SOURCE[f.priceSource] || f.priceSource}</div>
                        {seller && satWeek && f.isLaCime && (f.max_guests || 0) >= guests && (
                          <div className="text-xs mt-0.5"><span className="rounded-full bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5">עדיפות ראשונה: שבוע שבת–שבת</span></div>
                        )}
                        {seller && my != null && (
                          <div className="text-xs mt-0.5"><span className="text-gray-500">הרווח שלך ({f.isLaCime ? `${Math.round((f.cut || 0) / (1 - 1 / AGENCY_MARKUP) * 100)}% מהרווח` : `${Math.round((f.cut || 0) * 100)}%`}) </span><b className="text-emerald-700">{eur(my)}</b>{i === 0 && (f.max_guests || 0) >= guests && <span className="mr-1.5 rounded-full bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5">הכי משתלם לך</span>}</div>
                        )}
                      </div>
                      <div className="text-left flex-shrink-0">
                        <div className="font-black text-gray-900">{eur(f.total)}</div>
                        <div className="text-[11px] text-gray-500">{eur(f.per_night)} ללילה</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. the quote */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col gap-4 lg:sticky lg:top-6">
            <div>
              <b className="text-gray-900">הדירות שנבחרו ({chosen.length})</b>
              {chosen.length ? (
                <ul className="mt-2 text-sm text-gray-700 flex flex-col gap-1">
                  {chosen.map((f, i) => <li key={f.id} className="flex justify-between gap-2"><span className="truncate">{i + 1}. {f.name} ({f.max_guests})</span><span className="font-bold">{eur(f.total)}</span></li>)}
                </ul>
              ) : <p className="text-sm text-gray-400 mt-1">סמן דירות ברשימה</p>}
              {chosen.length > 0 && (
                <div className={`mt-2 text-sm font-bold ${cap >= guests ? "text-emerald-600" : "text-amber-600"}`}>
                  מקום ל-{cap} מתוך {guests} אנשים · לינה {eur(aptTotal)}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 text-sm border-t border-gray-100 pt-4">
              <label className="flex items-center gap-2"><input type="checkbox" checked={skipass} onChange={e => setSkipass(e.target.checked)} className="accent-blue-600" /> סקי פס</label>
              {skipass && <label className="flex items-center gap-2 mr-6 text-gray-600"><input type="checkbox" checked={threeValleys} onChange={e => setThreeValleys(e.target.checked)} className="accent-blue-600" /> שלושת העמקים</label>}
              {(skipass || equipment) && (
                <label className="flex items-center gap-2 mr-6 text-gray-600">ימי סקי
                  <select className="border border-gray-200 rounded-lg px-2 py-1 text-sm" value={skiDays} onChange={e => setSkiDays(Number(e.target.value))}>
                    <option value={0}>אוטומטי ({Math.max(nights - 1, 0)})</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              )}
              <label className="flex items-center gap-2"><input type="checkbox" checked={equipment} onChange={e => setEquipment(e.target.checked)} className="accent-blue-600" /> ציוד סקי</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={transfer} onChange={e => setTransfer(e.target.checked)} className="accent-blue-600" /> הסעה משדה התעופה</label>
              {transfer && !flights && (
                <div className="mr-6 grid grid-cols-2 gap-2 text-gray-600">
                  <label className="text-xs">הלוך מ-<select className={input} value={outAirport} onChange={e => setOutAirport(e.target.value)}><option value="">ז׳נבה</option><option value="LYS">ליון</option></select></label>
                  <label className="text-xs col-span-2">מחיר לכל הקבוצה (ריק = מחיר אוטומטי)<input type="number" min={0} className={input} placeholder="€" value={transferTotal} onChange={e => setTransferTotal(e.target.value)} /></label>
                  <label className="text-xs">חזור ל-<select className={input} value={retAirport} onChange={e => setRetAirport(e.target.value)}><option value="">אותו שדה</option><option value="GVA">ז׳נבה</option><option value="LYS">ליון</option></select></label>
                </div>
              )}
              <label className="flex items-center gap-2"><input type="checkbox" checked={flights} onChange={e => setFlights(e.target.checked)} className="accent-blue-600" /> טיסות ישירות</label>
              {flights && (
                <select className={input} value={airport} onChange={e => setAirport(e.target.value)}>
                  <option value="">השדה הזול (ז׳נבה או ליון)</option><option value="GVA">ז׳נבה</option><option value="LYS">ליון</option>
                </select>
              )}
            </div>

            {chosen.length > 0 && (
              <QuotePreview checkin={checkin} checkout={checkout} nights={nights} guests={guests} aptTotal={aptTotal} myCut={seller ? myTotal : 0}
                skipass={skipass} threeValleys={threeValleys} skiDays={skiDays} equipment={equipment}
                transfer={transfer} outAirport={flights ? "" : outAirport} transferTotal={!flights && transfer ? Number(transferTotal) || 0 : 0}
                flights={flights} flightAirport={airport} />
            )}

            <div className="flex flex-col gap-2 border-t border-gray-100 pt-4">
              <input className={input} placeholder="שם הלקוח" value={clientName} onChange={e => setClientName(e.target.value)} />
              <input className={input} placeholder="טלפון (לא חובה)" dir="ltr" value={phone} onChange={e => setPhone(e.target.value)} />
              <select className={input} value={lang} onChange={e => setLang(e.target.value as "he" | "en")}>
                <option value="he">הצעה בעברית</option><option value="en">הצעה באנגלית</option>
              </select>
            </div>

            <button onClick={create} disabled={busy || !chosen.length} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl py-3">
              {busy ? (flights ? "בונה הצעה ובודק טיסות… (עד 2 דקות)" : "בונה הצעה…") : "צור הצעת מחיר"}
            </button>

            {made?.ok && link && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm flex flex-col gap-2">
                <b className="text-emerald-800">ההצעה מוכנה{made.proposalNumber ? ` · ${made.proposalNumber}` : ""}</b>
                {made.total != null && <div className="text-gray-800">סה״כ {eur(made.total)}{made.perPerson ? ` · ${eur(made.perPerson)} לאדם` : ""}</div>}
                <div className="flex flex-wrap gap-2 mt-1">
                  <a href={link} target="_blank" rel="noreferrer" className="bg-white border border-gray-200 rounded-lg px-3 py-1.5 font-bold text-gray-800">פתח</a>
                  <button onClick={() => navigator.clipboard?.writeText(link).catch(() => {})} className="bg-white border border-gray-200 rounded-lg px-3 py-1.5 font-bold text-gray-800">העתק לינק</button>
                  {waDigits.length >= 9 && (
                    <a href={`https://wa.me/${waDigits}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noreferrer" className="bg-emerald-600 text-white rounded-lg px-3 py-1.5 font-bold">שלח בוואטסאפ שלי</a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
