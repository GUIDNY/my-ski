import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Card on a transfer request (Idan 15.12.2026). The transfers page sends the customer to PayPlus,
 * which only HOLDS the amount (J5, charge_method 2; more_info_1 = "t:<transfer id>"). The PayPlus
 * callback marks the transfer "held". The admin charges it when the ride is booked: with Winteride
 * from the approve button, or by hand with another supplier (Cool Runnings and the like).
 * pay_status: null (no card) · held · charged · failed (a charge PayPlus refused)
 */

type Row = { id: string; total_price: number | null; customer_name: string; customer_email: string | null; customer_phone: string | null; direction: string; airport: string | null; outbound_date: string | null; return_date: string | null };

/** A PayPlus link that holds the transfer's price, through the site's terms page. Null when it fails. */
export async function transferHoldLink(origin: string, t: Row): Promise<string | null> {
  const amount = Number(t.total_price);
  if (!(amount > 0)) return null;
  const when = [t.outbound_date, t.return_date].filter(Boolean).join(" / ");
  const description = `הסעה ${t.airport ?? ""} ↔ ואל טורנס${when ? ` (${when})` : ""}`.replace(/\s+/g, " ").trim();
  try {
    const r = await fetch(`${origin}/api/payplus/create-link`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        amount, hold: true, landing: true, ref: `t:${t.id}`, description,
        name: t.customer_name || undefined, email: t.customer_email || undefined, phone: t.customer_phone || undefined,
      }),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok && typeof j.url === "string" ? j.url : null;
  } catch {
    return null;
  }
}

/** The PayPlus callback for "t:<id>": the card is held. Idempotent. */
export async function markTransferHeld(db: SupabaseClient, id: string, tx: { uid: string; amount: number; currency: string; card: string }) {
  if (!/^[0-9a-f-]{36}$/.test(id) || !tx.uid) return false;
  const { data } = await db.from("transfers")
    .update({ pay_tx_uid: tx.uid, pay_status: "held", pay_amount: tx.amount || null, pay_currency: tx.currency || null, pay_card: tx.card || null })
    .eq("id", id).is("pay_tx_uid", null).select("id").maybeSingle();
  return !!data;
}

/** Charges the held card of a transfer (the full held amount). Never throws. */
export async function chargeTransfer(db: SupabaseClient, id: string): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const { data: t } = await db.from("transfers").select("id,pay_tx_uid,pay_status").eq("id", id).maybeSingle();
  if (!t?.pay_tx_uid || t.pay_status === "charged") return { ok: true, skipped: true };
  // only one charge: held/failed -> charging first, so two clicks can't charge twice
  const { data: claimed } = await db.from("transfers").update({ pay_status: "charging" })
    .eq("id", id).in("pay_status", ["held", "failed"]).select("id").maybeSingle();
  if (!claimed) return { ok: false, error: "החיוב כבר בתהליך" };
  const BASE = process.env.PAYPLUS_BASE_URL || "https://restapi.payplus.co.il";
  let msg = "PayPlus לא אישרה את החיוב";
  try {
    const { allKeys } = await import("@/lib/payplus-keys");
    for (const k of allKeys()) {
      const res = await fetch(`${BASE}/api/v1.0/Transactions/ChargeByTransactionUID`, {
        method: "POST", signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json", "api-key": k.apiKey, "secret-key": k.secret },
        body: JSON.stringify({ transaction_uid: t.pay_tx_uid }),
      });
      const j = await res.json().catch(() => null);
      if (j?.results?.status === "success") {
        await db.from("transfers").update({ pay_status: "charged", paid_at: new Date().toISOString() }).eq("id", id);
        return { ok: true };
      }
      if (j?.results?.message) msg = String(j.results.message);
    }
  } catch (e) {
    // unclear: PayPlus may have charged. Keep "charging" so nobody charges again before checking.
    return { ok: false, error: `לא ברור אם חויב (${e instanceof Error ? e.message : "שגיאה"}). לבדוק ב-PayPlus לפני ניסיון נוסף` };
  }
  await db.from("transfers").update({ pay_status: "failed" }).eq("id", id);
  return { ok: false, error: msg };
}
