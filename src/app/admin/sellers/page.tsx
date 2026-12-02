"use client";
import { useCallback, useEffect, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { GoalStrip, GoalsTable, type Goal } from "@/components/seller/Goals";
import SellerOrders from "@/app/seller/orders/page";

/*
 * Admin: the sellers (Idan, 2.12.2026: everything admin lives here; in /seller he is a
 * seller like the others). Each seller's monthly goal and gift, a preview of the bar he
 * sees, and the orders: whose each one is and its profit.
 */
type Res = { ok: boolean; admin: boolean; sellers?: { email: string; name: string; share: number }[]; orders: { owner?: string | null; counts: boolean; createdAt: string; share: number | null }[] };
const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];

export default function AdminSellers() {
  const [d, setD] = useState<Res | null>(null);
  const [goals, setGoals] = useState<Record<string, Goal>>({});
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const [a, g] = await Promise.all([
      authFetch("/api/seller/orders").then(r => r.json()).catch(() => null),
      authFetch("/api/seller/goal").then(r => r.json()).catch(() => null),
    ]);
    if (a?.ok && a.admin) setD(a); else setErr("לא הצלחתי לטעון את אנשי המכירות");
    if (g?.ok) setGoals(g.goals ?? {});
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);
  const [now] = useState(() => new Date());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const withGoal = (d?.sellers ?? []).filter(s => goals[s.email]?.orders || goals[s.email]?.share);

  return (
    <div className="p-4 md:p-8 max-w-6xl" dir="rtl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">אנשי מכירות</h1>
      <p className="text-sm text-gray-500 mb-5">יעדים ומתנות לכל איש מכירות, וההזמנות של כל אחד. אנשי המכירות רואים רק את שלהם, באזור המכירות.</p>
      {err && <p className="mb-3 text-sm font-bold text-red-600">{err}</p>}
      {d && <GoalsTable d={d} goals={goals} reload={load} />}
      {d && withGoal.length > 0 && (
        <section className="mb-6">
          <h2 className="font-bold text-gray-900 mb-2">כך היעדים נראים אצלם</h2>
          {withGoal.map(s => {
            const mine = d.orders.filter(o => o.owner === s.email && o.counts && new Date(o.createdAt) >= monthStart);
            return (
              <div key={s.email}>
                <div className="text-[13px] font-bold text-gray-500 mb-1 px-1">{s.name}</div>
                <GoalStrip month={MONTHS[now.getMonth()]} goal={goals[s.email]} paid={mine.length} share={mine.reduce((t, o) => t + (o.share ?? 0), 0)} loaded />
              </div>
            );
          })}
        </section>
      )}
      <div className="-mx-4 md:-mx-8"><SellerOrders /></div>
    </div>
  );
}
