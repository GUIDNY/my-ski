import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { createServerClient } from "@/lib/supabase-server";
import { morningConfigured } from "@/lib/morning";
import { invoiceRow, type PayRow } from "@/lib/trip-invoice";

/*
 * ISSUE a real חשבונית מס (פטור ממע"מ) from one payer's receipt — the admin's
 * "🧾 חשבונית מתוך קבלה" button (after an explicit confirm). Linked to the
 * receipt so morning closes it. No email is ever sent by morning.
 */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  if (!morningConfigured()) return NextResponse.json({ error: "morning לא מחובר" }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const db = createServerClient();
  const { data: o } = await db.from("orders").select("*").eq("id", String(b.order_id || "")).single();
  if (!o) return NextResponse.json({ error: "order not found" }, { status: 404 });
  const ops = (o.ops as Record<string, unknown>) || {};
  const rows: PayRow[] = Array.isArray(ops.x_payments) ? [...(ops.x_payments as PayRow[])] : [];
  const i = Number(b.rowIndex);
  if (!Number.isInteger(i) || !rows[i]) return NextResponse.json({ error: "שורה לא נמצאה" }, { status: 400 });
  if (rows[i].tripDoc) return NextResponse.json({ ok: true, rows });
  try {
    rows[i] = await invoiceRow(o, rows[i], { receiptNumber: b.receiptNumber ? String(b.receiptNumber) : undefined });
    await db.from("orders").update({ ops: { ...ops, x_payments: rows } }).eq("id", o.id);
    return NextResponse.json({ ok: true, rows });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "failed" }, { status: 502 });
  }
}
