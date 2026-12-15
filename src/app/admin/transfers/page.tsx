"use client";
import { useEffect, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { awaitsWinteride, droppedByWinteride } from "@/lib/order-transfer";

type Transfer = {
  id: string;
  created_at: string;
  direction: "outbound" | "return" | "both";
  outbound_flight: string | null;
  outbound_date: string | null;
  outbound_time: string | null;
  return_flight: string | null;
  return_date: string | null;
  return_time: string | null;
  airport: string | null;
  passengers: number;
  total_price: number | null;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  notes: string | null;
  status: string | null;
  resort_slug: string | null;
  vehicle_class: string | null;
  vehicle_class_id: string | null;
  luggage: number | null;
  ski: number | null;
  supplements: string[] | null;
  quote_snapshot: { outbound?: { supplements: { id: string; name: string }[] } | null; return?: { supplements: { id: string; name: string }[] } | null } | null;
  winteride_ref: string | null;
  winteride_status: string | null;
  order_id?: string | null;
  // Idan 15.12.2026: the customer's card (held in PayPlus until approval) and rides booked by hand
  pay_status?: string | null;
  pay_amount?: number | null;
  pay_currency?: string | null;
  pay_card?: string | null;
  supplier?: string | null;
  supplier_ref?: string | null;
  supplier_cost?: number | null;
};

const PAY: Record<string, { label: string; cls: string }> = {
  held:     { label: "💳 אשראי שמור, לא חויב", cls: "bg-violet-100 text-violet-700" },
  charging: { label: "💳 בחיוב… לבדוק ב-PayPlus", cls: "bg-red-100 text-red-600" },
  failed:   { label: "💳 החיוב נכשל", cls: "bg-red-100 text-red-600" },
  charged:  { label: "💳 חויב ✓", cls: "bg-emerald-100 text-emerald-700" },
};
const money = (t: Transfer) => (t.pay_amount ? `${t.pay_currency === "EUR" ? "€" : "₪"}${Number(t.pay_amount).toLocaleString("en-US")}` : "");
const cardFirst = (t: Transfer) => (t.pay_status === "held" || t.pay_status === "failed" || t.pay_status === "charging") && t.status !== "rejected" && t.status !== "cancelled" ? 0 : 1;

const EMPTY_MANUAL = { customer_name: "", customer_phone: "", customer_email: "", direction: "both", airport: "GVA", passengers: "2",
  outbound_date: "", outbound_time: "", outbound_flight: "", return_date: "", return_time: "", return_flight: "",
  total_price: "", supplier: "Cool Runnings", supplier_ref: "", supplier_cost: "", notes: "" };

const SUPPLEMENT_LABELS: Record<string, string> = {
  "Additional stop": "עצירה נוספת",
  "Baby seat (0–13 kg)": "כיסא תינוק",
  "Booster seat (15–36 kg)": "בוסטר",
};

function supplementNames(t: Transfer): string[] {
  if (!t.supplements?.length) return [];
  const catalog = [...(t.quote_snapshot?.outbound?.supplements ?? []), ...(t.quote_snapshot?.return?.supplements ?? [])];
  return t.supplements.map(id => {
    const name = catalog.find(s => s.id === id)?.name;
    return name ? (SUPPLEMENT_LABELS[name] ?? name) : id;
  });
}

const STATUS: Record<string, { label: string; cls: string }> = {
  pending:   { label: "ממתין לאישור", cls: "bg-amber-100 text-amber-700" },
  waiting:   { label: "הוזמן, מחכה לאישור Winteride", cls: "bg-amber-100 text-amber-700" },
  dropped:   { label: "⚠️ בוטל או נדחה ב-Winteride", cls: "bg-red-100 text-red-600" },
  confirmed: { label: "הוזמן ב-Winteride ✓", cls: "bg-emerald-100 text-emerald-700" },
  draft:     { label: "טיוטה מדף ההזמנות", cls: "bg-blue-100 text-blue-700" },
  booking:   { label: "בתהליך הזמנה", cls: "bg-amber-100 text-amber-700" },
  check:     { label: "לבדוק ב-Winteride", cls: "bg-red-100 text-red-600" },
  rejected:  { label: "נדחה", cls: "bg-gray-100 text-gray-500" },
  cancelled: { label: "בוטל", cls: "bg-red-100 text-red-600" },
};

const fmt = (s: string | null) => (s ? new Date(s + "T12:00:00").toLocaleDateString("he-IL", { day: "numeric", month: "short" }) : "—");
const DIRECTION_LABEL: Record<string, string> = { outbound: "הלוך (שדה → ואל טורנס)", return: "חזור (ואל טורנס → שדה)", both: "הלוך וחזור" };

export default function TransfersAdmin() {
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [manual, setManual] = useState<typeof EMPTY_MANUAL | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const r = await authFetch("/api/transfers");
    setTransfers(await r.json());
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const eur = (cents: number) => `€${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  const approveCall = async (t: Transfer, body: Record<string, unknown>) => {
    try {
      const r = await authFetch(`/api/transfers/${t.id}/approve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return { ok: r.ok, offline: false, j: await r.json().catch(() => ({ error: `שגיאה ${r.status}` })) };
    } catch {
      return { ok: false, offline: true, j: { error: "אין חיבור לאתר" } };
    }
  };

  // today's price first, then a real booking only after the admin confirms that price
  const approve = async (t: Transfer) => {
    setBusy(t.id);
    const p = await approveCall(t, { action: "preview" });
    if (!p.ok) { setBusy(null); alert(`אי אפשר להזמין: ${p.j.error}`); return; }
    const total = Number(p.j.totalCents), asked = Number(t.total_price) || 0;
    const ok = confirm([
      `לאשר ולהזמין בפועל ב-Winteride עבור ${t.customer_name}?`,
      `המחיר עכשיו: ${eur(total)}${asked ? ` · בבקשה של הלקוח: €${asked}` : ""}`,
      asked && total > asked * 100 + 50 ? `⚠️ המחיר גבוה ב-${eur(total - asked * 100)} ממה שהלקוח ראה.` : "",
      p.j.bookings > 1 ? "יהיו שתי הזמנות נפרדות, אחת לכל כיוון." : "",
      p.j.onRequest ? "ההזמנה תחכה לאישור של Winteride." : "",
      "זו הזמנה אמיתית ומחייבת, והיא עשויה להיות מחויבת במסגרת האשראי של SkiShare.",
    ].filter(Boolean).join("\n"));
    if (!ok) { setBusy(null); return; }
    const r = await approveCall(t, { action: "book", totalCents: total, onRequest: p.j.onRequest === true });
    setBusy(null);
    if (r.ok) alert(r.j.warning || `ההזמנה נוצרה: ${r.j.transfer?.winteride_ref ?? "—"}${r.j.transfer?.winteride_status ? `\nסטטוס ב-Winteride: ${r.j.transfer.winteride_status}` : ""}${r.j.priceDiffers ? `\n⚠️ המחיר שחזר (${eur(r.j.totalCents)}) שונה ממה שאישרת` : ""}${r.j.charged ? "\n💳 האשראי של הלקוח חויב" : ""}${r.j.chargeError ? `\n⚠️ האשראי לא חויב: ${r.j.chargeError}` : ""}`);
    else alert(r.offline ? "החיבור נקטע. ייתכן שההזמנה נוצרה: לא לנסות שוב לפני שבודקים ב-Winteride" : r.j.error);
    load();
  };

  const resolve = async (t: Transfer, action: "reopen" | "found") => {
    let ref = "";
    if (action === "found") {
      ref = (prompt("מספרי ההזמנה ב-Winteride (כמה מספרים: עם פסיק ורווח ביניהם):", t.winteride_ref ?? "") || "").split(",").map(x => x.trim()).filter(Boolean).join(", ");
      if (!ref) return;
    } else if (!confirm("בדקת ב-Winteride (My bookings) שההסעה הזו לא קיימת?\nאם היא קיימת ותזמין שוב, תהיה הזמנה כפולה.")) return;
    setBusy(t.id);
    const r = await approveCall(t, { action, ref });
    setBusy(null);
    if (!r.ok) alert(r.j.error);
    load();
  };

  // booked by hand with another supplier (Cool Runnings and the like)
  const bookedByHand = async (t: Transfer) => {
    const supplier = (prompt("אצל איזה ספק הוזמן? (למשל Cool Runnings)", "Cool Runnings") || "").trim();
    if (!supplier) return;
    const ref = (prompt("מספר הזמנה אצל הספק (אפשר להשאיר ריק):", "") || "").trim();
    const cost = Number((prompt("כמה זה עלה לנו, ביורו? (אפשר להשאיר ריק)", "") || "").replace(/[^\d.]/g, ""));
    const charge = t.pay_status === "held" && confirm(`לחייב עכשיו את האשראי של ${t.customer_name} (${money(t)})?`);
    setBusy(t.id);
    const r = await approveCall(t, { action: "manual", supplier, ref, cost, charge });
    setBusy(null);
    if (!r.ok) alert(r.j.error);
    else if (r.j.chargeError) alert(`נשמר, אבל האשראי לא חויב: ${r.j.chargeError}`);
    load();
  };

  const charge = async (t: Transfer) => {
    if (!confirm(`לחייב את האשראי של ${t.customer_name}: ${money(t)}?`)) return;
    setBusy(t.id);
    const r = await approveCall(t, { action: "charge" });
    setBusy(null);
    alert(r.ok ? "חויב ✓" : r.j.error);
    load();
  };

  const saveManual = async () => {
    if (!manual) return;
    setSaving(true);
    try {
      const r = await authFetch("/api/transfers/manual", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(manual) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { alert(j.error || `שגיאה ${r.status}`); return; }
      setManual(null);
      load();
    } finally {
      setSaving(false);
    }
  };

  const reject = async (t: Transfer) => {
    if (!confirm(`לדחות את הבקשה של ${t.customer_name}?${t.pay_status === "held" ? "\nהאשראי לא יחויב. ההחזקה ב-PayPlus תשתחרר מעצמה (אפשר גם לבטל אותה ב-PayPlus)." : ""}`)) return;
    setBusy(t.id);
    await authFetch(`/api/transfers/${t.id}/reject`, { method: "POST" });
    setBusy(null); load();
  };

  const cancelBooking = async (t: Transfer) => {
    if (!confirm(`לבטל את ההזמנה שכבר אושרה מול Winteride (${t.winteride_ref})? זו פעולה אמיתית.`)) return;
    setBusy(t.id);
    const res = await authFetch(`/api/transfers/${t.id}/cancel-booking`, { method: "POST" });
    const j = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) alert(`שגיאה: ${j.error || "לא הצלחנו לבטל"}`);
    load();
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-black text-gray-900">הסעות</h1>
        <p className="text-gray-500 text-sm mt-1">
          בקשות הסעה מהאתר. <strong>אישור</strong> יוצר הזמנה אמיתית ומחייבת מול Winteride — לא לפני שווידאתם את הפרטים.
          {" "}מי שהשאיר אשראי מופיע למעלה. האשראי מחויב רק כשמאשרים.
        </p>
        <button onClick={() => setManual(manual ? null : { ...EMPTY_MANUAL })}
          className="mt-3 bg-gray-900 hover:bg-black text-white font-bold text-sm px-4 py-2 rounded-xl transition">
          {manual ? "סגור" : "+ הסעה שהוזמנה ידנית (Cool Runnings וכו׳)"}
        </button>
      </div>

      {manual && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 mb-6 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          {([
            ["customer_name", "שם הלקוח"], ["customer_phone", "טלפון"], ["customer_email", "מייל"], ["passengers", "נוסעים"],
            ["outbound_date", "הלוך: תאריך", "date"], ["outbound_time", "הלוך: שעה", "time"], ["outbound_flight", "הלוך: טיסה"], ["supplier", "ספק"],
            ["return_date", "חזור: תאריך", "date"], ["return_time", "חזור: שעה", "time"], ["return_flight", "חזור: טיסה"], ["supplier_ref", "מספר הזמנה אצל הספק"],
            ["total_price", "מחיר ללקוח €"], ["supplier_cost", "עלות לנו €"], ["notes", "הערות"],
          ] as [keyof typeof EMPTY_MANUAL, string, string?][]).map(([k, label, type]) => (
            <label key={k} className="flex flex-col gap-1">
              <span className="text-gray-500">{label}</span>
              <input type={type ?? "text"} value={manual[k]} onChange={e => setManual({ ...manual, [k]: e.target.value })}
                className="border border-gray-200 rounded-lg px-3 py-2" />
            </label>
          ))}
          <label className="flex flex-col gap-1">
            <span className="text-gray-500">כיוון</span>
            <select value={manual.direction} onChange={e => setManual({ ...manual, direction: e.target.value })} className="border border-gray-200 rounded-lg px-3 py-2">
              <option value="both">הלוך וחזור</option><option value="outbound">רק הלוך</option><option value="return">רק חזור</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-gray-500">שדה תעופה</span>
            <select value={manual.airport} onChange={e => setManual({ ...manual, airport: e.target.value })} className="border border-gray-200 rounded-lg px-3 py-2">
              <option value="GVA">ז׳נבה</option><option value="LYS">ליון</option><option value="CMF">שמברי</option>
            </select>
          </label>
          <div className="col-span-2 md:col-span-4">
            <button onClick={saveManual} disabled={saving} className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold px-4 py-2 rounded-xl">
              {saving ? "שומר…" : "שמור הסעה"}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-center py-20 text-gray-400">טוען...</div>
      ) : !transfers.length ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-gray-100 text-gray-500">אין בקשות הסעה עדיין</div>
      ) : (
        <div className="space-y-3">
          {[...transfers].sort((a, b) => cardFirst(a) - cardFirst(b)).map(t => {
            const st = t.supplier && t.status === "confirmed" ? { label: `הוזמן ידנית · ${t.supplier} ✓`, cls: "bg-emerald-100 text-emerald-700" }
              : droppedByWinteride(t) ? STATUS.dropped : awaitsWinteride(t) ? STATUS.waiting : STATUS[t.status ?? "pending"] ?? STATUS.pending;
            const pay = t.pay_status ? PAY[t.pay_status] : null;
            return (
              <div key={t.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <div className="flex flex-col md:flex-row md:items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-black text-gray-900">{t.customer_name}</span>
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${st.cls}`}>{st.label}</span>
                      {pay && <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${pay.cls}`}>{pay.label}{money(t) ? ` · ${money(t)}` : ""}{t.pay_card ? ` · ${t.pay_card}` : ""}</span>}
                      {t.vehicle_class && <span className="text-xs font-mono bg-gray-100 text-gray-500 px-2 py-0.5 rounded">{t.vehicle_class}</span>}
                    </div>
                    <p className="text-sm text-gray-600">
                      {t.airport} ↔ ואל טורנס · {DIRECTION_LABEL[t.direction] ?? t.direction} · {t.passengers} נוסעים
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {t.direction !== "return" && <>הלוך: {fmt(t.outbound_date)} {t.outbound_time ?? ""} {t.outbound_flight ? `(${t.outbound_flight})` : ""} </>}
                      {t.direction !== "outbound" && <>· חזור: {fmt(t.return_date)} {t.return_time ?? ""} {t.return_flight ? `(${t.return_flight})` : ""}</>}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {t.total_price != null && <>€{t.total_price} · </>}
                      {t.customer_email && <>{t.customer_email} · </>}
                      {t.customer_phone}
                    </p>
                    {(t.luggage != null || t.ski != null || supplementNames(t).length > 0) && (
                      <p className="text-xs text-gray-400 mt-0.5">
                        {t.luggage != null && <>🧳 {t.luggage} · </>}
                        {t.ski != null && t.ski > 0 && <>🎿 {t.ski} · </>}
                        {supplementNames(t).map(n => <span key={n} className="inline-block bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full mr-1">{n}</span>)}
                      </p>
                    )}
                    {t.winteride_ref && <p className="text-xs text-blue-600 mt-1">Winteride ref: {t.winteride_ref}{t.winteride_status ? ` · ${t.winteride_status}` : ""}</p>}
                    {!t.winteride_ref && t.status === "check" && t.winteride_status && <p className="text-xs text-red-600 mt-1">{t.winteride_status}</p>}
                    {t.supplier && <p className="text-xs text-blue-600 mt-1">ספק: {t.supplier}{t.supplier_ref ? ` · ${t.supplier_ref}` : ""}{t.supplier_cost ? ` · עלות €${t.supplier_cost}` : ""}</p>}
                    {t.notes && <p className="text-xs text-gray-400 mt-1">הערות: {t.notes}</p>}
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    {(!t.status || t.status === "pending") && (
                      <>
                        <button onClick={() => approve(t)} disabled={busy === t.id}
                          className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm px-4 py-2 rounded-xl transition">
                          {busy === t.id ? "מעבד…" : "אשר והזמן ב-Winteride"}
                        </button>
                        {!t.order_id && (
                          <button onClick={() => bookedByHand(t)} disabled={busy === t.id}
                            className="border border-gray-200 text-gray-700 hover:bg-gray-50 font-medium text-sm px-3 py-2 rounded-xl transition">
                            הוזמן אצל ספק אחר
                          </button>
                        )}
                        <button onClick={() => reject(t)} disabled={busy === t.id}
                          className="border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium text-sm px-3 py-2 rounded-xl transition">
                          דחה
                        </button>
                      </>
                    )}
                    {!t.order_id && (t.status === "check" || t.status === "booking") && (
                      <>
                        <button onClick={() => resolve(t, "found")} disabled={busy === t.id}
                          className="border border-red-200 text-red-700 hover:bg-red-50 font-medium text-sm px-3 py-2 rounded-xl transition">הוזמנה, להזין מספר</button>
                        {!t.winteride_ref && (
                          <button onClick={() => resolve(t, "reopen")} disabled={busy === t.id}
                            className="border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium text-sm px-3 py-2 rounded-xl transition">לא הוזמנה, לפתוח שוב</button>
                        )}
                      </>
                    )}
                    {t.order_id && t.status !== "confirmed" && t.status !== "cancelled" && (
                      <a href="/admin/orders" className="border border-blue-200 text-blue-700 hover:bg-blue-50 font-medium text-sm px-3 py-2 rounded-xl transition">לדף ההזמנות</a>
                    )}
                    {t.status === "confirmed" && (t.pay_status === "held" || t.pay_status === "failed") && (
                      <button onClick={() => charge(t)} disabled={busy === t.id}
                        className="bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white font-bold text-sm px-4 py-2 rounded-xl transition">
                        💳 חייב אשראי
                      </button>
                    )}
                    {t.status === "confirmed" && t.winteride_ref && (
                      <button onClick={() => cancelBooking(t)} disabled={busy === t.id}
                        className="border border-red-200 text-red-600 hover:bg-red-50 font-medium text-sm px-3 py-2 rounded-xl transition">
                        בטל הזמנה
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
