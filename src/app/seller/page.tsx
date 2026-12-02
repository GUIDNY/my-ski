"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { eur, dm, ORDER_STATUS, Panel, Pill, StatRow, PageHead, Empty } from "@/components/seller-ui";
import { inBucket, leadAt, type Bucket } from "@/lib/lead-buckets";
import { IconArrow, IconBell, IconFlag } from "@/components/seller/icons";

/*
 * The seller's work board: the month's goal, the leads in numbers (each opens the
 * filtered list), today's plan (who waits for a person, new today, who to check in
 * with, who is hot), the cheapest weeks to offer now with a direct flight we
 * already checked, and the money: his share of PAID orders, apart from what open
 * quotes might bring. Idan gets the same board for all leads, plus every seller's
 * totals and goals.
 */
type Totals = { orders: number; sales: number; profit: number; share: number; waitingProfit: number };
type Order = { code: string; customer: string; phone?: string; apartment: string; checkin: string | null; total: number; status: string; createdAt: string; profit: number | null; share: number | null; counts: boolean; owner?: string | null };
type Seller = { email: string; name: string; share: number };
type OrdersRes = { ok: boolean; admin: boolean; seller?: Seller; sellers?: Seller[]; orders: Order[]; totals?: Totals; bySeller?: Record<string, Totals> };
type Tg = { configured: boolean; bot?: string | null; connected?: boolean; link?: string | null };
type Lead = { lead: string; name: string; phone: string; channel: string; firstAt: string; lastAt: string; lastMessage: string; status: string; live: boolean; lastIdanAt: string; quotes: number; lastTotal: number; order: unknown; owner?: string | null };
type Quote = { id: string; phone: string; share: number | null; total: number; createdAt: string };
type Goal = { orders?: number; share?: number };
type Deal = { week: string; end: string; apartment: number; name: string; guests: number; open: number; flight: { price: number | null; dest: string; airline: string; checkedAt: string } | null };

