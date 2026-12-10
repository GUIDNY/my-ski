"use client";
import { Fragment, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import TrackLine from "@/app/admin/orders/TrackLine";

export type OrderMail = {
  kind: "stay" | "out" | "ret"; channel: "email" | "wa";
  state: "sent" | "sending" | "waiting" | "blocked" | "failed" | "unknown" | "missed";
  problem: string | null; detail: string; apartmentId: string | null; noTime: boolean;
  due: number | null; late: boolean; at: string | null; to: string; gaveUp: boolean; notApproved: boolean; canResend: boolean;
};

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


const SHORT_KIND = { stay: "דירה", out: "טיסת הלוך", ret: "טיסת חזור" };
const SHORT_MISS: Record<string, string> = { no_email: "חסר מייל", no_phone: "חסר וואטסאפ", no_time: "חסרה שעת המראה", too_long: "הוראות ארוכות מדי", no_apartment: "לא נבחרה דירה", agency: "חסרות הוראות כניסה", key_code: "חסר קוד כספת", check_unit: "לאשר פרטי דירה", no_airline: "לא נבחרה חברה", no_flight: "חסרים פרטי טיסה" };
/** one short cell per message; the full sentence stays in the tooltip */
function cell(m: OrderMail): { text: string; tone: "ok" | "bad" | "wait"; full: string } {
  switch (m.state) {
    case "sent": return { text: `נשלחה${m.at ? ` ${when(m.at)}` : ""}`, tone: "ok", full: `${SENT[m.kind]}${m.to ? ` · ${hide(m.to)}` : ""}` };
    case "sending": return { text: "בשליחה", tone: "wait", full: "מחכים לאישור שליחה" };
    case "waiting": return { text: m.due && !m.late ? `תישלח ${when(m.due)}` : "תישלח בקרוב", tone: "wait", full: m.noTime ? "חסרה שעת המראה, חישבנו לפי 12:00" : "" };
    case "blocked": return { text: SHORT_MISS[m.problem || ""] || "לא תישלח", tone: "bad", full: `${missing(m)}${m.due ? ` · ${!m.late ? "מועד השליחה" : "הייתה אמורה להישלח"}: ${when(m.due)}` : ""}` };
    case "failed": return { text: m.notApproved ? "מחכה לאישור Meta" : "לא נשלחה", tone: m.notApproved ? "wait" : "bad", full: m.gaveUp || !m.canResend ? (m.channel === "wa" ? "צריך לבדוק את המספר של הלקוח" : "צריך לבדוק את המייל של הלקוח") : "ננסה שוב אוטומטית" };
    case "unknown": return { text: "אין אישור", tone: "bad", full: m.channel === "wa" ? "כדאי לבדוק עם הלקוח לפני ששולחים שוב" : "כדאי לבדוק בנשלחו ב-Gmail לפני ששולחים שוב" };
    default: return { text: "הזמן עבר", tone: "bad", full: "לא נשלחה, והזמן שלה עבר" };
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
      <div>
      <div className="grid grid-cols-[auto_1fr_1fr] gap-x-4 gap-y-1.5 text-[12.5px]">
        <span /><span className="text-slate-400">מייל</span><span className="text-slate-400">וואטסאפ</span>
        {(["stay", "out", "ret"] as const).filter(k => mails.some(m => m.kind === k)).map(k => (
          <Fragment key={k}>
            <span className="text-slate-500">{SHORT_KIND[k]}</span>
            {(["email", "wa"] as const).map(ch => {
              const m = mails.find(x => x.kind === k && x.channel === ch);
              if (!m) return <span key={ch} className="text-slate-300">—</span>;
              const c = cell(m);
              return (
                <span key={ch} title={c.full} className={c.tone === "ok" ? "text-slate-600" : c.tone === "bad" ? "text-amber-700" : "text-slate-500"}>
                  {c.tone === "ok" && <span className="text-emerald-600">✓ </span>}{c.tone === "bad" && "✕ "}{c.text}
                  {m.canResend && <button className="mr-1.5 font-semibold text-blue-700 hover:underline" onClick={() => {
                    if (confirm("לשלוח ללקוח את ההודעה שוב?")) void post({ action: "resend", kind: m.kind, channel: m.channel });
                  }}>לשלוח שוב</button>}
                </span>
              );
            })}
          </Fragment>
        ))}
      </div>
      {noEmail && <Fill type="email" label="המייל של הלקוח" onSave={value => post({ action: "email", value })} />}
      {box && <Fill type="text" label={`קוד הכספת${box.detail ? ` · ${box.detail}` : ""}`} onSave={value => post({ action: "key_code", apartment_id: box.apartmentId, value })} />}
      </div>
    </TrackLine>
  );
}
