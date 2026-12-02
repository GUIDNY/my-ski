"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { eur, dm, Panel, Pill, Empty, Segmented } from "@/components/seller-ui";
import { inBucket, leadAt, RECENT_DAYS, type Bucket } from "@/lib/lead-buckets";
import { IconGift } from "@/components/seller/icons";

/*
 * The seller's home, in Idan's order (2.12.2026):
 *   1. above the fold: today's plan (numbered tasks with one action each: answer, follow
 *      up, send a deal) next to the hot deals (the 3 cheapest weeks soon, per person for
 *      2/3/4, "שלח ללקוח" copies a ready WhatsApp text) — sales-psychology rules from ChatGPT
 *   2. the month's goal in one line (Idan sets: deals + € gift, and € share; fireworks once)
 *   3. the hot leads of the last days, and the deals by month
 *   4. lower down, all the leads of all time, for a quiet day
 * Idan also gets every seller's goals to set.
 */
type Order = { code: string; phone?: string; total: number; status: string; createdAt: string; share: number | null; counts: boolean; owner?: string | null };
type Seller = { email: string; name: string; share: number };
type OrdersRes = { ok: boolean; admin: boolean; seller?: Seller; sellers?: Seller[]; orders: Order[] };
type Lead = { lead: string; name: string; phone: string; channel: string; firstAt: string; lastAt: string; lastMessage: string; status: string; live: boolean; lastIdanAt: string; quotes: number; lastTotal: number; order: unknown; owner?: string | null; note?: string; lastQuote?: string; messages?: number };
type Goal = { orders?: number; share?: number; bonus?: number };
type Group = { people: number; apartment: number; name: string; fits: number; perPerson: number; withFlight: boolean; estimate: boolean };
type Deal = { week: string; end: string; open: number; groups: Group[]; image?: string | null; flight: { price: number; dest: string; airline: string; checkedAt: string } | null };