const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const ago = (s: string) => {
  const t = leadAt(s); if (!t) return "";
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return m < 1 ? "עכשיו" : `לפני ${m} דק׳`;
  const h = Math.round(m / 60); if (h < 24) return `לפני ${h} שע׳`;
  const d = Math.round(h / 24); return d === 1 ? "אתמול" : `לפני ${d} ימים`;
};
const digits = (p: string) => String(p || "").replace(/\D/g, "");
const leadName = (l: Lead) => l.name?.trim() || (l.channel === "web" ? "גולש באתר" : "לקוח בוואטסאפ");
const hello = () => { const h = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", hour12: false })); return h >= 5 && h < 12 ? "בוקר טוב" : h >= 12 && h < 17 ? "צהריים טובים" : h >= 17 && h < 22 ? "ערב טוב" : "לילה טוב"; };

export default function SellerBoard() {
  const [d, setD] = useState<OrdersRes | null>(null);
  const [tg, setTg] = useState<Tg | null>(null);
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [goals, setGoals] = useState<Record<string, Goal>>({});
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const get = (u: string) => authFetch(u).then(r => r.json()).catch(() => null);
    const [a, b, c, q, g, x] = await Promise.all([get("/api/seller/orders"), get("/api/seller/telegram"), get("/api/seller/chats"), get("/api/seller/quotes?days=30"), get("/api/seller/goal"), get("/api/seller/deals")]);
    if (a?.ok) setD(a); else setErr("לא הצלחתי לטעון את הנתונים. נסו לרענן.");
    if (b?.ok) setTg(b);
    setLeads(c?.ok ? c.chats : []);
    setQuotes(q?.ok ? q.quotes : []);
    setDeals(x?.ok ? x.deals : []);
    if (g?.ok) { setGoal(g.goal ?? null); setGoals(g.goals ?? {}); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const tgAction = async (action: string) => {
    setMsg("…");
    const r = await authFetch("/api/seller/telegram", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).then(x => x.json()).catch(() => null);
    if (action === "connect") setMsg(r?.ok ? "מחובר! שלחנו הודעה בטלגרם." : "עוד לא ראינו את ההודעה לבוט. פותחים את הבוט, לוחצים Start, ומנסים שוב.");
    else if (action === "test") setMsg(r?.ok ? "נשלחה הודעת בדיקה." : "השליחה לא הצליחה.");
    else setMsg(r?.ok ? "נותק." : "לא הצליח.");
    load();
  };
  const saveGoal = async (g: Goal, email?: string) => {
    const r = await authFetch("/api/seller/goal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...g, ...(email ? { email } : {}) }) }).then(x => x.json()).catch(() => null);
    if (r?.ok) await load();
    return !!r?.ok;
  };

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const paidMonth = (d?.orders ?? []).filter(o => o.counts && new Date(o.createdAt) >= monthStart);
  const monthShare = paidMonth.reduce((s, o) => s + (o.share ?? 0), 0);

  const L = leads ?? [];
  const count = (b: Bucket) => L.filter(l => inBucket(l, b)).length;
  const list = (b: Bucket, n = 3) => L.filter(l => inBucket(l, b)).sort((a, z) => leadAt(a.lastAt) - leadAt(z.lastAt)).slice(0, n);
  const openQuotes = useMemo(() => {
    const ordered = new Set((d?.orders ?? []).map(o => digits(o.phone || "")).filter(Boolean));
    return (quotes ?? []).filter(q => q.share != null && !ordered.has(digits(q.phone)));
  }, [quotes, d]);
  const potential = openQuotes.reduce((s, q) => s + (q.share ?? 0), 0);
  const t = d?.totals;
  const admin = !!d?.admin;
  const loading = leads === null;

  return (
    <div className="p-4 md:p-8 max-w-6xl" dir="rtl">
      <PageHead title={`${hello()}${d?.seller ? `, ${d.seller.name}` : ""}`}
        sub={`${now.toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem", weekday: "long", day: "numeric", month: "long" })} · ${admin ? "כל הלידים של כל אנשי המכירות" : "הלידים שלך והלידים הפנויים"}`}>
        <a href="/seller/chats" className="h-11 px-4 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-bold flex items-center gap-2">ללידים ולשיחות <IconArrow size={17} /></a>
      </PageHead>
      {err && <p className="mb-3 text-sm font-bold text-danger">{err}</p>}

      {/* ── the month's goal ── */}
      {!admin && <GoalBox month={MONTHS[now.getMonth()]} goal={goal} paid={paidMonth.length} share={monthShare} save={saveGoal} />}

      {/* ── the leads in numbers ── */}
      <div className="mb-4 md:mb-5">
        <StatRow items={[
          ...(admin ? [{ k: "כל הלידים", v: loading ? "…" : String(L.length), href: "/seller/chats" }] : [{ k: "הלידים שלי", v: loading ? "…" : String(count("mine")), href: "/seller/chats?f=mine" }, { k: "פנויים לקחת", v: loading ? "…" : String(count("free")), href: "/seller/chats?f=free" }]),
          { k: "חדשים היום", v: loading ? "…" : String(count("new")), href: "/seller/chats?f=new" },
          { k: "פתוחים", v: loading ? "…" : String(count("open")), href: "/seller/chats?f=open" },
          { k: "חמים", v: loading ? "…" : String(count("hot")), tone: "warn" as const, href: "/seller/chats?f=hot" },
          { k: "קרים", v: loading ? "…" : String(count("cold")), tone: "muted" as const, href: "/seller/chats?f=cold" },
        ]} />
        <p className="text-[12px] text-muted mt-1.5 px-1">חם: כתב ב-3 הימים האחרונים וקיבל הצעה או ביקש נציג. קר: לא כתב יותר משבוע. לוחצים על מספר כדי לראות את הלידים.</p>
      </div>

      <div className="grid lg:grid-cols-[1.15fr_1fr] gap-4 md:gap-5 mb-4 md:mb-5">
        {/* ── today's plan ── */}
        <Panel title="הלו״ז להיום">
          {loading ? <p className="text-sm text-muted">…</p> : (
            <div className="space-y-4">
              {([
                ["needs", "מחכים שאדם יענה", "הבוט העביר אליכם, או שהשיחה אצלכם"],
                ["new", "נכנסו היום", "לידים חדשים מהיום"],
                ["followup", "לחזור אליהם", "קיבלו הצעה לפני 2–10 ימים ועוד לא הזמינו"],
                ["hot", "חמים", "כתבו לאחרונה וקרובים להחלטה"],
              ] as [Bucket, string, string][]).map(([b, title, hint]) => {
                const n = count(b), items = list(b);
                return (
                  <div key={b}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2"><span className="font-bold text-ink">{title}</span><span className={`min-w-6 h-6 px-1.5 rounded-full text-[12px] font-extrabold flex items-center justify-center ${n ? (b === "needs" ? "bg-danger text-white" : "bg-ink text-white") : "bg-soft text-muted"}`}>{n}</span></div>
                      {n > 0 && <a href={`/seller/chats?f=${b}`} className="text-[13px] font-bold text-accent">לכולם</a>}
                    </div>
                    <div className="text-[12px] text-muted mb-1.5">{hint}</div>
                    {items.length > 0 && (
                      <ul className="rounded-xl border border-line divide-y divide-line">
                        {items.map(l => (
                          <li key={l.lead}>
                            <a href={`/seller/chats?lead=${encodeURIComponent(l.lead)}`} className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-soft">
                              <span className="min-w-0">
                                <span className="flex items-center gap-1.5">
                                  <span className="font-bold text-[14px] text-ink truncate">{leadName(l)}</span>
                                  {!l.owner && !admin && <Pill cls="bg-warn-soft text-warn">פנוי</Pill>}
                                  {l.lastTotal > 0 && <span className="text-[12px] text-body tabular-nums">{eur(l.lastTotal)}</span>}
                                </span>
                                {l.lastMessage && <span className="block text-[13px] text-body truncate">{l.lastMessage}</span>}
                              </span>
                              <span className="text-[12px] text-muted shrink-0">{ago(l.lastAt)}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        {/* ── cheapest weeks to offer ── */}
        <Panel title="הדילים הכי זולים עכשיו" action={<span className="text-[12px] text-muted">שבת עד שבת</span>}>
          {deals === null ? <p className="text-sm text-muted">…</p> : deals.length === 0 ? <Empty>אין כרגע שבועות פנויים בדירות הסוכנות.</Empty> : (
            <ul className="divide-y divide-line -mx-4 md:-mx-5">
              {deals.map(x => (
                <li key={x.week} className="px-4 md:px-5 py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-bold text-ink">{dm(x.week)}–{dm(x.end)}</span>
                    <span className="font-display font-extrabold text-ink tabular-nums">דירה {eur(x.apartment)}</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 text-[13px] mt-0.5">
                    <span className="text-body truncate">{x.name}{x.guests ? ` · עד ${x.guests}` : ""} · {x.open} פנויות</span>
                    {x.flight?.price ? <span className="text-ok-text font-bold whitespace-nowrap">טיסה ישירה {eur(x.flight.price)} לאדם</span> : <span className="text-muted whitespace-nowrap">טיסה לא נבדקה</span>}
                  </div>
                  {x.flight?.price ? <div className="text-[11px] text-muted mt-0.5 text-left">{x.flight.dest === "LYS" ? "ליון" : x.flight.dest === "GVA" ? "ז׳נבה" : x.flight.dest}{x.flight.airline ? ` · ${x.flight.airline}` : ""} · נבדק {dm(x.flight.checkedAt)}</div> : null}
                </li>
              ))}
            </ul>
          )}
          <p className="text-[12px] text-muted mt-3">מחיר הדירה לשבוע, לכל הדירה. הטיסה: המחיר הזול שכבר בדקנו לאותו שבוע, והוא יכול להשתנות. לפני שמבטיחים מחיר, מכינים הצעה.</p>
        </Panel>
      </div>

      {/* ── the money ── */}
      {!admin && (
        <div className="mb-4 md:mb-5">
          <StatRow items={[
            { k: "החלק שלך החודש", v: t ? eur(monthShare) : "…", s: `${paidMonth.length} הזמנות ששולמו`, tone: "good" },
            { k: "החלק שלך עד היום", v: t ? eur(t.share) : "…", s: t ? `${t.orders} הזמנות ששולמו` : "" },
            { k: "מחכות לעדכון רווח", v: t ? String(t.waitingProfit) : "…", s: "החלק נכנס כשהרווח מתעדכן", tone: t?.waitingProfit ? "warn" : "muted" },
            { k: "אם ההצעות ייסגרו", v: quotes === null ? "…" : eur(potential), s: `${openQuotes.length} הצעות פתוחות · עוד לא הרווחת`, tone: "muted", href: "/seller/quotes" },
          ]} />
        </div>
      )}

      {admin && d && <SellersTable d={d} goals={goals} save={saveGoal} />}

      <div className="grid lg:grid-cols-[1.15fr_1fr] gap-4 md:gap-5 mb-4 md:mb-5">
        <Panel title="הזמנות אחרונות" action={<a href="/seller/orders" className="text-sm font-bold text-accent">הכול</a>} pad={false}>
          {!d ? <p className="px-5 pb-5 text-sm text-muted">…</p> : d.orders.length === 0 ? <div className="px-4 md:px-5 pb-5"><Empty>עוד אין הזמנות. לקוח שכתבת לו מ״לידים ושיחות״ ומזמין אחר כך נרשם לך אוטומטית.</Empty></div> :
            d.orders.slice(0, 5).map(o => (
              <div key={o.code} className="flex items-center justify-between gap-3 px-4 md:px-5 py-3 border-t border-line text-sm">
                <div className="min-w-0">
                  <div className="font-bold truncate">{o.customer || "לקוח"} <span className="text-muted font-normal">· {o.code}</span></div>
                  <div className="text-[12px] text-muted truncate">{o.apartment}{o.checkin ? ` · ${dm(o.checkin)}` : ""}</div>
                </div>
                <div className="text-left shrink-0">
                  <Pill cls={ORDER_STATUS[o.status]?.cls ?? "bg-soft"}>{ORDER_STATUS[o.status]?.label ?? o.status}</Pill>
                  <div className="tabular-nums mt-1 text-body">{eur(o.total)}{!admin && o.share != null && <b className="text-ok"> · שלך {eur(o.share)}</b>}</div>
                </div>
              </div>
            ))}
        </Panel>
        <TelegramBox tg={tg} admin={admin} msg={msg} act={tgAction} />
      </div>
    </div>
  );
}

function GoalBox({ month, goal, paid, share, save }: { month: string; goal: Goal | null; paid: number; share: number; save: (g: Goal) => Promise<boolean> }) {
  const [edit, setEdit] = useState(false);
  const [o, setO] = useState("");
  const [s, setS] = useState("");
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const open = () => { setO(goal?.orders ? String(goal.orders) : ""); setS(goal?.share ? String(goal.share) : ""); setBad(false); setEdit(true); };
  const bar = (v: number, max: number) => (
    <div className="h-2.5 rounded-full bg-soft-2 overflow-hidden" role="progressbar" aria-valuenow={v} aria-valuemax={max}><div className={`h-full rounded-full ${v >= max ? "bg-ok" : "bg-accent"}`} style={{ width: `${Math.min(100, Math.round((v / max) * 100))}%` }} /></div>
  );
  return (
    <Panel className="mb-4 md:mb-5" title={<span className="flex items-center gap-2"><IconFlag size={18} className="text-accent" />היעד של {month}</span>}
      action={!edit && <button type="button" onClick={open} className="h-9 px-3 rounded-xl border border-line-strong text-sm font-bold text-ink hover:bg-soft">{goal ? "שינוי" : "הצבת יעד"}</button>}>
      {edit ? (
        <form className="flex flex-wrap items-end gap-3" onSubmit={async e => { e.preventDefault(); setBusy(true); const ok = await save({ orders: Number(o) || undefined, share: Number(s) || undefined }); setBusy(false); if (ok) setEdit(false); else setBad(true); }}>
          <label className="text-sm font-bold text-body">הזמנות ששולמו בחודש
            <input value={o} onChange={e => setO(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="למשל 5" className="block mt-1 w-32 h-11 rounded-xl border border-line-strong px-3 text-[16px] tabular-nums" />
          </label>
          <label className="text-sm font-bold text-body">החלק שלך בחודש (€)
            <input value={s} onChange={e => setS(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="למשל 1000" className="block mt-1 w-36 h-11 rounded-xl border border-line-strong px-3 text-[16px] tabular-nums" />
          </label>
          <button disabled={busy} className="h-11 px-5 rounded-xl bg-accent text-white text-sm font-bold disabled:opacity-50">{busy ? "שומר…" : "שמירה"}</button>
          <button type="button" onClick={() => setEdit(false)} className="h-11 px-3 text-sm font-bold text-muted">ביטול</button>
          {bad && <p className="w-full text-sm font-bold text-danger">לא נשמר, נסו שוב.</p>}
        </form>
      ) : !goal ? (
        <p className="text-sm text-body">עוד אין יעד לחודש. יעד קטן וברור עוזר: כמה הזמנות ששולמו, וכמה כסף בשבילך.</p>
      ) : (
        <div className="grid md:grid-cols-2 gap-4 md:gap-8">
          {goal.orders ? (
            <div>
              <div className="flex items-baseline justify-between mb-1.5"><span className="text-sm font-bold text-body">הזמנות ששולמו</span><span className="font-display font-extrabold tabular-nums" dir="ltr">{paid} / {goal.orders}</span></div>
              {bar(paid, goal.orders)}
              <div className="text-[12px] text-muted mt-1">{paid >= goal.orders ? "הגעת ליעד" : `עוד ${goal.orders - paid} ליעד`}</div>
            </div>
          ) : null}
          {goal.share ? (
            <div>
              <div className="flex items-baseline justify-between mb-1.5"><span className="text-sm font-bold text-body">החלק שלך</span><span className="font-display font-extrabold tabular-nums" dir="ltr">{eur(share)} / {eur(goal.share)}</span></div>
              {bar(share, goal.share)}
              <div className="text-[12px] text-muted mt-1">{share >= goal.share ? "הגעת ליעד" : `עוד ${eur(goal.share - share)} ליעד`}</div>
            </div>
          ) : null}
        </div>
      )}
    </Panel>
  );
}

function SellersTable({ d, goals, save }: { d: OrdersRes; goals: Record<string, Goal>; save: (g: Goal, email?: string) => Promise<boolean> }) {
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  return (
    <Panel className="mb-4 md:mb-5" title="אנשי המכירות" pad={false}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[720px]">
          <thead><tr className="text-right text-[12px] text-muted border-y border-line bg-soft">
            <th className="px-4 py-2.5">איש מכירות</th><th className="px-3 py-2.5">שולמו החודש</th><th className="px-3 py-2.5">יעד הזמנות</th><th className="px-3 py-2.5">יעד חלק (€)</th><th className="px-3 py-2.5">כל ההזמנות</th><th className="px-3 py-2.5">רווח</th><th className="px-3 py-2.5">החלק שלו</th>
          </tr></thead>
          <tbody>{(d.sellers ?? []).map(s => {
            const t = d.bySeller?.[s.email];
            const m = d.orders.filter(o => o.owner === s.email && o.counts && new Date(o.createdAt) >= monthStart).length;
            const g = goals[s.email] ?? {};
            const field = (k: "orders" | "share") => (
              <input key={`${s.email}-${k}-${g[k] ?? ""}`} defaultValue={g[k] ?? ""} inputMode="numeric" placeholder="—" aria-label={k === "orders" ? `יעד הזמנות ל${s.name}` : `יעד חלק ל${s.name}`}
                onBlur={e => { const v = Number(e.target.value.replace(/\D/g, "")) || undefined; if (v !== g[k]) save({ orders: g.orders, share: g.share, [k]: v }, s.email); }}
                className="w-20 h-9 rounded-lg border border-line-strong px-2 tabular-nums" />
            );
            return (
              <tr key={s.email} className="border-b border-line last:border-0">
                <td className="px-4 py-3"><div className="font-bold">{s.name}</div><div className="text-[12px] text-muted">{s.email} · {Math.round(s.share * 100)}%</div></td>
                <td className="px-3 py-3 tabular-nums font-bold">{m}</td>
                <td className="px-3 py-3">{field("orders")}</td>
                <td className="px-3 py-3">{field("share")}</td>
                <td className="px-3 py-3 tabular-nums">{t?.orders ?? 0}</td>
                <td className="px-3 py-3 tabular-nums">{eur(t?.profit ?? 0)}</td>
                <td className="px-3 py-3 tabular-nums font-bold text-ok">{eur(t?.share ?? 0)}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <p className="text-[12px] text-muted px-4 py-3 border-t border-line">היעד שתקבע מופיע לאיש המכירות בעמוד הראשי שלו, והוא יכול גם לשנות אותו.</p>
    </Panel>
  );
}

function TelegramBox({ tg, admin, msg, act }: { tg: Tg | null; admin: boolean; msg: string; act: (a: string) => void }) {
  return (
    <Panel title={<span className="flex items-center gap-2"><IconBell size={18} className="text-accent" />התראות בטלגרם</span>}>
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
          <Pill cls="bg-ok-soft text-ok-text">מחובר</Pill>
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
    </Panel>
  );
}
