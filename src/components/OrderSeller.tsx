"use client";
import { useEffect, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";

/*
 * Admin orders: which seller a paid order belongs to (his share counts only then).
 * Idan picks it here; it's saved like in /seller/orders (seller_config orders[code].seller).
 * One request for the whole page: the first picker loads every order's owner and the sellers.
 */
type Info = { sellers: { email: string; name: string }[]; byCode: Record<string, { owner: string | null; suggested: string | null; share: number | null }> };
let shared: Promise<Info | null> | null = null;
const load = () => shared ??= authFetch("/api/seller/orders").then(r => r.json()).then(j => j?.ok && j.admin ? {
  sellers: j.sellers ?? [],
  byCode: Object.fromEntries((j.orders ?? []).map((o: { code: string; owner: string | null; ownerBy: string | null; suggested: string | null; share: number | null }) => [o.code, { owner: o.ownerBy === "manual" ? o.owner : null, suggested: o.suggested, share: o.share }])),
} : null).catch(() => null);

export default function OrderSeller({ code, paid }: { code: string; paid: boolean }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { let on = true; load().then(i => { if (on) setInfo(i); }); return () => { on = false; }; }, []);
  if (!info || !info.sellers.length) return null;
  const cur = info.byCode[code];
  const owner = cur?.owner ?? "";
  const nameOf = (e: string | null) => info.sellers.find(s => s.email === e)?.name ?? "";
  const set = async (seller: string) => {
    setBusy(true); setMsg("");
    const r = await authFetch("/api/seller/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, seller }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) { setMsg("לא נשמר"); return; }
    shared = null; setInfo(await load()); setMsg(seller ? "נשמר" : "הוסר");
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
      <span className="font-bold text-gray-700">איש מכירות:</span>
      <select value={owner} disabled={busy} onChange={e => set(e.target.value)} aria-label={`איש המכירות של הזמנה ${code}`}
        className="h-9 rounded-lg border border-gray-300 bg-white px-2 font-bold disabled:opacity-50">
        <option value="">אף אחד</option>
        {info.sellers.map(s => <option key={s.email} value={s.email}>{s.name}</option>)}
      </select>
      {!owner && cur?.suggested && <button type="button" onClick={() => set(cur.suggested!)} className="text-xs font-bold text-blue-600 hover:underline">הליד שלו: {nameOf(cur.suggested)}?</button>}
      {owner && !paid && <span className="text-xs text-amber-700">החלק שלו ייספר אחרי התשלום</span>}
      {msg && <span className="text-xs text-gray-500">{msg}</span>}
    </div>
  );
}
