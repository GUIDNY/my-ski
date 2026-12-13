"use client";
import { useEffect, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";

/*
 * "✉️ מייל": write to a customer by email (customers abroad, or when WhatsApp's 24-hour
 * window is closed). Opens a ready email in Gmail (your account) or the mail app, in
 * English, French or Hebrew, with the quote link when there is one.
 */
type Lang = "en" | "fr" | "he";
const T: Record<Lang, (n: string, link: string) => { subject: string; body: string }> = {
  en: (n, link) => ({
    subject: "Your ski holiday in Val Thorens – SkiShare",
    body: `Hi ${n || "there"},\n\nThank you for your interest in a ski holiday with SkiShare in Val Thorens.\n${link ? `\nHere is your personal quote: ${link}\n` : ""}\nI'm happy to answer any question, or adjust dates, apartments and extras for you.\n\nBest regards,\nIdan\nSkiShare · skisharebook.com\nWhatsApp: +972 55-517-4903`,
  }),
  fr: (n, link) => ({
    subject: "Vos vacances au ski à Val Thorens – SkiShare",
    body: `Bonjour ${n || ""},\n\nMerci pour votre intérêt pour des vacances au ski avec SkiShare à Val Thorens.\n${link ? `\nVoici votre devis personnel : ${link}\n` : ""}\nJe reste à votre disposition pour toute question, ou pour adapter les dates, les appartements et les options.\n\nBien cordialement,\nIdan\nSkiShare · skisharebook.com\nWhatsApp : +972 55-517-4903`,
  }),
  he: (n, link) => ({
    subject: "החופשה שלכם בואל טורנס – SkiShare",
    body: `היי ${n || ""},\n\nתודה על הפנייה לחופשת סקי בואל טורנס.\n${link ? `\nזו ההצעה האישית שלכם: ${link}\n` : ""}\nאשמח לענות על כל שאלה, או לשנות תאריכים, דירות ותוספות.\n\nבברכה,\nעידן\nSkiShare · skisharebook.com`,
  }),
};

export default function EmailCustomer({ to = "", name = "", link = "", phone = "", className = "", orderId = "" }: { to?: string; name?: string; link?: string; phone?: string; className?: string; orderId?: string }) {
  const [open, setOpen] = useState(false);
  // "confirm": the designed booking confirmation (HTML), sent from the SkiShare Gmail by the site
  const [mode, setMode] = useState<"free" | "confirm">("free");
  const [loaded, setLoaded] = useState<{ key: string; subject: string; html: string } | null>(null);
  const [send, setSend] = useState<{ state: string; row?: string; error?: string } | null>(null);
  const [email, setEmail] = useState(to);
  const digits = phone.replace(/\D/g, "");
  const first: Lang = /^972|^05/.test(digits) ? "he" : /^33/.test(digits) || /\.(fr|be)$/i.test(to) ? "fr" : "en";
  const [lang, setLang] = useState<Lang>(first);
  const t = T[lang](name.split(/[ ,]/)[0] || "", link);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const subj = subject || t.subject, text = body || t.body;
  const ok = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email.trim())}&su=${encodeURIComponent(subj)}&body=${encodeURIComponent(text)}`;
  const confLang = lang === "he" ? "he" : "en";
  useEffect(() => {
    if (!open || mode !== "confirm" || !orderId) return;
    const key = `${orderId}|${confLang}`;
    authFetch(`/api/admin/order-confirm?id=${orderId}&lang=${confLang}`).then(r => r.ok ? r.json() : null).then(j => setLoaded(j ? { key, ...j } : null)).catch(() => setLoaded(null));
  }, [open, mode, orderId, confLang]);
  useEffect(() => {
    if (!send?.row || send.state === "sent" || send.state === "failed") return;
    const t = setTimeout(async () => {
      const j = await authFetch(`/api/admin/order-confirm?row=${send.row}`).then(r => r.ok ? r.json() : null).catch(() => null);
      if (j?.state) setSend(s => s && { ...s, state: j.state, error: j.error || undefined });
    }, 3000);
    return () => clearTimeout(t);
  }, [send]);
  const sendConfirm = async () => {
    if (!confirm(`לשלוח אישור הזמנה ל-${email.trim()}?`)) return;
    setSend({ state: "sending" });
    const r = await authFetch("/api/admin/order-confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: orderId, to: email.trim(), lang: confLang }) });
    const j = await r.json().catch(() => ({}));
    setSend(r.ok ? { state: "sending", row: j.row } : { state: "failed", row: j.row, error: j.error || String(r.status) });
  };
  const preview = loaded?.key === `${orderId}|${confLang}` ? loaded : null;
  const mailto = `mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(text)}`;
  if (!open) return (
    <button type="button" onClick={() => setOpen(true)} className={className || "border border-gray-200 text-gray-700 hover:bg-gray-50 font-medium text-sm px-3 py-2 rounded-xl transition"}>✉️ מייל</button>
  );
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end md:items-center justify-center p-0 md:p-6" onClick={() => setOpen(false)}>
      <div className="bg-white w-full md:max-w-lg rounded-t-2xl md:rounded-2xl p-5 space-y-3 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()} dir="rtl">
        <div className="flex items-center justify-between">
          <h3 className="font-black text-lg text-gray-900">מייל ללקוח{name ? ` · ${name}` : ""}</h3>
          <button type="button" onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-700 text-xl" aria-label="סגירה">×</button>
        </div>
        <input value={email} onChange={e => setEmail(e.target.value)} placeholder="כתובת המייל של הלקוח" dir="ltr" type="email"
          className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:border-blue-500" />
        {orderId && (
          <div className="grid grid-cols-2 gap-1 bg-gray-100 rounded-xl p-1">
            {([["free", "מייל רגיל"], ["confirm", "✓ אישור הזמנה מעוצב"]] as const).map(([m, label]) => (
              <button key={m} type="button" onClick={() => { setMode(m); setSend(null); }}
                className={`py-2 rounded-lg text-sm font-bold ${mode === m ? "bg-white shadow text-gray-900" : "text-gray-500"}`}>{label}</button>
            ))}
          </div>
        )}
        <div className="flex gap-1.5">
          {(mode === "confirm" ? ["en", "he"] as Lang[] : ["en", "fr", "he"] as Lang[]).map(l => (
            <button key={l} type="button" onClick={() => { setLang(l); setSubject(""); setBody(""); }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border ${lang === l ? "bg-gray-900 text-white border-gray-900" : "border-gray-200 text-gray-600"}`}>
              {l === "en" ? "English" : l === "fr" ? "Français" : "עברית"}
            </button>
          ))}
        </div>
        {mode === "confirm" ? (
          <>
            <p className="text-sm font-bold text-gray-900">{preview?.subject || "טוען…"}</p>
            <div className="rounded-xl border border-gray-200 overflow-hidden bg-gray-50">
              {preview ? <iframe title="אישור הזמנה" srcDoc={preview.html} className="w-full h-[420px] bg-white" sandbox="" /> : <div className="h-[420px] grid place-items-center text-sm text-gray-400">טוען תצוגה…</div>}
            </div>
            <button type="button" onClick={sendConfirm} disabled={!ok || !preview || (!!send && send.state !== "failed")}
              className={`w-full font-bold text-sm px-4 py-2.5 rounded-xl ${ok && preview && (!send || send.state === "failed") ? "bg-blue-600 text-white hover:bg-blue-700" : "bg-gray-100 text-gray-400"}`}>
              {send?.state === "sent" ? "✓ נשלח" : send && send.state !== "failed" ? "שולח…" : "שליחת אישור ההזמנה"}
            </button>
            {send?.state === "sent" && <p className="text-xs text-emerald-700">נשלח מהמייל של SkiShare ל-{email.trim()}.</p>}
            {send?.state === "failed" && <p className="text-xs text-red-600">לא נשלח: {send.error || "שגיאה"}. אפשר לנסות שוב.</p>}
            <p className="text-xs text-gray-500">נשלח מהמייל של SkiShare, עם כל פרטי ההזמנה. בלי קוד כניסה: הוא יוצא לבד 48 שעות לפני ההגעה.</p>
          </>
        ) : (
          <>
          <input value={subj} onChange={e => setSubject(e.target.value)} dir={lang === "he" ? "rtl" : "ltr"}
            className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm font-bold focus:outline-none focus:border-blue-500" />
          <textarea value={text} onChange={e => setBody(e.target.value)} rows={10} dir={lang === "he" ? "rtl" : "ltr"}
            className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:border-blue-500" />
          <div className="flex flex-wrap gap-2">
            <a href={ok ? gmail : undefined} target="_blank" rel="noreferrer" aria-disabled={!ok}
              className={`flex-1 text-center font-bold text-sm px-4 py-2.5 rounded-xl ${ok ? "bg-blue-600 text-white hover:bg-blue-700" : "bg-gray-100 text-gray-400 pointer-events-none"}`}>פתיחה ב-Gmail</a>
            <a href={ok ? mailto : undefined} aria-disabled={!ok}
              className={`flex-1 text-center font-bold text-sm px-4 py-2.5 rounded-xl border ${ok ? "border-gray-200 text-gray-700 hover:bg-gray-50" : "border-gray-100 text-gray-300 pointer-events-none"}`}>אפליקציית המייל</a>
          </div>
          </>
        )}
        {!ok && <p className="text-xs text-amber-700">כתבו כתובת מייל כדי לשלוח.</p>}
      </div>
    </div>
  );
}
