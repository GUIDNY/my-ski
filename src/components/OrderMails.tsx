"use client";
import { useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import TrackLine from "@/app/admin/orders/TrackLine";

export type OrderMail = {
  kind: "stay" | "out" | "ret"; channel: "email" | "wa";
  state: "sent" | "sending" | "waiting" | "blocked" | "failed" | "unknown" | "missed";
  problem: string | null; detail: string; apartmentId: string | null; noTime: boolean;
  due: number | null; late: boolean; at: string | null; to: string; gaveUp: boolean; notApproved: boolean; canResend: boolean;
};

const NAME = { stay: "הודעת צ׳ק-אין לדירה", out: "הודעת צ׳ק-אין לטיסת הלוך", ret: "הודעת צ׳ק-אין לטיסת חזור" };
const SENT = { stay: "נשלחה הודעת צ׳ק-אין", out: "נשלחה הודעה: נפתח הצ׳ק-אין לטיסת הלוך", ret: "נשלחה הודעה: נפתח הצ׳ק-אין לטיסת חזור" };
const when = (t: string | number) => new Date(t).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" });
const hide = (m: string) => m.includes("@") ? m.replace(/^(.{1,2})[^@]*/, "$1•••") : `•••${m.slice(-4)}`;

function missing(m: OrderMail): string {
  switch (m.problem) {
    case "no_email": return "חסר המייל של הלקוח";
    case "no_phone": return "חסר מספר וואטסאפ תקין (נייד ישראלי או מספר עם + וקידומת מדינה)";
    case "no_time": return "חסרה שעת ההמראה בעריכת ההזמנה";
    case "too_long": return "הוראות הכניסה ארוכות מדי לוואטסאפ";
    case "no_apartment": return "צריך לבחור דירה בעריכת ההזמנה";
    case "agency": return "דירת סוכנות: צריך להוסיף הוראות כניסה בעריכת ההזמנה";
    case "key_code": return `חסר הקוד של הכספת${m.detail ? ` ב${m.detail}` : ""}`;
    case "check_unit": return `צריך לאשר את פרטי הדירה (${m.detail}). אפשר לכתוב את הכתובת בעריכת ההזמנה`;
    case "no_airline": return "צריך לבחור חברת תעופה בעריכת ההזמנה";
    case "no_flight": return "חסרים פרטי הטיסה בעריכת ההזמנה";
    default: return "";
  }
}

function Fill({ type, label, onSave }: { type: "email" | "text"; label: string; onSave: (v: string) => Promise<void> }) {
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="flex gap-2 mt-2" onSubmit={async e => { e.preventDefault(); if (!v.trim()) return; setBusy(true); try { await onSave(v.trim()); } finally { setBusy(false); } }}>
      <input type={type} dir="ltr" required value={v} onChange={e => setV(e.target.value)} placeholder={label} aria-label={label} autoComplete="off"
        className="min-w-0 flex-1 max-w-xs border border-gray-300 bg-white rounded-lg px-3 py-2 text-sm text-gray-900 text-right focus:outline-none focus:ring-2 focus:ring-blue-500" />
      <button disabled={busy} className="bg-gray-900 disabled:opacity-60 text-white font-bold text-sm px-4 rounded-lg">{busy ? "שומר…" : "שמירה"}</button>
    </form>
  );
}

