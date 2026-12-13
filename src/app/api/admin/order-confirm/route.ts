import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { createServerClient } from "@/lib/supabase-server";
import { buildConfirm, type ConfirmOrder } from "@/lib/guest-emails";
import { callMailHook } from "@/lib/guest-emails-run";

/*
 * The booking confirmation email, sent by hand from the order card:
 *   GET ?id=&lang=      → its subject and html, for the preview
 *   GET ?row=           → how its sending goes (sending / taken / sent / failed)
 *   POST {id, to, lang} → sends it from the SkiShare Gmail, through the same n8n workflow as the check-in emails
 */
export const dynamic = "force-dynamic";
const COLS = "id, code, status, apartment_id, extra_apartment_id, apartment_name, extra_apartment_name, checkin, checkout, nights, guests, total_eur, share_amount, flight, transfer, ski_pass, equipment, customer_name, customer_email, customer_phone, ops";
const isId = (s: string) => /^[0-9a-f-]{36}$/.test(s);

async function load(id: string) {
  if (!isId(id)) return null;
  const { data } = await createServerClient().from("orders").select(COLS).eq("id", id).maybeSingle();
  return (data as ConfirmOrder | null) ?? null;
}

export async function GET(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const sp = req.nextUrl.searchParams;
  const row = sp.get("row") || "";
  if (row) {
    if (!isId(row)) return NextResponse.json({ error: "not found" }, { status: 404 });
    const { data } = await createServerClient().from("order_emails").select("state, error, sent_at").eq("id", row).eq("kind", "confirm").maybeSingle();
    return data ? NextResponse.json(data) : NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const o = await load(sp.get("id") || "");
  if (!o) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(buildConfirm(o, sp.get("lang") === "en"));
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const b = await req.json().catch(() => ({})) as { id?: unknown; to?: unknown; lang?: unknown };
  const to = String(b.to ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return NextResponse.json({ error: "כתובת מייל לא תקינה" }, { status: 400 });
  const o = await load(String(b.id ?? ""));
  if (!o) return NextResponse.json({ error: "ההזמנה לא נמצאה" }, { status: 404 });
  const token = randomBytes(24).toString("hex");
  const now = new Date().toISOString();
  const { data, error } = await createServerClient().from("order_emails").insert({
    order_id: o.id, kind: "confirm", ref: `${o.id}|${Date.now()}`, to_email: to, state: "sending", token,
    ...buildConfirm(o, b.lang === "en"), attempts: 0, error: null, updated_at: now,
  }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "השמירה נכשלה" }, { status: 500 });
  const ok = await callMailHook(data.id, token);
  return ok ? NextResponse.json({ ok: true, row: data.id }) : NextResponse.json({ error: "שירות השליחה לא ענה", row: data.id }, { status: 502 });
}
