"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { eur, dm, Panel, Pill, PageHead, Empty, Segmented } from "@/components/seller-ui";
import { inBucket, leadAt, RECENT_DAYS, type Bucket } from "@/lib/lead-buckets";
import { IconArrow, IconFlag } from "@/components/seller/icons";

/*
 * The seller's home, in Idan's order (2.12.2026):
 *   1. the hot leads of the last days (free ones first, ready to take) and his goals
 *      (Idan sets: deals this month + the € bonus at the goal, and his share in €;
 *      fireworks once when he reaches one)
 *   2. today's plan (only the last 5 days) next to the cheapest weeks to offer, with
 *      the price per person for 2, 3 and 4 people and a link to price the full package
 *   3. lower down, all the leads of all time, for a quiet day
 * Idan also gets every seller's goals to set.
 */
type Order = { code: string; phone?: string; total: number; status: string; createdAt: string; share: number | null; counts: boolean; owner?: string | null };
type Seller = { email: string; name: string; share: number };
type OrdersRes = { ok: boolean; admin: boolean; seller?: Seller; sellers?: Seller[]; orders: Order[] };
type Lead = { lead: string; name: string; phone: string; channel: string; firstAt: string; lastAt: string; lastMessage: string; status: string; live: boolean; lastIdanAt: string; quotes: number; lastTotal: number; order: unknown; owner?: string | null };
type Goal = { orders?: number; share?: number; bonus?: number };
type Group = { people: number; apartment: number; name: string; fits: number; perPerson: number; withFlight: boolean; estimate: boolean };
type Deal = { week: string; end: string; open: number; groups: Group[]; flight: { price: number; dest: string; airline: string; checkedAt: string } | null };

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

  const load = useCallback(async () => {
    const get = (u: string) => authFetch(u).then(r => r.json()).catch(() => null);
    const [a, c, g, x] = await Promise.all([get("/api/seller/orders"), get("/api/seller/chats"), get("/api/seller/goal"), get("/api/seller/deals")]);
    if (a?.ok) setD(a); else setErr("לא הצלחתי לטעון את הנתונים. נסו לרענן.");
    setLeads(c?.ok ? c.chats : []);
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
  const list = (b: Bucket, n = 3) => L.filter(l => inBucket(l, b)).sort(byHeat).slice(0, n);
  const loading = leads === null;

  return (
    <div className="p-4 md:p-8 max-w-6xl" dir="rtl">
      {party && <Fireworks text={party} onDone={() => setParty("")} />}
      <PageHead title={`${hello()}${d?.seller ? `, ${d.seller.name}` : ""}`}
        sub={now.toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem", weekday: "long", day: "numeric", month: "long" })}>
        <a href="/seller/chats" className="h-11 px-4 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-bold flex items-center gap-2">לכל הלידים <IconArrow size={17} /></a>
      </PageHead>
      {err && <p className="mb-3 text-sm font-bold text-danger">{err}</p>}

      {/* ── 1. hot leads of the last days + goals ── */}
      <div className={`grid gap-4 md:gap-5 mb-4 md:mb-5 ${admin ? "" : "lg:grid-cols-[1.35fr_1fr]"}`}>
        <Panel title={`לידים חמים מ-${RECENT_DAYS} הימים האחרונים`}
          action={!loading && <span className="text-[13px] text-muted">{count("hot")} חמים · {fresh.length} פתוחים</span>} pad={false}>
          {loading ? <p className="px-5 pb-5 text-sm text-muted">…</p> : top.length === 0 ? (
            <div className="px-4 md:px-5 pb-5"><Empty>אין לידים חדשים בימים האחרונים. אפשר לעבור על הלידים הישנים למטה, או להציע את הדילים הזולים.</Empty></div>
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
          {fresh.length > top.length && <a href="/seller/chats" className="block px-4 md:px-5 py-3 border-t border-line text-sm font-bold text-accent">עוד {fresh.length - top.length} מהימים האחרונים</a>}
        </Panel>

        {!admin && <GoalBox month={MONTHS[now.getMonth()]} goal={goal} paid={paidMonth.length} share={monthShare} loaded={!!d} />}
      </div>

      {admin && d && <GoalsTable d={d} goals={goals} reload={load} />}

      {/* ── 2. today's plan + cheapest weeks ── */}
      <div className="grid lg:grid-cols-[1fr_1.15fr] gap-4 md:gap-5 mb-4 md:mb-5">
        <Panel title="הלו״ז להיום">
          {loading ? <p className="text-sm text-muted">…</p> : (
            <div className="space-y-4">
              {([
                ["needs", "מחכים שתענו", "הבוט העביר לאדם, בימים האחרונים"],
                ["new", "נכנסו היום", "לידים חדשים מהיום"],
                ["followup", "לחזור אליהם", "קיבלו הצעה לפני כמה ימים ועוד לא הזמינו"],
              ] as [Bucket, string, string][]).map(([b, title, hint]) => {
                const n = count(b), items = list(b);
                return (
                  <div key={b}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2"><span className="font-bold text-ink">{title}</span><span className={`min-w-6 h-6 px-1.5 rounded-full text-[12px] font-extrabold flex items-center justify-center ${n ? (b === "needs" ? "bg-danger text-white" : "bg-ink text-white") : "bg-soft text-muted"}`}>{n}</span></div>
                      {n > 3 && <a href={`/seller/chats?f=${b}`} className="text-[13px] font-bold text-accent">לכולם</a>}
                    </div>
                    <div className="text-[12px] text-muted mb-1.5">{hint}</div>
                    {items.length > 0 && (
                      <ul className="rounded-xl border border-line divide-y divide-line">
                        {items.map(l => (
                          <li key={l.lead}>
                            <a href={`/seller/chats?lead=${encodeURIComponent(l.lead)}`} className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-soft">
                              <span className="min-w-0">
                                <span className="font-bold text-[14px] text-ink truncate block">{leadName(l)}</span>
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
        <Deals deals={deals} />
      </div>

      {/* ── 3. all the leads, for a quiet day ── */}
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
    <Panel title="הדילים הכי זולים">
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
                  <div className="text-[12px] text-body mt-2">{x.flight ? `דירה + טיסה ישירה ל${x.flight.dest === "LYS" ? "ליון" : "ז׳נבה"} (${eur(x.flight.price)}, נבדק ${dm(x.flight.checkedAt)})` : "דירה בלבד. טיסה לאותו שבוע עוד לא נבדקה"}</div>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[12px] text-muted mt-3">בלי סקי פס, הסעה וציוד. ״להצעה״ פותח את החופשה המלאה באתר לאותו שבוע ומספר אנשים, ושם מכינים הצעה.</p>
        </>
      )}
    </Panel>
  );
}

function GoalBox({ month, goal, paid, share, loaded }: { month: string; goal: Goal | null; paid: number; share: number; loaded: boolean }) {
  const bar = (v: number, max: number) => (
    <div className="h-3 rounded-full bg-soft-2 overflow-hidden" role="progressbar" aria-valuenow={v} aria-valuemax={max}><div className={`h-full rounded-full transition-all ${v >= max ? "bg-ok" : "bg-accent"}`} style={{ width: `${Math.max(3, Math.min(100, Math.round((v / max) * 100)))}%` }} /></div>
  );
  return (
    <Panel title={<span className="flex items-center gap-2"><IconFlag size={18} className="text-accent" />היעדים של {month}</span>}>
      {!loaded ? <p className="text-sm text-muted">…</p> : !goal ? (
        <Empty>עדן עוד לא הציב יעדים לחודש הזה.</Empty>
      ) : (
        <div className="space-y-5">
          {goal.orders ? (
            <div>
              <div className="flex items-baseline justify-between mb-1.5"><span className="font-bold text-ink">עסקאות שנסגרו</span><span className="font-display text-xl font-extrabold tabular-nums" dir="ltr">{paid} / {goal.orders}</span></div>
              {bar(paid, goal.orders)}
              <div className="text-[13px] mt-1.5">{paid >= goal.orders
                ? <b className="text-ok">הגעת ליעד!{goal.bonus ? ` מגיעה לך מתנה של ${eur(goal.bonus)}` : ""}</b>
                : <span className="text-body">עוד {goal.orders - paid} {goal.orders - paid === 1 ? "עסקה" : "עסקאות"}{goal.bonus ? <> ומקבלים <b className="text-ok">{eur(goal.bonus)} מתנה</b></> : " ליעד"}</span>}</div>
            </div>
          ) : null}
          {goal.share ? (
            <div>
              <div className="flex items-baseline justify-between mb-1.5"><span className="font-bold text-ink">הכסף שלך החודש</span><span className="font-display text-xl font-extrabold tabular-nums" dir="ltr">{eur(share)} / {eur(goal.share)}</span></div>
              {bar(share, goal.share)}
              <div className="text-[13px] text-body mt-1.5">{share >= goal.share ? <b className="text-ok">הגעת ליעד!</b> : `עוד ${eur(goal.share - share)} ליעד`}</div>
            </div>
          ) : null}
          <p className="text-[12px] text-muted">נספרות רק עסקאות ששולמו ועדן העביר אליך.</p>
        </div>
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
