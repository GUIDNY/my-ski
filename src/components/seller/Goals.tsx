"use client";
import { useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { eur, Panel } from "@/components/seller-ui";
import { IconGift } from "@/components/seller/icons";

/*
 * The monthly goal pieces: the one-line bar a seller sees on his home, and Idan's table
 * to set every seller's goal (deals + € gift, and € share). Used by /seller (the bar)
 * and /admin/sellers (the table and a preview of each seller's bar).
 */
export type Goal = { orders?: number; share?: number; bonus?: number };
type Order = { code?: string; group?: string | null; owner?: string | null; counts: boolean; createdAt: string; share: number | null };
type GoalsData = { sellers?: { email: string; name: string }[]; orders: Order[] };

export function GoalStrip({ month, goal, paid, share, loaded }: { month: string; goal: Goal | null; paid: number; share: number; loaded: boolean }) {
  if (!loaded) return null;
  // no goal set yet: still show the month's progress, so the bar is always there
  if (!goal || (!goal.orders && !goal.share)) return (
    <section className="rounded-2xl bg-white border border-line px-4 md:px-5 py-3.5 mb-4 md:mb-5 flex flex-wrap items-center justify-between gap-3">
      <span className="flex items-center gap-2.5">
        <span className="w-10 h-10 rounded-xl bg-ok-soft text-ok flex items-center justify-center shrink-0"><IconGift size={20} /></span>
        <span className="font-display font-extrabold text-ink text-[15px] md:text-[17px]">{month}: <span className="tabular-nums">{paid}</span> עסקאות · <span className="text-ok tabular-nums">{eur(share)}</span> בשבילך</span>
      </span>
      <span className="text-[13px] text-muted">עוד אין יעד לחודש הזה</span>
    </section>
  );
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

export function GoalsTable({ d, goals, reload }: { d: GoalsData; goals: Record<string, Goal>; reload: () => void }) {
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
            const m = new Set(d.orders.filter(o => o.owner === s.email && o.counts && new Date(o.createdAt) >= monthStart).map((o, i) => o.group || o.code || String(i))).size;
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
