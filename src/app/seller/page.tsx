"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { eur, dmy, ORDER_STATUS, PageHead } from "@/components/seller-ui";
import SummitTrail, { nextMilestone } from "@/components/seller/SummitTrail";
import { IconArrow, IconBell, IconClock, IconFlag, IconSpark } from "@/components/seller/icons";

/*
 * "המחנה שלי", the seller's home: what he really earned (paid orders only), his trail up
 * the mountain (one step per paid order), who to answer now, and open quotes, which are
 * shown apart as "if they close" so a possible share never looks like money earned.
 * A new paid order since his last visit gets a short snow celebration (once per order).
 * Idan sees every seller's totals instead.
 */
type Totals = { orders: number; sales: number; profit: number; share: number; waitingProfit: number };
type Order = { code: string; customer: string; phone?: string; apartment: string; checkin: string | null; total: number; status: string; createdAt: string; profit: number | null; share: number | null; counts: boolean };
type Seller = { email: string; name: string; share: number };
type OrdersRes = { ok: boolean; admin: boolean; seller?: Seller; sellers?: Seller[]; orders: Order[]; totals?: Totals; bySeller?: Record<string, Totals> };
type Tg = { configured: boolean; bot?: string | null; connected?: boolean; link?: string | null };
type Lead = { lead: string; name: string; phone: string; channel: string; lastAt: string; lastMessage: string; status: string; live: boolean; lastIdanAt: string; order: unknown; owner?: string | null };
type Quote = { id: string; phone: string; share: number | null; createdAt: string };

const parseAt = (s: string) => { const t = Date.parse(s.includes("T") ? s : s.replace(" ", "T") + ":00+02:00"); return isNaN(t) ? 0 : t; };
const ago = (s: string) => {
  const t = parseAt(s); if (!t) return "";
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return m < 1 ? "עכשיו" : `לפני ${m} דק׳`;
  const h = Math.round(m / 60); if (h < 24) return `לפני ${h} שע׳`;
  const d = Math.round(h / 24); return d === 1 ? "אתמול" : `לפני ${d} ימים`;
};
const digits = (p: string) => String(p || "").replace(/\D/g, "");

/**
 * Who to answer now, in this order: my leads that need a person, my leads no person
 * has answered yet, free leads that need a person, then my other open leads.
 * Inside each group the one waiting longest comes first. Closed and lost leads never.
 */
function nextLeads(leads: Lead[]): Lead[] {
  const open = leads.filter(l => !l.order && l.status !== "won" && l.status !== "lost");
  const rank = (l: Lead) => l.owner && l.status === "needs_idan" ? 0 : l.owner && !l.lastIdanAt ? 1 : !l.owner && l.status === "needs_idan" ? 2 : l.owner ? 3 : 9;
  return open.filter(l => rank(l) < 9).sort((a, b) => rank(a) - rank(b) || parseAt(a.lastAt) - parseAt(b.lastAt));
}

