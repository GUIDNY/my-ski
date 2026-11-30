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
};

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
    if (r.ok) alert(r.j.warning || `ההזמנה נוצרה: ${r.j.transfer?.winteride_ref ?? "—"}${r.j.transfer?.winteride_status ? `\nסטטוס ב-Winteride: ${r.j.transfer.winteride_status}` : ""}${r.j.priceDiffers ? `\n⚠️ המחיר שחזר (${eur(r.j.totalCents)}) שונה ממה שאישרת` : ""}`);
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

  const reject = async (t: Transfer) => {
    if (!confirm(`לדחות את הבקשה של ${t.customer_name}?`)) return;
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
        </p>
      </div>

      {loading ? (
        <div className="text-center py-20 text-gray-400">טוען...</div>
      ) : !transfers.length ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-gray-100 text-gray-500">אין בקשות הסעה עדיין</div>
      ) : (
        <div className="space-y-3">
          {transfers.map(t => {
            const st = droppedByWinteride(t) ? STATUS.dropped : awaitsWinteride(t) ? STATUS.waiting : STATUS[t.status ?? "pending"] ?? STATUS.pending;
            return (
              <div key={t.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <div className="flex flex-col md:flex-row md:items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-black text-gray-900">{t.customer_name}</span>
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${st.cls}`}>{st.label}</span>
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
                    {t.notes && <p className="text-xs text-gray-400 mt-1">הערות: {t.notes}</p>}
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    {(!t.status || t.status === "pending") && (
                      <>
                        <button onClick={() => approve(t)} disabled={busy === t.id}
                          className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm px-4 py-2 rounded-xl transition">
                          {busy === t.id ? "מעבד…" : "אשר והזמן ב-Winteride"}
                        </button>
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