/** The automatic emails and WhatsApps of an order: sent (Gmail sent it / WhatsApp accepted it), when it goes out, or what's missing */
export default function OrderMails({ orderId, mails, reload }: { orderId: string; mails?: OrderMail[]; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  if (!mails?.length) return null;
  const post = async (body: Record<string, unknown>) => {
    const r = await authFetch("/api/admin/guest-emails", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ order_id: orderId, ...body }) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    if (!r?.ok) { alert(j?.error || "השמירה נכשלה"); return; }
    if (j.started) await new Promise(res => setTimeout(res, 4000)); // Gmail's / WhatsApp's answer
    await reload();
  };
  const noEmail = mails.some(m => m.state === "blocked" && m.problem === "no_email");
  const box = mails.find(m => m.state === "blocked" && m.problem === "key_code");
  const isBad = (m: OrderMail) => ["blocked", "failed", "unknown", "missed"].includes(m.state);
  const sent = mails.filter(m => m.state === "sent").length;
  const bad = mails.filter(isBad);
  const later = mails.length - sent - bad.length;
  const why = Array.from(new Set(bad.map(m => m.problem === "no_email" ? "חסר מייל" : m.problem === "no_phone" ? "חסר וואטסאפ" : m.problem === "key_code" ? "חסר קוד כספת" : m.problem ? "חסרים פרטים" : "לא נשלחה")));
  const summary = [bad.length ? `${bad.length} לא יישלחו (${why.join(", ")})` : "", sent ? `${sent} נשלחו` : "", later ? `${later} מתוזמנות` : ""].filter(Boolean).join(" · ");
  return (
    <TrackLine label="הודעות ללקוח" summary={summary} warn={bad.length > 0} ok={!bad.length && sent > 0} open={open} onToggle={() => setOpen(v => !v)}>
      <div className="space-y-1 text-[12.5px]">
      {mails.map((m, i) => {
        const bad = ["blocked", "failed", "unknown", "missed"].includes(m.state);
        const by = m.channel === "wa" ? "בוואטסאפ" : "במייל";
        const name = `${NAME[m.kind]} (${by})`;
        return (
          <div key={`${m.kind}${m.channel}${i}`} className={m.state === "sent" ? "text-slate-600" : bad ? "text-amber-800" : "text-slate-500"}>
            {m.state === "sent" && <><span className="text-emerald-600">✓</span> {SENT[m.kind]} {by}{m.at ? ` · ${when(m.at)}` : ""}{m.to ? <span dir="ltr"> · {hide(m.to)}</span> : null}</>}
            {m.state === "sending" && <>{name}: בשליחה, מחכים לאישור</>}
            {m.state === "waiting" && <>{name}: {m.due && !m.late ? `תישלח ב-${when(m.due)}` : "תישלח בדקות הקרובות"}{m.noTime ? " (חסרה שעת המראה, אז חישבנו לפי 12:00)" : ""}</>}
            {m.state === "blocked" && <><b>{name} לא תישלח:</b> {missing(m)}{m.due ? ` · ${!m.late ? "מועד השליחה" : "הייתה אמורה להישלח"}: ${when(m.due)}` : ""}</>}
            {m.state === "failed" && <><b>{name} לא נשלחה.</b> {m.notApproved ? "מחכים שהנוסח יאושר ב-Meta, ונשלח אוטומטית" : m.gaveUp || !m.canResend ? (m.channel === "wa" ? "צריך לבדוק את המספר של הלקוח" : "צריך לבדוק את המייל של הלקוח") : "ננסה שוב אוטומטית"}</>}
            {m.state === "unknown" && <><b>{name}: אין אישור שנשלחה.</b> לפני ששולחים שוב, {m.channel === "wa" ? "כדאי לבדוק עם הלקוח" : "כדאי לבדוק בתיקיית הנשלחו ב-Gmail"}</>}
            {m.state === "missed" && <><b>{name} לא נשלחה,</b> והזמן שלה עבר</>}
            {m.canResend && (
              <button className="underline font-bold mr-2" onClick={() => {
                if (confirm("לשלוח ללקוח את ההודעה שוב?")) void post({ action: "resend", kind: m.kind, channel: m.channel });
              }}>לשלוח שוב</button>
            )}
          </div>
        );
      })}
      {noEmail && <Fill type="email" label="המייל של הלקוח" onSave={value => post({ action: "email", value })} />}
      {box && <Fill type="text" label={`קוד הכספת${box.detail ? ` · ${box.detail}` : ""}`} onSave={value => post({ action: "key_code", apartment_id: box.apartmentId, value })} />}
      </div>
    </TrackLine>
  );
}
