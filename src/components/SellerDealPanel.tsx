"use client";
import { useEffect, useMemo, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { supabase } from "@/lib/supabase-client";

/*
 * The seller's corner on a deal page (an apartment with dates): only a signed-in admin or
 * seller gets anything. A small bar with the estimated profit (and his share), and a popup
 * to work from: what is in the deal, the profit, a quote link in one press, and linking
 * that quote to a lead (it becomes his lead, with the link saved in the lead's notes).
 * Nothing is sent to the customer from here: WhatsApp opens with the text ready.
 */
type Profit = { lines: { label: string; profit: number | null }[]; totalProfit: number; note: string; share?: { rate: number; amount: number } | null };
type Lead = { lead: string; name?: string; phone?: string; lastAt?: string };
export type DealSummary = { title: string; dates: string; guests: number; total: number; perPerson: number; items: string[] };

const eur = (n: number) => `€${Math.round(n).toLocaleString("en-US")}`;
const digits = (v: string) => v.replace(/\D/g, "").replace(/^0(?=5)/, "972");

/**
 * On a deal page: `makeQuote` makes the link. Inside a quote (/q): `link` is the quote itself
 * and `quoteId` lets an admin change its price. `apt` is the apartment's price on the site,
 * which only an admin can change for the quote (a special price, saved on the quote).
 */
export default function SellerDealPanel({ profitBody, deal, ready, makeQuote, link: given, quoteId, apt, onEdit, editHref }: {
  profitBody: Record<string, unknown> & { aptTotal: number }; deal: DealSummary; ready: boolean;
  makeQuote?: () => Promise<string>; link?: string; quoteId?: string;
  apt?: { site: number; adjust: number }; onEdit?: () => void; editHref?: string;
}) {
  const [admin, setAdmin] = useState(false);
  // the apartment price the admin typed for this quote (empty = the site's price)
  const [priceText, setPriceText] = useState(apt && apt.adjust ? String(apt.site + apt.adjust) : "");
  const [priceSaved, setPriceSaved] = useState(false);
  const [me, setMe] = useState<{ email: string; rate: number } | null>(null);
  const [staff, setStaff] = useState(false);
  const [profit, setProfit] = useState<Profit | null>(null);
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState(false);
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [linked, setLinked] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    let on = true;
    (async () => {
      const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      if (!data.session) return;
      const j = await authFetch("/api/seller/me").then(r => r.json()).catch(() => null);
      if (!on || !(j?.admin || j?.seller)) return;
      setStaff(true); setAdmin(!!j.admin);
      if (j.seller) setMe({ email: j.seller.email, rate: j.seller.share });
    })();
    return () => { on = false; };
  }, []);

  // what the admin typed, against what the page already shows
  const shownApt = apt ? apt.site + apt.adjust : profitBody.aptTotal;
  const typed = Math.round(Number(priceText));
  const delta = admin && priceText.trim() && Number.isFinite(typed) && typed > 0 ? typed - shownApt : 0;
  const total = deal.total + delta, perPerson = Math.round(total / Math.max(deal.guests, 1));
  const key = JSON.stringify({ ...profitBody, aptTotal: profitBody.aptTotal + delta });
  useEffect(() => {
    if (!staff) return;
    let on = true;
    authFetch("/api/admin/quote-profit", { method: "POST", headers: { "Content-Type": "application/json" }, body: key })
      .then(r => (r.ok ? r.json() : null)).then(j => { if (on && j?.ok) setProfit(j); }).catch(() => {});
    return () => { on = false; };
  }, [staff, key]);

  // a changed deal needs a new link
  const dealKey = `${deal.dates}|${deal.guests}|${deal.total}|${deal.items.join(",")}|${delta}`;
  const [urlFor, setUrlFor] = useState("");
  const link = given ?? (urlFor === dealKey ? url : "");

  useEffect(() => {
    if (!open || leads) return;
    authFetch("/api/seller/chats").then(r => r.json()).then(j => setLeads(Array.isArray(j?.chats) ? j.chats : [])).catch(() => setLeads([]));
  }, [open, leads]);

  const found = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t || !leads) return [];
    return leads.filter(l => `${l.name || ""} ${l.phone || ""}`.toLowerCase().includes(t)).slice(0, 5);
  }, [q, leads]);

  if (!staff) return null;
  // an admin who is also a seller sees his share too
  const mine = profit ? profit.share?.amount ?? (me ? Math.round(profit.totalProfit * me.rate) : null) : null;
  const rate = profit?.share?.rate ?? me?.rate ?? 0;
  const text = `היי${name ? ` ${name.split(" ")[0]}` : ""}, הנה הצעת המחיר ל${deal.title}, ${deal.dates}, ${deal.guests} אנשים:\n${link}`;
  const post = (path: string, body: Record<string, unknown>) => authFetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const noteFor = (u: string) => `הצעת מחיר ${new Date().toLocaleDateString("he-IL")}: ${deal.title}, ${deal.dates}, ${eur(total)} · ${u}`;
  // true = linked; a string = why not
  const linkLead = async (u: string): Promise<true | string> => {
    try {
      const r = await post("/api/seller/leads", { name, phone: tel, note: noteFor(u), seller: me?.email });
      if (r.status === 409) return "הליד הזה כבר של איש מכירות אחר.";
      if (!r.ok) return "הקישור לליד לא נשמר, נסו שוב.";
      if (me) await post("/api/seller/customers", { phone: tel, name: name || undefined, appendNote: noteFor(u) });
      setLinked(tel);
      return true;
    } catch { return "הקישור לליד לא נשמר, נסו שוב."; }
  };
  const tel = digits(phone);

  const create = async () => {
    if (!makeQuote) return;
    setBusy("quote"); setErr("");
    try {
      const u = await makeQuote();
      const id = u.split("?")[0].split("/").pop() ?? "";
      if (delta) {
        const r = /\/q\//.test(u) ? await post("/api/seller/quote-price", { id, adjust: delta }) : null;
        if (!r?.ok) { setErr("ההצעה נוצרה, אבל המחיר המיוחד לא נשמר. ההצעה במחיר האתר."); }
      }
      setUrl(u); setUrlFor(dealKey); setLinked("");
      if (tel.length >= 9) { const l = await linkLead(u); if (l !== true) setErr(l); }
    } catch { setErr("לא הצלחתי להוציא הצעה, נסו שוב."); }
    setBusy("");
  };
  const copy = () => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); };
  const attach = async () => {
    if (tel.length < 9) { setErr("צריך מספר טלפון של הלקוח."); return; }
    setBusy("link"); setErr("");
    const l = await linkLead(link);
    if (l !== true) setErr(l);
    setBusy("");
  };
  // inside a quote: the admin's price is saved on the quote, and the page loads again with it
  const savePrice = async () => {
    if (!quoteId || !apt) return;
    setBusy("price"); setErr("");
    const r = await post("/api/seller/quote-price", { id: quoteId, adjust: priceText.trim() ? typed - apt.site : 0 }).catch(() => null);
    if (r?.ok) { setPriceSaved(true); window.location.reload(); } else { setErr("המחיר לא נשמר, נסו שוב."); setBusy(""); }
  };

  const isLinked = !!linked && linked === tel;
  const stepCls = "flex items-center gap-2 font-display font-extrabold text-[16px] text-ink";
  const numCls = "w-6 h-6 rounded-full bg-ink text-white text-[13px] font-bold flex items-center justify-center";
  const row = "flex items-baseline justify-between gap-3 py-1 text-[14px]";
  const btnDark = "h-11 px-4 rounded-xl bg-ink text-white text-[15px] font-bold disabled:opacity-50";
  const btnLine = "h-11 px-4 rounded-xl border border-line-strong bg-white text-ink text-[15px] font-bold hover:border-ink transition-colors disabled:opacity-50 flex items-center justify-center";
  const inputCls = "h-11 w-full rounded-xl border border-line-strong px-3 text-[15px] bg-white focus:outline-none focus:border-accent";

  return (
    <>
      <div dir="rtl" className="fixed bottom-[124px] left-4 z-[70] flex items-stretch rounded-2xl bg-ink text-white shadow-2xl overflow-hidden text-[14px]">
        <button type="button" onClick={() => setOpen(true)} className="px-4 py-2.5 text-right leading-tight">
          <span className="block text-[11px] text-white/60 font-bold">רק הצוות רואה</span>
          <span className="font-bold tabular-nums">{profit ? <>רווח {eur(profit.totalProfit)}{mine != null && <span className="text-white/70"> · שלך {eur(mine)}</span>}</> : "כלי מכירה"}</span>
        </button>
        <button type="button" onClick={() => setOpen(true)} className="px-4 bg-white/12 hover:bg-white/20 font-bold border-r border-white/15 transition-colors">{given ? "לקשר ולשלוח" : "הצעת מחיר"}</button>
      </div>

      {open && (
        <div dir="rtl" className="fixed inset-0 z-[120] bg-black/45 flex items-end md:items-center justify-center md:p-6" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="כלי מכירה" onClick={e => e.stopPropagation()}
            className="bg-white w-full md:max-w-[560px] max-h-[92vh] overflow-y-auto rounded-t-[24px] md:rounded-[24px] shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-line px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-display font-extrabold text-[19px] text-ink leading-tight">{given ? "ההצעה הזו: לקוח, מחיר ושליחה" : "הצעת מחיר מהדיל הזה"}</div>
                <div className="text-[12px] text-muted">רק הצוות רואה את החלון הזה</div>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="סגירה" className="w-10 h-10 rounded-full hover:bg-soft text-[22px] text-body leading-none">×</button>
            </div>

            <div className="px-5 py-4 flex flex-col gap-5">
              {/* 1: the deal */}
              <section>
                <div className={stepCls}><span className={numCls}>1</span>ההצעה</div>
                <div className="flex items-start justify-between gap-3 mt-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[16px] text-ink">{deal.title}</div>
                    <div className="text-[14px] text-body mt-0.5">{deal.dates} · {deal.guests} אנשים</div>
                  </div>
                  <div className="text-left shrink-0">
                    <div className="font-display font-extrabold text-[22px] text-ink tabular-nums leading-none">{eur(total)}</div>
                    <div className="text-[13px] text-muted mt-1 tabular-nums">{eur(perPerson)} לאדם</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {deal.items.map(i => <span key={i} className="text-[13px] font-bold text-body bg-soft rounded-full px-2.5 py-1">{i}</span>)}
                </div>
                {onEdit && <button type="button" onClick={() => { setOpen(false); onEdit(); }} className="mt-3 text-[14px] font-bold text-accent hover:underline">לשנות תאריכים, אנשים ותוספות ‹</button>}
                {editHref && <a href={editHref} className="mt-3 inline-block text-[14px] font-bold text-accent hover:underline">לשנות תאריכים, אנשים ותוספות (בדף הדירה) ‹</a>}

                {admin && (apt || makeQuote) && (
                  <div className="mt-3 rounded-2xl border border-line p-3">
                    <label className="block text-[14px] font-bold text-ink" htmlFor="sdp-price">מחיר הדירה בהצעה הזו</label>
                    <p className="text-[12px] text-muted mt-0.5">מחיר האתר: {eur(apt ? apt.site : profitBody.aptTotal)}. אפשר לכתוב מחיר אחר רק להצעה הזו. רק מנהל יכול לשנות.</p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-body font-bold">€</span>
                      <input id="sdp-price" type="number" inputMode="numeric" min={1} value={priceText} onChange={e => { setPriceText(e.target.value); setPriceSaved(false); }} placeholder={String(apt ? apt.site : profitBody.aptTotal)} dir="ltr" className={`${inputCls} w-32 tabular-nums`} />
                      {delta !== 0 && <span className={`text-[13px] font-bold tabular-nums whitespace-nowrap ${delta < 0 ? "text-danger" : "text-ok-text"}`} dir="ltr">{delta > 0 ? "+" : "−"}{eur(Math.abs(delta))}</span>}
                      {quoteId && apt && <button type="button" onClick={savePrice} disabled={busy === "price" || (delta === 0 && !(apt.adjust && !priceText.trim()))} className={`${btnDark} mr-auto`}>{busy === "price" ? "שומר…" : priceSaved ? "נשמר" : "לשמור מחיר"}</button>}
                    </div>
                    {quoteId && apt && apt.adjust !== 0 && <button type="button" onClick={() => { setPriceText(""); }} className="mt-2 text-[13px] font-bold text-accent hover:underline">לחזור למחיר האתר (למחוק ולשמור)</button>}
                  </div>
                )}
              </section>

              {/* profit */}
              {profit && (
                <section className="rounded-2xl bg-soft px-4 py-3">
                  {profit.lines.map((l, i) => (
                    <div key={i} className={row}><span className="text-body truncate">{l.label}</span><span className={`font-bold tabular-nums ${l.profit != null && l.profit < 0 ? "text-danger" : "text-ink"}`}>{l.profit == null ? "לא ידוע" : eur(l.profit)}</span></div>
                  ))}
                  <div className={`${row} border-t border-line-strong mt-1 pt-2 text-[15px]`}><span className="font-bold text-ink">רווח משוער</span><span className={`font-extrabold tabular-nums ${profit.totalProfit < 0 ? "text-danger" : "text-ink"}`}>{eur(profit.totalProfit)}</span></div>
                  {mine != null && <div className={`${row} text-[15px]`}><span className="font-bold text-ok-text">החלק שלך ({Math.round(rate * 100)}%) אם זה נסגר</span><span className="font-extrabold text-ok-text tabular-nums">{eur(mine)}</span></div>}
                  <p className="text-[12px] text-muted mt-1">{profit.lines.some(l => l.profit == null) ? "בשורה שכתוב בה \"לא ידוע\" אין לנו עלות שמורה לדירה, אז היא לא נספרת. " : ""}{profit.note}</p>
                </section>
              )}

              {/* 2: the customer */}
              <section>
                <div className={stepCls}><span className={numCls}>2</span>לאיזה ליד ההצעה?</div>
                <p className="text-[13px] text-muted mt-1">בוחרים ליד קיים, או כותבים שם וטלפון של לקוח חדש. ההצעה תישמר בהערות של הליד, והוא יהיה שלך. אפשר גם לדלג.</p>
                <input value={q} onChange={e => setQ(e.target.value)} placeholder={leads ? "חיפוש ליד לפי שם או טלפון" : "טוען לידים…"} className={`${inputCls} mt-2`} />
                {found.length > 0 && (
                  <div className="mt-1 rounded-xl border border-line overflow-hidden">
                    {found.map(l => (
                      <button key={l.lead} type="button" onClick={() => { setName(String(l.name || "")); setPhone(String(l.phone || "")); setQ(""); setLinked(""); }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-[14px] text-right hover:bg-soft border-b border-line last:border-0">
                        <span className="font-bold text-ink truncate">{l.name || "בלי שם"}</span><span className="text-muted tabular-nums" dir="ltr">{l.phone}</span>
                      </button>
                    ))}
                  </div>
                )}
                {q.trim() && leads && found.length === 0 && <p className="text-[13px] text-muted mt-1">לא נמצא ליד כזה. אפשר לכתוב שם וטלפון למטה.</p>}
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <input value={name} onChange={e => setName(e.target.value)} placeholder="שם הלקוח" className={inputCls} />
                  <input value={phone} onChange={e => { setPhone(e.target.value); setLinked(""); }} placeholder="טלפון" dir="ltr" inputMode="tel" className={`${inputCls} text-right`} />
                </div>
                {isLinked && <p className="text-[14px] font-bold text-ok-text mt-2">ההצעה מקושרת לליד{name ? ` של ${name}` : ""} ✓</p>}
              </section>

              {/* 3: the link */}
              <section className="flex flex-col gap-3">
                <div className={stepCls}><span className={numCls}>3</span>{link ? "הקישור מוכן" : "מוציאים את ההצעה"}</div>
                {!link ? (
                  <>
                    <button type="button" onClick={create} disabled={!ready || busy === "quote"} className={`${btnDark} w-full h-12`}>{busy === "quote" ? "רגע…" : tel.length >= 9 ? "להוציא הצעה ולקשר לליד" : "להוציא הצעת מחיר"}</button>
                    {!ready && <p className="text-[13px] text-muted">כדי להוציא הצעה צריך לבחור תאריכים פנויים בדף.</p>}
                  </>
                ) : (
                  <>
                    <div className="flex gap-2">
                      <input readOnly value={link} dir="ltr" onFocus={e => e.currentTarget.select()} className={`${inputCls} bg-soft text-[13px] min-w-0`} />
                      <button type="button" onClick={copy} className={`${btnDark} shrink-0`}>{copied ? "הועתק" : "העתקה"}</button>
                      {!given && <a href={link} target="_blank" rel="noopener noreferrer" className={`${btnLine} shrink-0`}>לפתוח</a>}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={attach} disabled={busy === "link" || isLinked} className={btnLine}>{isLinked ? "מקושר לליד ✓" : busy === "link" ? "שומר…" : "לקשר לליד"}</button>
                      <a href={tel.length >= 9 ? `https://wa.me/${tel}?text=${encodeURIComponent(text)}` : `https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"
                        className="h-11 px-4 rounded-xl bg-[#1FAF5A] hover:bg-[#189a4e] text-white text-[15px] font-bold flex items-center justify-center transition-colors">לשלוח בוואטסאפ</a>
                    </div>
                    <p className="text-[12px] text-muted">וואטסאפ נפתח עם ההודעה מוכנה. שום דבר לא נשלח בלי שתלחצו שליחה.</p>
                  </>
                )}
                {err && <p className="text-[14px] font-bold text-danger">{err}</p>}
              </section>
              {admin && quoteId && (
                <button type="button" onClick={async () => {
                  if (!confirm("ליצור גרסת חופשת החזר של ההצעה? (עותק חדש בלי מחירים, המקור לא משתנה)")) return;
                  const xParam = new URLSearchParams(window.location.search).get("x") || undefined;
                  const r = await post(`/api/admin/quotes/${quoteId}/replacement`, { x: xParam }).then(x => x.json()).catch(() => null);
                  if (r?.url) { try { await navigator.clipboard.writeText(r.url); } catch { /* copy is a bonus */ } window.open(r.url, "_blank"); }
                  else setErr(r?.error || "לא הצליח ליצור גרסת החזר");
                }} className="text-[13px] font-bold text-body hover:text-ink underline self-start">גרסת חופשת החזר (בלי מחירים)</button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