export default function SellerDashboard() {
  const [d, setD] = useState<OrdersRes | null>(null);
  const [tg, setTg] = useState<Tg | null>(null);
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [party, setParty] = useState<{ count: number; share: number } | null>(null);

  const load = useCallback(async () => {
    const [a, b, c, q] = await Promise.all([
      authFetch("/api/seller/orders").then(r => r.json()).catch(() => null),
      authFetch("/api/seller/telegram").then(r => r.json()).catch(() => null),
      authFetch("/api/seller/chats").then(r => r.json()).catch(() => null),
      authFetch("/api/seller/quotes?days=30").then(r => r.json()).catch(() => null),
    ]);
    if (a?.ok) setD(a); else setErr("לא הצלחתי לטעון את הנתונים. נסו לרענן.");
    if (b?.ok) setTg(b);
    setLeads(c?.ok ? c.chats : []);
    setQuotes(q?.ok ? q.quotes : []);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  // a paid order this browser hasn't seen yet → celebrate it once (the first visit only learns the list)
  useEffect(() => {
    if (!d || d.admin || !d.seller) return;
    const paid = d.orders.filter(o => o.counts);
    const key = `ss_seen_paid_${d.seller.email}`;
    let seen: string[] | null = null;
    try { const v = localStorage.getItem(key); seen = v ? JSON.parse(v) : null; } catch { seen = null; }
    const fresh = seen ? paid.filter(o => !seen!.includes(o.code)) : [];
    try { localStorage.setItem(key, JSON.stringify(paid.map(o => o.code))); } catch { /* private mode */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (fresh.length) setParty({ count: fresh.length, share: fresh.reduce((s, o) => s + (o.share ?? 0), 0) });
  }, [d]);

  const tgAction = async (action: string) => {
    setMsg("…");
    const r = await authFetch("/api/seller/telegram", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).then(x => x.json()).catch(() => null);
    if (action === "connect") setMsg(r?.ok ? "מחובר! שלחנו הודעה בטלגרם." : "עוד לא ראינו את ההודעה לבוט. פותחים את הבוט, לוחצים Start, ומנסים שוב.");
    else if (action === "test") setMsg(r?.ok ? "נשלחה הודעת בדיקה." : "השליחה לא הצליחה.");
    else setMsg(r?.ok ? "נותק." : "לא הצליח.");
    load();
  };

  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const paid = (d?.orders ?? []).filter(o => o.counts);
  const month = paid.filter(o => new Date(o.createdAt) >= monthStart);
  const monthShare = month.reduce((s, o) => s + (o.share ?? 0), 0);
  const next = useMemo(() => nextLeads(leads ?? []), [leads]);
  // open quotes: last 30 days, from a customer who hasn't ordered since
  const openQuotes = useMemo(() => {
    const orderedPhones = new Set((d?.orders ?? []).map(o => digits(o.phone || "")).filter(Boolean));
    return (quotes ?? []).filter(q => q.share != null && !orderedPhones.has(digits(q.phone)));
  }, [quotes, d]);
  const potential = openQuotes.reduce((s, q) => s + (q.share ?? 0), 0);

  if (d?.admin) return <AdminView d={d} tg={tg} msg={msg} act={tgAction} />;

  const t = d?.totals;
  const goal = nextMilestone(t?.orders ?? 0);
  const left = goal - (t?.orders ?? 0);
  const lead = next[0];

  return (
    <div className="p-4 md:p-8 max-w-6xl" dir="rtl">
      {party && <Celebration count={party.count} share={party.share} onDone={() => setParty(null)} />}
      <div className="flex items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display text-2xl md:text-[28px] font-extrabold text-ink">{d?.seller ? `שלום, ${d.seller.name}` : "המחנה שלי"}</h1>
          <p className="text-sm text-body mt-1">החלק שלך: {Math.round((d?.seller?.share ?? 0.2) * 100)}% מהרווח על כל הזמנה ששולמה.</p>
        </div>
      </div>
      {err && <p className="mb-3 text-sm font-bold text-danger">{err}</p>}

      {/* ── the mountain + the money ── */}
      <section className="rounded-3xl bg-white border border-line overflow-hidden mb-4 md:mb-5">
        <div className="grid lg:grid-cols-[1fr_300px]">
          <div className="relative">
            <SummitTrail paid={t?.orders ?? 0} />
            <div className="max-md:mx-4 max-md:mt-3 max-md:w-fit md:absolute md:top-4 md:right-5 rounded-full bg-white/90 border border-line px-3 py-1.5 text-[13px] font-bold text-ink flex items-center gap-1.5">
              <IconFlag size={15} className="text-accent" />
              {!t ? "…" : t.orders === 0 ? "התחנה הראשונה: הזמנה אחת ששולמה" : `עוד ${left} ${left === 1 ? "הזמנה" : "הזמנות"} לתחנה ${goal}`}
            </div>
          </div>
          <div className="border-t lg:border-t-0 lg:border-r border-line p-5 md:p-6 flex flex-col gap-4 justify-center">
            <div>
              <div className="text-[13px] font-bold text-muted">החלק שלך החודש</div>
              <div className="font-display text-[40px] leading-none font-extrabold text-ok mt-1 tabular-nums">{t ? eur(monthShare) : "…"}</div>
              <div className="text-[13px] text-muted mt-1">{month.length} {month.length === 1 ? "הזמנה ששולמה" : "הזמנות ששולמו"} החודש</div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-4 border-t border-line">
              <div><div className="text-[12px] font-bold text-muted">עד היום</div><div className="font-display text-xl font-extrabold tabular-nums">{t ? eur(t.share) : "…"}</div></div>
              <div><div className="text-[12px] font-bold text-muted">הזמנות ששולמו</div><div className="font-display text-xl font-extrabold tabular-nums">{t ? t.orders : "…"}</div></div>
            </div>
            {!!t?.waitingProfit && (
              <div className="flex items-start gap-2 text-[13px] text-body bg-soft rounded-xl px-3 py-2">
                <IconClock size={16} className="mt-0.5 shrink-0 text-muted" />
                <span>{t.waitingProfit === 1 ? "הזמנה אחת מחכה" : `${t.waitingProfit} הזמנות מחכות`} לעדכון הרווח. החלק שלך ייכנס כשהרווח יעודכן.</span>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="grid lg:grid-cols-[1fr_1fr] gap-4 md:gap-5 mb-4 md:mb-5">
        {/* ── who to answer now ── */}
        <section className="rounded-3xl bg-white border border-line p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display font-extrabold text-lg">למי עונים עכשיו?</h2>
            {next.length > 1 && <a href="/seller/chats" className="text-sm font-bold text-accent">עוד {next.length - 1}</a>}
          </div>
          {leads === null ? <p className="text-sm text-muted">…</p> : !lead ? (
            <div className="rounded-2xl bg-soft p-4 text-sm text-body">הכול בטיפול. כשמישהו יחכה לתשובה, הוא יופיע כאן.</div>
          ) : (
            <div className="rounded-2xl border border-line p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-bold text-ink truncate">{lead.name?.trim() || (lead.channel === "web" ? "גולש באתר" : "לקוח בוואטסאפ")}</span>
                  <span className={`shrink-0 text-[11px] font-bold px-1.5 py-0.5 rounded ${lead.channel === "web" ? "bg-accent-soft text-accent" : "bg-ok-soft text-ok-text"}`}>{lead.channel === "web" ? "אתר" : "WhatsApp"}</span>
                  {!lead.owner && <span className="shrink-0 text-[11px] font-bold px-1.5 py-0.5 rounded bg-warn-soft text-warn">פנוי</span>}
                </div>
                <span className="text-[12px] text-muted shrink-0">{ago(lead.lastAt)}</span>
              </div>
              {lead.lastMessage && <p className="text-[15px] text-body mt-2 line-clamp-2">״{lead.lastMessage}״</p>}
              <p className="text-[12px] text-muted mt-2">{lead.status === "needs_idan" ? "הבוט ביקש שאדם ימשיך מכאן" : !lead.lastIdanAt ? "עוד לא קיבל תשובה מאדם" : "שיחה פתוחה"}</p>
              <a href={`/seller/chats?lead=${encodeURIComponent(lead.lead)}`} className="mt-3 h-12 rounded-xl bg-accent hover:bg-accent-hover text-white font-bold flex items-center justify-center gap-2">
                לשיחה <IconArrow size={18} />
              </a>
            </div>
          )}
        </section>

        {/* ── open quotes: possible, not earned ── */}
        <section className="rounded-3xl bg-white border border-line p-5 flex flex-col">
          <h2 className="font-display font-extrabold text-lg mb-3">הצעות פתוחות</h2>
          <div className="rounded-2xl border-2 border-dashed border-[#F3C9A8] bg-warn-soft/60 p-4">
            <div className="flex items-center gap-2 text-[13px] font-bold text-warn"><IconSpark size={16} />אם ייסגרו</div>
            <div className="font-display text-3xl font-extrabold text-ink mt-1 tabular-nums">{quotes === null ? "…" : eur(potential)}</div>
            <div className="text-[13px] text-body mt-1">{quotes === null ? "" : openQuotes.length ? `החלק שלך מ-${openQuotes.length} ${openQuotes.length === 1 ? "הצעה" : "הצעות"} מ-30 הימים האחרונים. זה עוד לא כסף שהרווחת.` : "אין כרגע הצעות פתוחות של הלקוחות שלך."}</div>
          </div>
          <a href="/seller/quotes" className="mt-auto pt-3 text-sm font-bold text-accent">לכל ההצעות</a>
        </section>
      </div>

      {/* ── latest orders ── */}
      <section className="rounded-3xl bg-white border border-line mb-4 md:mb-5">
        <div className="flex items-center justify-between px-5 pt-4 pb-3">
          <h2 className="font-display font-extrabold text-lg">הזמנות אחרונות</h2>
          <a href="/seller/orders" className="text-sm font-bold text-accent">הכול</a>
        </div>
        {!d ? <p className="px-5 pb-5 text-sm text-muted">…</p> : d.orders.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-body">כל מסלול מתחיל בהזמנה אחת. לקוח שכתבת לו מ״לידים ושיחות״ ומזמין אחר כך נרשם לך אוטומטית.</p>
        ) : d.orders.slice(0, 5).map(o => (
          <div key={o.code} className="flex items-center justify-between gap-3 px-5 py-3 border-t border-line text-sm">
            <div className="min-w-0">
              <div className="font-bold truncate">{o.customer || "לקוח"} <span className="text-muted font-normal">· {o.code}</span></div>
              <div className="text-[12px] text-muted truncate">{o.apartment}{o.checkin ? ` · ${dmy(o.checkin)}` : ""}</div>
            </div>
            <div className="text-left shrink-0">
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${ORDER_STATUS[o.status]?.cls ?? "bg-soft"}`}>{ORDER_STATUS[o.status]?.label ?? o.status}</span>
              <div className="tabular-nums mt-1 text-body">{eur(o.total)}{o.share != null && <b className="text-ok"> · שלך {eur(o.share)}</b>}</div>
            </div>
          </div>
        ))}
      </section>

      <TelegramBox tg={tg} admin={false} msg={msg} act={tgAction} />
    </div>
  );
}

function TelegramBox({ tg, admin, msg, act }: { tg: Tg | null; admin: boolean; msg: string; act: (a: string) => void }) {
  return (
    <section className="rounded-3xl bg-white border border-line p-5">
      <div className="flex items-center gap-2 font-bold text-ink mb-1"><IconBell size={18} className="text-accent" />התראות בטלגרם</div>
      <p className="text-sm text-body mb-3">הודעה על כל ליד חדש ועל כל הצעת מחיר שנשלחה, עם החלק שלך.</p>
      {!tg ? <p className="text-sm text-muted">…</p> : !tg.configured ? (
        admin ? (
          <ol className="text-sm text-body list-decimal pr-5 space-y-1">
            <li>בטלגרם: פותחים את <b>@BotFather</b>, שולחים <code>/newbot</code> ונותנים שם. מקבלים טוקן.</li>
            <li>ב-Vercel: מוסיפים משתנה <code dir="ltr">TELEGRAM_SELLER_BOT_TOKEN</code> עם הטוקן, ועושים Redeploy.</li>
            <li>כל איש מכירות מחבר את הטלגרם שלו מכאן בלחיצה.</li>
          </ol>
        ) : <p className="text-sm text-body">ההתראות עוד לא הופעלו. כשהן יופעלו, אפשר יהיה לחבר כאן את הטלגרם.</p>
      ) : admin && !tg.link ? (
        <p className="text-sm text-body">הבוט מוגדר{tg.bot ? <> (<span dir="ltr">@{tg.bot}</span>)</> : null}. כל איש מכירות מחבר את עצמו מהאזור שלו.</p>
      ) : tg.connected ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1.5 rounded-full bg-ok-soft text-ok-text text-sm font-bold">מחובר</span>
          <button onClick={() => act("test")} className="h-10 px-3 rounded-xl border border-line-strong text-sm font-bold">שליחת בדיקה</button>
          <button onClick={() => act("disconnect")} className="h-10 px-3 rounded-xl text-sm text-muted hover:underline">ניתוק</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {tg.link && <a href={tg.link} target="_blank" rel="noreferrer" className="h-11 px-4 rounded-xl bg-accent text-white text-sm font-bold flex items-center">1. פותחים את הבוט ולוחצים Start</a>}
          <button onClick={() => act("connect")} className="h-11 px-4 rounded-xl bg-ink text-white text-sm font-bold">2. לחצתי, לחבר אותי</button>
        </div>
      )}
      {msg && <p className="text-sm text-body mt-2">{msg}</p>}
    </section>
  );
}

/** a short snowfall + a note, once per new paid order; quiet when the system asks for less motion */
function Celebration({ count, share, onDone }: { count: number; share: number; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 6000); return () => clearTimeout(t); }, [onDone]);
  const flakes = useMemo(() => Array.from({ length: 36 }, (_, i) => ({ left: (i * 37) % 100, delay: (i % 9) * 0.12, size: 4 + (i % 4) * 2 })), []);
  return (
    <div className="fixed inset-0 z-[70] pointer-events-none" aria-live="polite">
      <div className="absolute inset-0 overflow-hidden motion-reduce:hidden">
        {flakes.map((f, i) => (
          <span key={i} className="absolute top-[-12px] rounded-full bg-white shadow-[0_0_0_1px_rgba(22,82,240,.15)] animate-[ss-snow_1.6s_ease-in_forwards]"
            style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDelay: `${f.delay}s` }} />
        ))}
      </div>
      <div className="absolute inset-x-4 top-20 lg:top-8 mx-auto max-w-sm pointer-events-auto rounded-2xl bg-white border border-line shadow-xl p-4 text-center" role="status">
        <div className="font-display text-xl font-extrabold text-ink">{count === 1 ? "עוד חופשה נסגרה!" : `${count} חופשות נסגרו!`}</div>
        <div className="text-sm text-body mt-1">{share > 0 ? <>החלק שלך: <b className="text-ok">{eur(share)}</b></> : "החלק שלך יתעדכן כשהרווח ייקבע."} הגולש שלך התקדם במסלול.</div>
        <button onClick={onDone} className="mt-3 h-10 px-4 rounded-xl bg-soft text-sm font-bold">סגירה</button>
      </div>
      <style>{`@keyframes ss-snow { to { transform: translateY(105vh); opacity: .2 } }`}</style>
    </div>
  );
}

function AdminView({ d, tg, msg, act }: { d: OrdersRes; tg: Tg | null; msg: string; act: (a: string) => void }) {
  return (
    <div className="p-4 md:p-8 max-w-6xl" dir="rtl">
      <PageHead title="אנשי מכירות" sub="הרווח של כל איש מכירות מההזמנות שלו." />
      <div className="rounded-3xl border border-line bg-white overflow-x-auto mb-5">
        <table className="w-full text-sm min-w-[640px]">
          <thead><tr className="text-right text-xs text-muted border-b border-line">
            <th className="p-3">איש מכירות</th><th className="p-3">הזמנות</th><th className="p-3">מכירות</th><th className="p-3">רווח</th><th className="p-3">החלק שלו</th><th className="p-3">ממתינות לרווח</th>
          </tr></thead>
          <tbody>{(d.sellers ?? []).map(s => { const t = d.bySeller?.[s.email]; return (
            <tr key={s.email} className="border-b border-line last:border-0">
              <td className="p-3"><div className="font-bold">{s.name}</div><div className="text-xs text-muted">{s.email} · {Math.round(s.share * 100)}%</div></td>
              <td className="p-3 tabular-nums">{t?.orders ?? 0}</td><td className="p-3 tabular-nums">{eur(t?.sales ?? 0)}</td>
              <td className="p-3 tabular-nums">{eur(t?.profit ?? 0)}</td><td className="p-3 font-bold text-ok tabular-nums">{eur(t?.share ?? 0)}</td>
              <td className="p-3 tabular-nums">{t?.waitingProfit ?? 0}</td>
            </tr>); })}</tbody>
        </table>
        <p className="text-xs text-muted p-3 border-t border-line">ב״הזמנות ורווח״ אפשר לשייך הזמנה לאיש מכירות או להוציא אותה ממנו, ולתקן את הרווח שלה.</p>
      </div>
      <TelegramBox tg={tg} admin msg={msg} act={act} />
    </div>
  );
}
