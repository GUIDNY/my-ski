"use client";
import { useCallback, useEffect, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { eur, dmy, dm, showPhone, ORDER_STATUS, Panel, Pill, StatRow, PageHead, SearchBox, Empty } from "@/components/seller-ui";

/*
 * Orders and profit. A seller sees his orders (automatic: a customer he wrote to
 * ordered after it; or set by Idan) and his share of each. Idan sees every recent
 * order and decides: whose it is (automatic / a seller / nobody) and its profit.
 */
type Order = {
  code: string; customer: string; phone: string; apartment: string; checkin: string | null; checkout: string | null; guests: number;
  total: number; status: string; createdAt: string; owner: string | null; ownerBy: "auto" | "manual" | null;
  profit: number | null; profitBy: "manual" | "proposal" | "quote" | null; share: number | null; counts: boolean; proposalId: string | null; suggested?: string | null;
};
type Seller = { email: string; name: string; share: number };
type Res = { ok: boolean; admin: boolean; seller?: Seller; sellers?: Seller[]; orders: Order[]; totals?: { orders: number; sales: number; profit: number; share: number; waitingProfit: number } };

export default function SellerOrders() {
  const [d, setD] = useState<Res | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const j = await authFetch("/api/seller/orders").then(r => r.json()).catch(() => null);
    if (j?.ok) { setD(j); setErr(""); } else setErr("לא הצלחתי לטעון את ההזמנות. נסו לרענן.");
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const save = async (code: string, body: Record<string, unknown>) => {
    setBusy(code);
    const r = await authFetch("/api/seller/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, ...body }) }).catch(() => null);
    if (!r?.ok) setErr("השינוי לא נשמר, נסו שוב.");
    await load();
    setBusy("");
  };

  const shown = (d?.orders ?? []).filter(o => !q || [o.code, o.customer, o.phone, o.apartment].some(v => v.toLowerCase().includes(q.toLowerCase())));
  const nameOf = (email: string | null) => d?.sellers?.find(s => s.email === email)?.name ?? email ?? "";
  const t = d?.totals;

  return (
    <div className="p-4 md:p-8 max-w-6xl" dir="rtl">
      <PageHead title={d?.admin ? "הזמנות ושיוך לאנשי מכירות" : "ההזמנות שלי"}
        sub={d?.admin ? "כל הזמנה ששולמה מעבירים לאיש המכירות שלה (גם ממסך ההזמנות בניהול). הרווח: מההצעה, או מה שתכתוב." : "כל עסקה ששילמה ועדן העביר אליך, עם הרווח והחלק שלך."}>
        <SearchBox value={q} onChange={setQ} placeholder="חיפוש קוד, שם, טלפון…" />
      </PageHead>
      {err && <p className="mb-3 text-sm font-bold text-danger">{err}</p>}

      {d && !d.admin && t && (
        <div className="mb-4 md:mb-5">
          <StatRow items={[
            { k: "החלק שלך", v: eur(t.share), tone: "good" },
            { k: "רווח מההזמנות שלך", v: eur(t.profit) },
            { k: "הזמנות ששולמו", v: String(t.orders), s: eur(t.sales) },
            { k: "מחכות לעדכון רווח", v: String(t.waitingProfit), tone: t.waitingProfit ? "warn" : "muted" },
          ]} />
        </div>
      )}

      {d && !d.admin ? (
        shown.length === 0 ? (
          <Panel>
            <div className="py-8 text-center">
              <div className="font-display text-xl font-extrabold text-ink">{q ? "לא נמצאו עסקאות בחיפוש הזה" : "בקרוב תיכנס כאן העסקה הראשונה שלך"}</div>
              {!q && <p className="text-sm text-body mt-2 max-w-md mx-auto">כשלקוח שלך משלם, עדן מעביר אליך את ההזמנה. היא תופיע כאן עם הרווח והחלק שלך, ותיספר ליעד של החודש.</p>}
            </div>
          </Panel>
        ) : (
          <div className="space-y-3">
            {shown.map(o => (
              <div key={o.code} className="rounded-2xl bg-white border border-line p-4 md:p-5 grid md:grid-cols-[1fr_auto] gap-3 md:gap-6 items-center">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap"><span className="font-display font-extrabold text-lg text-ink">{o.customer || "לקוח"}</span><Pill cls={ORDER_STATUS[o.status]?.cls ?? "bg-soft"}>{ORDER_STATUS[o.status]?.label ?? o.status}</Pill><span className="text-[12px] text-muted">{o.code}</span></div>
                  <div className="text-sm text-body mt-1 truncate">{o.apartment}{o.checkin ? <> · <span dir="ltr">{dm(o.checkin)}–{dm(o.checkout)}</span></> : null}{o.guests ? ` · ${o.guests} אנשים` : ""}</div>
                  <div className="text-[12px] text-muted mt-0.5">שולם · {dmy(o.createdAt)}{o.proposalId && <> · <a href={`/p/${o.proposalId}`} target="_blank" rel="noreferrer" className="text-accent hover:underline">ההצעה</a></>}</div>
                </div>
                <div className="grid grid-cols-3 gap-4 md:gap-6 text-center md:text-left">
                  <div><div className="text-[12px] font-bold text-muted">סכום העסקה</div><div className="font-display font-extrabold tabular-nums">{eur(o.total)}</div></div>
                  <div><div className="text-[12px] font-bold text-muted">רווח</div><div className="font-display font-extrabold tabular-nums">{o.profit == null ? <span className="text-[13px] text-warn">בעדכון</span> : eur(o.profit)}</div></div>
                  <div><div className="text-[12px] font-bold text-muted">החלק שלך</div><div className="font-display text-xl font-extrabold text-ok tabular-nums">{o.share == null ? <span className="text-[13px] text-warn">בעדכון</span> : eur(o.share)}</div></div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
      <Panel pad={false}>
        {!d ? <p className="p-5 text-sm text-muted">…</p> : shown.length === 0 ? <div className="p-4"><Empty>{q ? "לא נמצאו הזמנות בחיפוש הזה." : "עוד אין הזמנות."}</Empty></div> : (
          <>
            <div className="hidden md:grid grid-cols-[1.1fr_1.3fr_1.5fr_.8fr_1fr_1.1fr] gap-3 px-5 py-2.5 text-[12px] font-bold text-muted border-b border-line bg-soft rounded-t-2xl">
              <span>הזמנה</span><span>לקוח</span><span>חופשה</span><span>סכום</span><span>רווח</span><span>{d.admin ? "של מי" : "החלק שלך"}</span>
            </div>
            {shown.map(o => (
              <div key={o.code} className={`grid grid-cols-2 md:grid-cols-[1.1fr_1.3fr_1.5fr_.8fr_1fr_1.1fr] gap-x-3 gap-y-2 px-4 md:px-5 py-3.5 border-b border-line last:border-0 text-sm ${busy === o.code ? "opacity-50" : ""}`}>
                <div className="col-span-2 md:col-span-1 flex md:block items-center justify-between gap-2">
                  <div className="flex items-center gap-2 md:block"><span className="font-bold text-ink">{o.code}</span> <span className="md:block md:mt-1"><Pill cls={ORDER_STATUS[o.status]?.cls ?? "bg-soft"}>{ORDER_STATUS[o.status]?.label ?? o.status}</Pill></span></div>
                  <div className="text-[12px] text-muted md:mt-1">{dmy(o.createdAt)}</div>
                </div>
                <div className="min-w-0"><div className="font-bold truncate">{o.customer || "—"}</div><div className="text-[12px] text-muted" dir="ltr">{showPhone(o.phone)}</div></div>
                <div className="min-w-0"><div className="truncate">{o.apartment}</div><div className="text-[12px] text-muted">{o.checkin ? <span dir="ltr">{dm(o.checkin)}–{dm(o.checkout)}</span> : null}{o.guests ? ` · ${o.guests} אנשים` : ""}</div></div>
                <div><span className="md:hidden text-[12px] text-muted block">סכום</span><span className="font-bold tabular-nums">{eur(o.total)}</span></div>
                <div>
                  <span className="md:hidden text-[12px] text-muted block">רווח</span>
                  {d.admin ? (
                    <div className="flex items-center gap-1">
                      <span className="text-muted">€</span>
                      <input key={`${o.code}-${o.profit}`} type="number" inputMode="numeric" defaultValue={o.profit ?? ""} placeholder="?" aria-label={`רווח ${o.code}`}
                        onBlur={e => { const v = e.target.value.trim(); const n = v === "" ? null : Number(v); if (n !== o.profit) save(o.code, { profit: n }); }}
                        className="w-24 h-9 rounded-lg border border-line-strong px-2 tabular-nums focus:outline-none focus:border-accent" />
                    </div>
                  ) : <span className="font-bold tabular-nums">{o.profit == null ? <span className="text-warn text-[12px] font-bold">מחכה לעדכון</span> : eur(o.profit)}</span>}
                  <div className="text-[11px] text-muted mt-0.5">{o.profitBy === "manual" ? "עודכן ידנית" : o.profitBy === "proposal" || o.profitBy === "quote" ? "לפי ההצעה" : d.admin ? "אין הצעה, צריך לכתוב" : "עדן יעדכן"}{o.proposalId && <> · <a href={`/p/${o.proposalId}`} target="_blank" rel="noreferrer" className="text-accent hover:underline">ההצעה</a></>}</div>
                </div>
                {d.admin ? (
                  <div>
                    <span className="md:hidden text-[12px] text-muted block">של מי</span>
                    <select value={o.ownerBy === "manual" ? (o.owner ?? "") : ""} onChange={e => save(o.code, { seller: e.target.value })} aria-label={`של מי ההזמנה ${o.code}`}
                      className="w-full max-w-[180px] h-9 rounded-lg border border-line-strong px-2 text-sm bg-white">
                      <option value="">אף אחד</option>
                      {d.sellers?.map(s => <option key={s.email} value={s.email}>{s.name}</option>)}
                    </select>
                    {!o.owner && o.suggested && <button type="button" onClick={() => save(o.code, { seller: o.suggested })} className="block text-[11px] font-bold text-accent hover:underline mt-1">הליד של {nameOf(o.suggested)}?</button>}
                    {o.owner && o.counts && o.profit != null && <div className="text-[11px] text-ok font-bold mt-1">לו: {eur(Math.round(o.profit * (d.sellers?.find(s => s.email === o.owner)?.share ?? 0)))}</div>}
                  </div>
                ) : (
                  <div>
                    <span className="md:hidden text-[12px] text-muted block">החלק שלך</span>
                    <div className="font-extrabold text-ok tabular-nums">{o.share != null ? eur(o.share) : o.counts ? "—" : <span className="text-[12px] text-muted font-bold">רק אחרי תשלום</span>}</div>
                    <div className="text-[11px] text-muted mt-0.5">{o.ownerBy === "manual" ? "שויך על ידי עדן" : "אוטומטי"}</div>
                  </div>
                )}
              </div>
            ))}
          </>
        )}
      </Panel>
      )}
    </div>
  );
}
