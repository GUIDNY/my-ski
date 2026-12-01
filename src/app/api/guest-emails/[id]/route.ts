import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";

/*
 * For the n8n workflow that sends the guests' emails and WhatsApps, with the message's one-time token:
 *   take   → the message to send (only once)
 *   sent   → Gmail sent it / WhatsApp accepted it (its id is kept)
 *   failed → it was refused
 */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await req.json().catch(() => ({})) as { token?: unknown; action?: unknown; gmail_id?: unknown; error?: unknown };
  const token = String(b.token ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f]{48}$/.test(token)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const db = createServerClient();
  const now = new Date().toISOString();
  const row = (from: string, change: Record<string, unknown>) =>
    db.from("order_emails").update({ ...change, updated_at: now }).eq("id", id).eq("token", token).eq("state", from).select("kind, to_email, subject, html").maybeSingle();

  if (b.action === "take") {
    const { data } = await row("sending", { state: "taken" });
    if (!data?.html) return NextResponse.json({ error: "not found" }, { status: 404 });
    if (String(data.kind).startsWith("wa_")) return NextResponse.json({ channel: "wa", payload: JSON.parse(data.html) });
    return NextResponse.json({ channel: "email", to: data.to_email, subject: data.subject, html: data.html });
  }
  if (b.action === "sent") {
    const gmail = String(b.gmail_id ?? "").slice(0, 100);
    if (!gmail) return NextResponse.json({ error: "no gmail id" }, { status: 400 });
    // the text (it can have a key box code) isn't kept after it was sent; a repeated report is fine
    const { data } = await row("taken", { state: "sent", sent_at: now, gmail_id: gmail, html: null, error: null });
    if (data) return NextResponse.json({ ok: true });
    const { data: done } = await db.from("order_emails").select("id").eq("id", id).eq("token", token).eq("state", "sent").maybeSingle();
    return done ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (b.action === "failed") {
    const { data } = await row("taken", { state: "failed", html: null, error: String(b.error ?? "").slice(0, 300) });
    return data ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json({ error: "bad action" }, { status: 400 });
}
