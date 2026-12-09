import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { morningConfigured } from "@/lib/morning";
import { invoiceRow, type PayRow } from "@/lib/trip-invoice";

/*
 * Daily (Vercel cron): once a vacation has started (checkin <= today, IL time,
 * up to 30 days back so a missed day is caught up), issue a חשבונית מס (פטור
 * ממע"מ) in morning for every payer that has a receipt and no invoice yet,
 * LINKED to that receipt so morning closes it ("הפקת מסמך מתוך מסמך").
 * Each row once. A failure is saved on the row (tripErr) and shows in the admin
 * next to the manual "🧾 חשבונית מתוך קבלה" button. morning never emails the customer.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!morningConfigured()) return NextResponse.json({ ok: false, error: "morning not configured" });

  const db = createServerClient();
  const il = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const today = il(new Date());
  const from = il(new Date(Date.now() - 30 * 86400_000));
  const { data, error } = await db.from("orders").select("*").eq("status", "approved").lte("checkin", today).gte("checkin", from);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  let issued = 0; const failures: string[] = [];
  for (const o of data ?? []) {
    const ops = (o.ops as Record<string, unknown>) || {};
    const rows: PayRow[] = Array.isArray(ops.x_payments) ? [...(ops.x_payments as PayRow[])] : [];
    let changed = false;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r.receipt || r.tripDoc || !(Number(r.amount) > 0)) continue;
      try {
        rows[i] = await invoiceRow(o, r, { auto: true });
        issued++;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "failed";
        rows[i] = { ...r, tripErr: msg };
        failures.push(`${o.code}/${r.name}: ${msg}`);
        console.error("trip-invoices", o.code, msg);
      }
      changed = true;
    }
    if (changed) await db.from("orders").update({ ops: { ...ops, x_payments: rows } }).eq("id", o.id);
  }
  return NextResponse.json({ ok: true, today, orders: (data ?? []).length, issued, failures });
}