const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const ago = (s: string) => {
  const t = leadAt(s); if (!t) return "";
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return m < 1 ? "עכשיו" : `לפני ${m} דק׳`;
  const h = Math.round(m / 60); if (h < 24) return `לפני ${h} שע׳`;
  const d = Math.round(h / 24); return d === 1 ? "אתמול" : `לפני ${d} ימים`;
};
const leadName = (l: Lead) => l.name?.trim() || (l.channel === "web" ? "גולש באתר" : "לקוח בוואטסאפ");
const hello = () => { const h = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", hour12: false })); return h >= 5 && h < 12 ? "בוקר טוב" : h >= 12 && h < 17 ? "צהריים טובים" : h >= 17 && h < 22 ? "ערב טוב" : "לילה טוב"; };
/** hot first, then the newest */
const byHeat = (a: Lead, b: Lead) => Number(inBucket(b, "hot")) - Number(inBucket(a, "hot")) || leadAt(b.lastAt) - leadAt(a.lastAt);

export default function SellerHome() {
  const [d, setD] = useState<OrdersRes | null>(null);
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [goals, setGoals] = useState<Record<string, Goal>>({});
  const [err, setErr] = useState("");
  const [party, setParty] = useState("");
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(async () => {
    const get = (u: string) => authFetch(u).then(r => r.json()).catch(() => null);
    const [a, c, g, x] = await Promise.all([get("/api/seller/orders"), get("/api/seller/chats"), get("/api/seller/goal"), get("/api/seller/deals")]);
    if (a?.ok) setD(a); else setErr("לא הצלחתי לטעון את הנתונים. נסו לרענן.");
    setLeads(c?.ok ? c.chats : []);
    setLoadedAt(Date.now());
    setDeals(x?.ok ? x.deals : []);
    if (g?.ok) { setGoal(g.goal ?? null); setGoals(g.goals ?? {}); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const now = new Date();
  const monthKey = `${now.getFullYear()}-${now.getMonth() + 1}`;
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const paidMonth = (d?.orders ?? []).filter(o => o.counts && new Date(o.createdAt) >= monthStart);
  const monthShare = paidMonth.reduce((s, o) => s + (o.share ?? 0), 0);
  const admin = !!d?.admin;

  // fireworks once per month per goal, when it's reached
  useEffect(() => {
    if (!d || admin || !goal || !d.seller) return;
    const hits: string[] = [];
    if (goal.orders && paidMonth.length >= goal.orders) hits.push("orders");
    if (goal.share && monthShare >= goal.share) hits.push("share");
    for (const h of hits) {
      const k = `ss_goal_${d.seller.email}_${monthKey}_${h}`;
      let seen = false;
      try { seen = !!localStorage.getItem(k); localStorage.setItem(k, "1"); } catch { seen = true; }
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (!seen) { setParty(h === "orders" ? (goal.bonus ? `הגעת ליעד ההזמנות! מגיעה לך מתנה של ${eur(goal.bonus)}` : "הגעת ליעד ההזמנות של החודש!") : `הגעת ל-${eur(goal.share)} החודש!`); break; }
    }
  }, [d, goal, admin, paidMonth.length, monthShare, monthKey]);

  const L = useMemo(() => leads ?? [], [leads]);
  const fresh = useMemo(() => L.filter(l => inBucket(l, "recent") && inBucket(l, "open")).sort(byHeat), [L]);
  const freeFresh = fresh.filter(l => !l.owner), mineFresh = fresh.filter(l => l.owner);
  const top = admin ? fresh.slice(0, 7) : [...freeFresh, ...mineFresh].slice(0, 7);
  const count = (b: Bucket) => L.filter(l => inBucket(l, b)).length;
  const loading = leads === null;

  // today's plan: numbered tasks, the most urgent first, one clear action each
  type Task = { l: Lead; kind: "answer" | "follow" | "deal"; why: string };
  const plan = useMemo<Task[]>(() => {
    const seen = new Set<string>();
    const out: Task[] = [];
    const push = (l: Lead, kind: Task["kind"], why: string) => { if (!seen.has(l.lead)) { seen.add(l.lead); out.push({ l, kind, why }); } };
    // the hottest and newest first (Idan, 2.12): fresh "needs a person", hot, new today; older follow-ups last
    const newest = (a: Lead, b: Lead) => leadAt(b.lastAt) - leadAt(a.lastAt);
    const fresh2 = (l: Lead) => loadedAt - leadAt(l.lastAt) <= 2 * 864e5;
    L.filter(l => inBucket(l, "needs") && fresh2(l)).sort(newest).forEach(l => push(l, "answer", "מחכה שאדם יענה"));
    L.filter(l => inBucket(l, "hot")).sort(newest).forEach(l => push(l, "answer", l.lastTotal ? `חם · קיבל הצעה של ${eur(l.lastTotal)}` : "חם · כתב לאחרונה"));
    L.filter(l => inBucket(l, "new") && !l.quotes).sort(newest).forEach(l => push(l, "deal", "נכנס היום, עוד לא קיבל הצעה"));
    L.filter(l => inBucket(l, "needs")).sort(newest).forEach(l => push(l, "answer", "מחכה שאדם יענה"));
    L.filter(l => inBucket(l, "followup")).sort(newest).forEach(l => push(l, "follow", `קיבל הצעה${l.lastTotal ? ` של ${eur(l.lastTotal)}` : ""} ועוד לא הזמין`));
    return out;
  }, [L, loadedAt]);
  const ACTION = { answer: "לענות", follow: "לחזור אליו", deal: "לשלוח דיל" } as const;
  const [openTask, setOpenTask] = useState<string | null>(null);

  return (
    <div className="p-4 md:p-8 max-w-6xl" dir="rtl">
      {party && <Fireworks text={party} onDone={() => setParty("")} />}
      {/* a quiet mountain strip with the title */}
      <div className="relative rounded-2xl overflow-hidden mb-4 md:mb-5 h-[92px] md:h-[110px] bg-[#C6DDF4]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/hero-vt.webp" alt="" className="absolute inset-0 w-full h-full object-cover object-[center_38%]" />
        <div className="absolute inset-0 bg-gradient-to-l from-white/90 via-white/55 to-white/0" />
        <div className="relative h-full flex flex-col justify-center px-4 md:px-6">
          <h1 className="font-display text-[24px] md:text-[30px] font-extrabold text-ink leading-tight">היום שלי{d?.seller ? `, ${d.seller.name}` : ""}</h1>
          <p className="text-[13px] md:text-sm text-body">{hello()} · {now.toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem", weekday: "long", day: "numeric", month: "long" })}</p>
        </div>
      </div>
      {err && <p className="mb-3 text-sm font-bold text-danger">{err}</p>}

      {/* ── 1. today's plan + the hot deals, above the fold ── */}
      <div className="grid lg:grid-cols-[1.1fr_1fr] gap-4 md:gap-5 mb-4 md:mb-5">
        <Panel title="התוכנית להיום" action={!loading && plan.length > 0 && <span className="text-[13px] text-muted">{plan.length} משימות</span>} pad={false}>
          {loading ? <p className="px-5 pb-5 text-sm text-muted">…</p> : plan.length === 0 ? (
            <div className="px-4 md:px-5 pb-5"><Empty>אין היום מי שמחכה. זה הזמן לשלוח דיל חם ללקוחות ישנים.</Empty></div>
          ) : (
            <ol className="border-t border-line divide-y divide-line">
              {plan.slice(0, 6).map((x, i) => {
                const opened = openTask === x.l.lead;
                const phone = String(x.l.phone || "").replace(/\D/g, "");
                return (
                <li key={x.l.lead}>
                  <div className="flex items-center gap-2 md:gap-3 px-3 md:px-5 py-3">
                    <span className={`w-7 h-7 shrink-0 rounded-full font-display font-extrabold text-[14px] flex items-center justify-center ${i === 0 ? "bg-[#E8651A] text-white" : "bg-soft text-ink"}`}>{i + 1}</span>
                    <button type="button" onClick={() => setOpenTask(opened ? null : x.l.lead)} aria-expanded={opened} className="min-w-0 flex-1 text-right">
                      <span className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-ink truncate">{leadName(x.l)}</span>
                        {!admin && !x.l.owner && <Pill cls="bg-ok-soft text-ok-text">פנוי לתפוס</Pill>}
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className={`text-muted transition-transform ${opened ? "rotate-180" : ""}`} aria-hidden><path d="m6 9 6 6 6-6" /></svg>
                      </span>
                      <span className="block text-[13px] text-body truncate">{x.why} · {ago(x.l.lastAt)}</span>
                    </button>
                    {phone.length >= 9 && (
                      <a href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer" aria-label={`וואטסאפ פרטי ל${leadName(x.l)}`} title="וואטסאפ מהטלפון שלך"
                        className="shrink-0 h-10 w-10 md:w-auto md:px-3 rounded-xl bg-ok-soft text-ok-text text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-[#D5EEDF]">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2z" /></svg>
                        <span className="hidden md:inline">פרטי</span>
                      </a>
                    )}
                    <a href={`/seller/chats?lead=${encodeURIComponent(x.l.lead)}`} className={`shrink-0 h-10 px-3 md:px-4 rounded-xl text-sm font-bold flex items-center ${x.kind === "answer" ? "bg-accent text-white hover:bg-accent-hover" : x.kind === "deal" ? "bg-ink text-white" : "border border-line-strong text-ink hover:bg-soft"}`}>{ACTION[x.kind]}</a>
                  </div>
                  {opened && (
                    <div className="mx-3 md:mx-5 mb-3 rounded-xl bg-soft px-3.5 py-3 text-[13px] text-body space-y-1.5">
                      {x.l.lastMessage && <p><b className="text-ink">ההודעה האחרונה:</b> {x.l.lastMessage}</p>}
                      {x.l.lastTotal > 0 && <p><b className="text-ink">הצעה אחרונה:</b> {eur(x.l.lastTotal)}{x.l.quotes > 1 ? ` (${x.l.quotes} הצעות)` : ""}</p>}
                      <p><b className="text-ink">הערות:</b> {x.l.note?.trim() || "אין עדיין. אפשר לכתוב הערה במסך השיחה."}</p>
                      <p className="text-muted">{x.l.channel === "web" ? "צ׳אט באתר" : "WhatsApp"} · פנייה ראשונה {ago(x.l.firstAt)}{x.l.messages ? ` · ${x.l.messages} הודעות` : ""}</p>
                    </div>
                  )}
                </li>
                );
              })}
            </ol>
          )}
          {plan.length > 6 && <a href="/seller/chats" className="block px-4 md:px-5 py-3 border-t border-line text-sm font-bold text-accent">עוד {plan.length - 6} משימות</a>}
        </Panel>
        <HotDeals deals={deals} />
      </div>

      {/* ── 2. the goal, one line ── */}
      {!admin && <GoalStrip month={MONTHS[now.getMonth()]} goal={goal} paid={paidMonth.length} share={monthShare} loaded={!!d} />}
      {admin && d && <GoalsTable d={d} goals={goals} reload={load} />}
      {admin && d && (d.sellers ?? []).some(s => goals[s.email]?.orders || goals[s.email]?.share) && (
        <section className="mb-4 md:mb-5">
          <h2 className="font-display font-extrabold text-[17px] text-ink mb-2">כך היעדים נראים אצל אנשי המכירות</h2>
          {(d.sellers ?? []).filter(s => goals[s.email]?.orders || goals[s.email]?.share).map(s => {
            const mine = d.orders.filter(o => o.owner === s.email && o.counts && new Date(o.createdAt) >= monthStart);
            return (
              <div key={s.email}>
                <div className="text-[13px] font-bold text-muted mb-1 px-1">{s.name}</div>
                <GoalStrip month={MONTHS[now.getMonth()]} goal={goals[s.email]} paid={mine.length} share={mine.reduce((t, o) => t + (o.share ?? 0), 0)} loaded />
              </div>
            );
          })}
        </section>
      )}

      {/* ── 3. hot leads of the last days ── */}
      <div className="grid lg:grid-cols-[1.1fr_1fr] gap-4 md:gap-5 mb-4 md:mb-5">
        <Panel title={`לידים חמים מ-${RECENT_DAYS} הימים האחרונים`}
          action={<a href="/seller/chats" className="text-sm font-bold text-accent">לכל הלידים</a>} pad={false}>
          {loading ? <p className="px-5 pb-5 text-sm text-muted">…</p> : top.length === 0 ? (
            <div className="px-4 md:px-5 pb-5"><Empty>אין לידים חדשים בימים האחרונים.</Empty></div>
          ) : (
            <ul className="border-t border-line divide-y divide-line">
              {top.map(l => {
                const hot = inBucket(l, "hot");
                return (
                  <li key={l.lead}>
                    <a href={`/seller/chats?lead=${encodeURIComponent(l.lead)}`} className="flex items-center gap-3 px-4 md:px-5 py-3 hover:bg-soft">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${hot ? "bg-[#E8651A]" : "bg-line-strong"}`} aria-label={hot ? "חם" : undefined} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-ink truncate">{leadName(l)}</span>
                          {hot && <Pill cls="bg-[#FFF1E6] text-[#B4500F]">חם</Pill>}
                          {!admin && (l.owner ? <Pill cls="bg-accent-soft text-accent">שלי</Pill> : <Pill cls="bg-ok-soft text-ok-text">פנוי לתפוס</Pill>)}
                          {l.lastTotal > 0 && <span className="text-[12px] text-body tabular-nums">הצעה {eur(l.lastTotal)}</span>}
                        </span>
                        {l.lastMessage && <span className="block text-[13px] text-body truncate mt-0.5">{l.lastMessage}</span>}
                      </span>
                      <span className="text-[12px] text-muted shrink-0">{ago(l.lastAt)}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <Deals deals={deals} />
      </div>

      {/* ── 4. all the leads, for a quiet day ── */}
      <Panel title="כל הלידים מכל הזמנים" action={<a href="/seller/chats?f=old" className="text-sm font-bold text-accent">לרשימה</a>}>
        {loading ? <p className="text-sm text-muted">…</p> : (
          <div className="flex flex-wrap gap-2">
            {([["open", "פתוחים"], ["old", "שקטים יותר משבוע"], ...(admin ? [] : [["free", "פנויים"], ["mine", "שלי"]])] as [Bucket, string][]).map(([b, label]) => (
              <a key={b} href={`/seller/chats?f=${b}`} className="h-10 px-3.5 rounded-xl border border-line-strong bg-white hover:bg-soft text-sm font-bold text-ink flex items-center gap-2">{label}<span className="text-muted tabular-nums">{count(b)}</span></a>
            ))}
          </div>
        )}
        <p className="text-[12px] text-muted mt-2">יום שקט? כאן אפשר לחזור ללידים ישנים ולנסות שוב.</p>
      </Panel>
    </div>
  );
}

const SITE_URL = "https://skisharebook.com";
const dealLink = (x: Deal, n: number) => `/search?${new URLSearchParams({ checkin: x.week, checkout: x.end, guests: String(n), ...(x.flight ? { flight: "1" } : {}) })}`;
/** the WhatsApp text a seller pastes to a customer */
const dealText = (x: Deal) => {
  const lines = x.groups.map(g => `${g.people} אנשים: מ-${eur(g.perPerson)} לאדם`);
  return `דיל חם לואל טורנס ⛷️\n${dm(x.week)}–${dm(x.end)} (שבת עד שבת)\n${x.flight ? `דירה + טיסה ישירה ל${x.flight.dest === "LYS" ? "ליון" : "ז׳נבה"} + סקי פס 6 ימים` : "דירה לשבוע + סקי פס 6 ימים"}\n${lines.join("\n")}\nלפרטים והזמנה: ${SITE_URL}${dealLink(x, x.groups[x.groups.length - 1]?.people ?? 4)}`;
};

/** the 3 cheapest weeks in the next ~6 weeks, ready to send */
function HotDeals({ deals }: { deals: Deal[] | null }) {
  const [until] = useState(() => new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10));
  const [copied, setCopied] = useState("");
  const pp = (x: Deal) => x.groups.find(g => g.people === 4)?.perPerson ?? x.groups[x.groups.length - 1]?.perPerson ?? 1e9;
  const hot = (deals ?? []).filter(x => x.week <= until).sort((a, b) => pp(a) - pp(b)).slice(0, 3);
  const copy = async (x: Deal) => {
    try { await navigator.clipboard.writeText(dealText(x)); setCopied(x.week); setTimeout(() => setCopied(""), 2500); } catch { setCopied(""); }
  };
  return (
    <Panel title="הדילים החמים השבוע" action={<span className="text-[12px] text-muted">הכי זול עכשיו</span>}>
      {deals === null ? <p className="text-sm text-muted">…</p> : hot.length === 0 ? <Empty>אין כרגע שבועות פנויים בשבועות הקרובים.</Empty> : (
        <ul className="space-y-2.5">
          {hot.map(x => {
            const g4 = x.groups.find(g => g.people === 4) ?? x.groups[x.groups.length - 1];
            return (
              <li key={x.week} className="rounded-xl border border-line p-3 flex gap-3">
                {x.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={x.image} alt="" loading="lazy" className="w-[72px] h-[72px] md:w-[84px] md:h-[84px] rounded-lg object-cover shrink-0 bg-soft" />
                )}
                <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-display font-extrabold text-ink">{dm(x.week)}–{dm(x.end)} <span className="text-[12px] font-bold text-muted">שבת עד שבת</span></div>
                    <div className="text-[13px] text-body mt-0.5">{x.flight ? "דירה, טיסה ישירה וסקי פס" : "דירה וסקי פס, בלי טיסה"} · {x.open} דירות פנויות</div>
                  </div>
                  <div className="text-left shrink-0">
                    <div className="font-display text-xl font-extrabold text-ink tabular-nums">מ־<bdi>{eur(g4.perPerson)}</bdi></div>
                    <div className="text-[11px] text-body">לאדם ל-{g4.people}{g4.estimate ? " · משוער" : ""}</div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                  <button type="button" onClick={() => copy(x)} className="h-9 px-3 rounded-lg bg-ok text-white text-[13px] font-bold">{copied === x.week ? "הועתק, להדביק בוואטסאפ" : "שלח ללקוח"}</button>
                  {x.groups.map(g => <a key={g.people} href={dealLink(x, g.people)} target="_blank" rel="noreferrer" className="h-9 px-2.5 rounded-lg border border-line-strong text-[12px] font-bold text-ink flex items-center hover:bg-soft">{g.people}: {eur(g.perPerson)}</a>)}
                </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[12px] text-muted mt-2.5">המחיר לאדם כולל דירה, טיסה ישירה וסקי פס 6 ימים, בלי הסעה וציוד. ״שלח ללקוח״ מעתיק הודעה מוכנה עם המחירים והקישור. המחיר יכול להשתנות.</p>
    </Panel>
  );
}

function GoalStrip({ month, goal, paid, share, loaded }: { month: string; goal: Goal | null; paid: number; share: number; loaded: boolean }) {
  if (!loaded || !goal || (!goal.orders && !goal.share)) return null;
  const pct = (v: number, m: number) => `${Math.max(3, Math.min(100, Math.round((v / m) * 100)))}%`;
  return (
    <section className="rounded-2xl bg-white border border-line px-4 md:px-5 py-3.5 mb-4 md:mb-5 grid md:grid-cols-2 gap-3 md:gap-8 items-center">
      {goal.orders ? (
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-1.5">
            <span className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-ok-soft text-ok flex items-center justify-center shrink-0"><IconGift size={20} /></span>
              <span className="font-display font-extrabold text-ink text-[15px] md:text-[17px]">{paid >= goal.orders ? <span className="text-ok">הגעת ליעד של {month}!{goal.bonus ? ` ${eur(goal.bonus)} מתנה` : ""}</span> : <><span dir="ltr" className="tabular-nums">{paid}</span> מתוך <span className="tabular-nums">{goal.orders}</span> עסקאות · <span className="text-ok">עוד {goal.orders - paid}{goal.bonus ? ` ל-${eur(goal.bonus)} מתנה` : " ליעד"}</span></>}</span>
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-soft-2 overflow-hidden"><div className={`h-full rounded-full ${paid >= goal.orders ? "bg-ok" : "bg-accent"}`} style={{ width: pct(paid, goal.orders) }} /></div>
        </div>
      ) : <div />}
      {goal.share ? (
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-1.5">
            <span className="font-bold text-ink">הכסף שלך: <span dir="ltr" className="tabular-nums">{eur(share)} / {eur(goal.share)}</span></span>
            <span className="text-[13px] font-bold">{share >= goal.share ? <span className="text-ok">הגעת ליעד!</span> : <span className="text-body">עוד {eur(goal.share - share)}</span>}</span>
          </div>
          <div className="h-2.5 rounded-full bg-soft-2 overflow-hidden"><div className={`h-full rounded-full ${share >= goal.share ? "bg-ok" : "bg-ok/70"}`} style={{ width: pct(share, goal.share) }} /></div>
        </div>
      ) : null}
    </section>
  );
}

/** every week by month, for a customer who asks for a specific month */
function Deals({ deals }: { deals: Deal[] | null }) {
  // "הכי קרוב" + each month that has weeks
  const months = useMemo(() => [...new Set((deals ?? []).map(x => x.week.slice(0, 7)))], [deals]);
  const [pick, setPick] = useState("soon");
  const [soonUntil] = useState(() => new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10));
  const shown = !deals ? [] : pick === "soon"
    ? [...deals].sort((a, b) => (a.groups[0]?.perPerson ?? 1e9) - (b.groups[0]?.perPerson ?? 1e9)).filter(x => x.week <= soonUntil).slice(0, 4)
    : deals.filter(x => x.week.startsWith(pick)).sort((a, b) => (a.groups[0]?.perPerson ?? 1e9) - (b.groups[0]?.perPerson ?? 1e9)).slice(0, 4);
  const link = (x: Deal, n: number) => `/search?${new URLSearchParams({ checkin: x.week, checkout: x.end, guests: String(n), ...(x.flight ? { flight: "1" } : {}) })}`;
  return (
    <Panel title="הדילים לפי חודש">
      {deals === null ? <p className="text-sm text-muted">…</p> : deals.length === 0 ? <Empty>אין כרגע שבועות פנויים בדירות הסוכנות.</Empty> : (
        <>
          <div className="-mx-1 mb-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="px-1 w-max"><Segmented value={pick} onChange={setPick} options={[["soon", "הכי קרוב"], ...months.map(m => [m, MONTHS[Number(m.slice(5, 7)) - 1]] as [string, string])]} /></div>
          </div>
          {shown.length === 0 ? <Empty>אין שבועות פנויים בתקופה הזו.</Empty> : (
            <ul className="space-y-3">
              {shown.map(x => (
                <li key={x.week} className="rounded-xl border border-line p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display font-extrabold text-ink">{dm(x.week)}–{dm(x.end)} <span className="text-[12px] font-bold text-muted">שבת עד שבת</span></span>
                    <span className="text-[12px] text-muted">{x.open} דירות פנויות</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-2">
                    {x.groups.map(g => (
                      <a key={g.people} href={link(x, g.people)} target="_blank" rel="noreferrer" title={`${g.name} · עד ${g.fits} · דירה ${eur(g.apartment)} לשבוע`}
                        className="rounded-lg bg-soft hover:bg-accent-soft px-2 py-2 text-center group">
                        <div className="text-[12px] font-bold text-muted">{g.people} אנשים</div>
                        <div className="font-display font-extrabold text-ink tabular-nums">{eur(g.perPerson)}</div>
                        <div className="text-[11px] text-body">לאדם{g.estimate ? " · משוער" : ""}</div>
                        <div className="text-[11px] font-bold text-accent mt-0.5 group-hover:underline">להצעה</div>
                      </a>
                    ))}
                  </div>
                  <div className="text-[12px] text-body mt-2">{x.flight ? `דירה + טיסה ישירה ל${x.flight.dest === "LYS" ? "ליון" : "ז׳נבה"} (${eur(x.flight.price)}, נבדק ${dm(x.flight.checkedAt)})` : "דירה וסקי פס. טיסה לאותו שבוע עוד לא נבדקה"} · כולל סקי פס 6 ימים</div>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[12px] text-muted mt-3">המחיר המלא לאדם: דירה, טיסה ישירה וסקי פס 6 ימים. בלי הסעה וציוד. ״להצעה״ פותח את החופשה באתר לאותו שבוע ומספר אנשים, ושם מכינים הצעה.</p>
        </>
      )}
    </Panel>
  );
}

function GoalsTable({ d, goals, reload }: { d: OrdersRes; goals: Record<string, Goal>; reload: () => void }) {
  const [err, setErr] = useState("");
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const save = async (email: string, g: Goal) => {
    setErr("");
    const r = await authFetch("/api/seller/goal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, ...g }) }).then(x => x.json()).catch(() => null);
    if (!r?.ok) setErr("היעד לא נשמר, נסו שוב."); else reload();
  };
  return (
    <Panel className="mb-4 md:mb-5" title="יעדים לאנשי המכירות" action={<span className="text-[12px] text-muted">לחודש הנוכחי</span>} pad={false}>
      {err && <p className="px-5 pb-2 text-sm font-bold text-danger">{err}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead><tr className="text-right text-[12px] text-muted border-y border-line bg-soft">
            <th className="px-4 py-2.5">איש מכירות</th><th className="px-3 py-2.5">שולמו החודש</th><th className="px-3 py-2.5">יעד עסקאות</th><th className="px-3 py-2.5">מתנה ביעד (€)</th><th className="px-3 py-2.5">יעד כסף (€)</th>
          </tr></thead>
          <tbody>{(d.sellers ?? []).map(s => {
            const m = d.orders.filter(o => o.owner === s.email && o.counts && new Date(o.createdAt) >= monthStart).length;
            const g = goals[s.email] ?? {};
            const field = (k: "orders" | "bonus" | "share") => (
              <input key={`${s.email}-${k}-${g[k] ?? ""}`} defaultValue={g[k] ?? ""} inputMode="numeric" placeholder="—" aria-label={`${k === "orders" ? "יעד עסקאות" : k === "bonus" ? "מתנה" : "יעד כסף"} ל${s.name}`}
                onBlur={e => { const v = Number(e.target.value.replace(/\D/g, "")) || undefined; if (v !== g[k]) save(s.email, { orders: g.orders, bonus: g.bonus, share: g.share, [k]: v }); }}
                className="w-24 h-9 rounded-lg border border-line-strong px-2 tabular-nums" />
            );
            return (
              <tr key={s.email} className="border-b border-line last:border-0">
                <td className="px-4 py-3"><div className="font-bold">{s.name}</div><div className="text-[12px] text-muted">{s.email}</div></td>
                <td className="px-3 py-3 tabular-nums font-bold">{m}</td>
                <td className="px-3 py-3">{field("orders")}</td>
                <td className="px-3 py-3">{field("bonus")}</td>
                <td className="px-3 py-3">{field("share")}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <p className="text-[12px] text-muted px-4 py-3 border-t border-line">איש המכירות רואה את היעדים שלו בעמוד הראשי. כשהוא מגיע ליעד הוא רואה זיקוקים. עסקה נספרת רק אחרי שהעברת אליו הזמנה ששולמה.</p>
    </Panel>
  );
}

/** a short firework burst + the news; quiet when the system asks for less motion */
function Fireworks({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 7000); return () => clearTimeout(t); }, [onDone]);
  const bursts = useMemo(() => [[22, 30, "#1652F0"], [74, 24, "#E8651A"], [50, 16, "#0F7A4F"], [34, 52, "#E8A317"], [66, 50, "#1652F0"]] as [number, number, string][], []);
  return (
    <div className="fixed inset-0 z-[70] pointer-events-none" aria-live="polite">
      <div className="absolute inset-0 motion-reduce:hidden">
        {bursts.map(([x, y, c], b) => (
          <div key={b} className="absolute" style={{ left: `${x}%`, top: `${y}%` }}>
            {Array.from({ length: 14 }, (_, i) => (
              <span key={i} className="absolute w-1.5 h-1.5 rounded-full" style={{ background: c, animation: `ss-fw 1.3s ${b * 0.28}s ease-out both`, ["--a" as string]: `${(i / 14) * 360}deg` }} />
            ))}
          </div>
        ))}
      </div>
      <div className="absolute inset-x-4 top-24 lg:top-10 mx-auto max-w-sm pointer-events-auto rounded-2xl bg-white border border-line shadow-xl p-5 text-center" role="status">
        <div className="font-display text-xl font-extrabold text-ink">{text}</div>
        <button onClick={onDone} className="mt-3 h-10 px-4 rounded-xl bg-soft text-sm font-bold">סגירה</button>
      </div>
      <style>{`@keyframes ss-fw { 0% { transform: rotate(var(--a)) translateX(0); opacity: 1 } 100% { transform: rotate(var(--a)) translateX(90px); opacity: 0 } }`}</style>
    </div>
  );
}
