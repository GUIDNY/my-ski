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

export default function SellerDealPanel({ profitBody, deal, ready, makeQuote, onEdit }: {
  profitBody: Record<string, unknown>; deal: DealSummary; ready: boolean;
  makeQuote: () => Promise<string>; onEdit: () => void;
}) {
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
      setStaff(true);
      if (j.seller) setMe({ email: j.seller.email, rate: j.seller.share });
    })();
    return () => { on = false; };
  }, []);

  const key = JSON.stringify(profitBody);
  useEffect(() => {
    if (!staff) return;
    let on = true;
    authFetch("/api/admin/quote-profit", { method: "POST", headers: { "Content-Type": "application/json" }, body: key })
      .then(r => (r.ok ? r.json() : null)).then(j => { if (on && j?.ok) setProfit(j); }).catch(() => {});
    return () => { on = false; };
  }, [staff, key]);

  // a changed deal needs a new link
  const dealKey = `${deal.dates}|${deal.guests}|${deal.total}|${deal.items.join(",")}`;
  const [urlFor, setUrlFor] = useState("");
  const link = urlFor === dealKey ? url : "";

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
  const tel = digits(phone);

  const create = async () => {
    setBusy("quote"); setErr("");
    try { const u = await makeQuote(); setUrl(u); setUrlFor(dealKey); setLinked(""); }
    catch { setErr("לא הצלחתי להוציא הצעה, נסו שוב."); }
    setBusy("");
  };
  const copy = () => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); };
  const attach = async () => {
    if (tel.length < 9) { setErr("צריך מספר טלפון של הלקוח."); return; }
    setBusy("link"); setErr("");
    const note = `הצעת מחיר ${new Date().toLocaleDateString("he-IL")}: ${deal.title}, ${deal.dates}, ${eur(deal.total)} · ${link}`;
    const post = (path: string, body: Record<string, unknown>) => authFetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try {
      const r = await post("/api/seller/leads", { name, phone: tel, note, seller: me?.email });
      if (r.status === 409) { setErr("הליד הזה כבר של איש מכירות אחר."); setBusy(""); return; }
      if (!r.ok) throw new Error();
      if (me) await post("/api/seller/customers", { phone: tel, name: name || undefined, appendNote: note });
      setLinked(tel);
    } catch { setErr("הקישור לליד לא נשמר, נסו שוב."); }
    setBusy("");
  };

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
        <button type="button" onClick={() => setOpen(true)} className="px-4 bg-white/12 hover:bg-white/20 font-bold border-r border-white/15 transition-colors">הצעת מחיר</button>
      </div>

      {open && (
        <div dir="rtl" className="fixed inset-0 z-[120] bg-black/45 flex items-end md:items-center justify-center md:p-6" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="כלי מכירה" onClick={e => e.stopPropagation()}
            className="bg-white w-full md:max-w-[560px] max-h-[92vh] overflow-y-auto rounded-t-[24px] md:rounded-[24px] shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-line px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-display font-extrabold text-[19px] text-ink leading-tight">הצעת מחיר מהדיל הזה</div>
                <div className="text-[12px] text-muted">רק הצוות רואה את החלון הזה</div>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="סגירה" className="w-10 h-10 rounded-full hover:bg-soft text-[22px] text-body leading-none">×</button>
            </div>

            <div className="px-5 py-4 flex flex-col gap-5">
              {/* the deal */}
              <section>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-[16px] text-ink">{deal.title}</div>
                    <div className="text-[14px] text-body mt-0.5">{deal.dates} · {deal.guests} אנשים</div>
                  </div>
                  <div className="text-left shrink-0">
                    <div className="font-display font-extrabold text-[22px] text-ink tabular-nums leading-none">{eur(deal.total)}</div>
                    <div className="text-[13px] text-muted mt-1 tabular-nums">{eur(deal.perPerson)} לאדם</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {deal.items.map(i => <span key={i} className="text-[13px] font-bold text-body bg-soft rounded-full px-2.5 py-1">{i}</span>)}
                </div>
                <button type="button" onClick={() => { setOpen(false); onEdit(); }} className="mt-3 text-[14px] font-bold text-accent hover:underline">לערוך את ההצעה: תאריכים, אנשים ותוספות ‹</button>
              </section>

              {/* profit */}
              {profit && (
                <section className="rounded-2xl bg-soft px-4 py-3">
                  {profit.lines.map((l, i) => (
                    <div key={i} className={row}><span className="text-body truncate">{l.label}</span><span className={`font-bold tabular-nums ${l.profit != null && l.profit < 0 ? "text-danger" : "text-ink"}`}>{l.profit == null ? "לא ידוע" : eur(l.profit)}</span></div>
                  ))}
                  <div className={`${row} border-t border-line-strong mt-1 pt-2 text-[15px]`}><span className="font-bold text-ink">רווח משוער</span><span className={`font-extrabold tabular-nums ${profit.totalProfit < 0 ? "text-danger" : "text-ink"}`}>{eur(profit.totalProfit)}</span></div>
                  {mine != null && <div className={`${row} text-[15px]`}><span className="font-bold text-ok-text">החלק שלך ({Math.round(rate * 100)}%) אם זה נסגר</span><span className="font-extrabold text-ok-text tabular-nums">{eur(mine)}</span></div>}
                  <p className="text-[12px] text-muted mt-1">{profit.note}</p>
                </section>
              )}

              {/* the quote */}
              <section className="flex flex-col gap-3">
                {!link ? (
                  <>
                    <button type="button" onClick={create} disabled={!ready || busy === "quote"} className={`${btnDark} w-full h-12`}>{busy === "quote" ? "רגע…" : "להוציא הצעת מחיר"}</button>
                    {!ready && <p className="text-[13px] text-muted">כדי להוציא הצעה צריך לבחור תאריכים פנויים בדף.</p>}
                  </>
                ) : (
                  <>
                    <div className="flex gap-2">
                      <input readOnly value={link} dir="ltr" onFocus={e => e.currentTarget.select()} className={`${inputCls} bg-soft text-[13px] min-w-0`} />
                      <button type="button" onClick={copy} className={`${btnDark} shrink-0`}>{copied ? "הועתק" : "העתקה"}</button>
                      <a href={link} target="_blank" rel="noopener noreferrer" className={`${btnLine} shrink-0`}>לפתוח</a>
                    </div>

                    <div className="border-t border-line pt-4">
                      <div className="font-bold text-[15px] text-ink">למי ההצעה?</div>
                      <p className="text-[13px] text-muted mt-0.5">בוחרים ליד קיים או כותבים שם וטלפון. ההצעה תישמר בהערות של הליד, והוא יהיה שלך.</p>
                      <input value={q} onChange={e => setQ(e.target.value)} placeholder={leads ? "חיפוש ליד לפי שם או טלפון" : "טוען לידים…"} className={`${inputCls} mt-3`} />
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
                      <div className="grid grid-cols-2 gap-2 mt-2">
                        <input value={name} onChange={e => setName(e.target.value)} placeholder="שם הלקוח" className={inputCls} />
                        <input value={phone} onChange={e => { setPhone(e.target.value); setLinked(""); }} placeholder="טלפון" dir="ltr" inputMode="tel" className={`${inputCls} text-right`} />
                      </div>
                      <div className="grid grid-cols-2 gap-2 mt-3">
                        <button type="button" onClick={attach} disabled={busy === "link" || (!!linked && linked === tel)} className={btnLine}>{linked && linked === tel ? "מקושר לליד ✓" : busy === "link" ? "שומר…" : "לקשר לליד"}</button>
                        <a href={tel.length >= 9 ? `https://wa.me/${tel}?text=${encodeURIComponent(text)}` : `https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"
                          className="h-11 px-4 rounded-xl bg-[#1FAF5A] hover:bg-[#189a4e] text-white text-[15px] font-bold flex items-center justify-center transition-colors">לשלוח בוואטסאפ</a>
                      </div>
                      <p className="text-[12px] text-muted mt-2">וואטסאפ נפתח עם ההודעה מוכנה. שום דבר לא נשלח בלי שתלחצו שליחה.</p>
                    </div>
                  </>
                )}
                {err && <p className="text-[14px] font-bold text-danger">{err}</p>}
              </section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
