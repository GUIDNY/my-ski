import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { createServerClient } from "@/lib/supabase-server";
import { mailTo, type Channel, type MailKind, type MailOrder } from "@/lib/guest-emails";
import { gaveUp, loadMails, rowKey, sendDueMails, STUCK_MS } from "@/lib/guest-emails-run";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The automatic emails of every order that isn't over: waiting, sent (Gmail confirmed it), or what's missing */
export async function GET(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  try {
    const { list, rows } = await loadMails(createServerClient());
    const now = Date.now();
    const out = Object.fromEntries(list.map(({ order, mails }) => [order.id, mails.map(m => {
      const row = rows.get(rowKey(m));
      const stuck = !!row && now - Date.parse(row.updated_at) > STUCK_MS;
      const state = row?.state === "sent" || m.oldSent ? "sent"
        : row?.state === "taken" ? (stuck ? "unknown" : "sending")
        : row?.state === "failed" ? "failed"
        : row?.state === "sending" ? (now > m.end ? "missed" : "sending")
        : m.problem ? (m.due && now > m.end ? "missed" : "blocked")
        : now > m.end ? "missed" : "waiting";
      return {
        kind: m.kind, channel: m.channel, state, problem: m.problem, detail: m.detail || "", apartmentId: m.apartmentId || null, noTime: !!m.noTime,
        due: m.due || null, late: now >= m.due, at: row?.sent_at || m.oldSent || null, to: row?.state === "sent" ? row.to_email : m.to,
        gaveUp: row?.state === "failed" && gaveUp(row), notApproved: row?.state === "failed" && /\b132\d{3}\b/.test(row.error ?? ""), canResend: (state === "unknown" || state === "failed") && now <= m.end,
      };
    })]));
    return NextResponse.json(out);
  } catch (e) {
    console.error("[guest-emails admin]", e);
    return NextResponse.json({ error: "load failed" }, { status: 500 });
  }
}

/** Fill in what's missing (the customer's email, a key box code) or send again; what is due goes out right away */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const b = await req.json().catch(() => ({})) as Record<string, unknown>;
  const db = createServerClient();
  const orderId = String(b.order_id ?? "");
  let force: { kind: MailKind; channel: Channel } | undefined;

  if (b.action === "email") {
    const email = mailTo({ customer_email: String(b.value ?? "") } as MailOrder);
    if (!email) return NextResponse.json({ error: "המייל לא תקין" }, { status: 400 });
    const { data, error } = await db.from("orders").update({ customer_email: email }).eq("id", orderId).select("id").maybeSingle();
    if (error || !data) return NextResponse.json({ error: "המייל לא נשמר" }, { status: 500 });
  } else if (b.action === "key_code") {
    const code = String(b.value ?? "").trim().slice(0, 20);
    if (!code) return NextResponse.json({ error: "חסר קוד" }, { status: 400 });
    const { data, error } = await db.from("apartment_entry").update({ key_code: code, updated_at: new Date().toISOString() }).eq("apartment_id", String(b.apartment_id ?? "")).select("apartment_id").maybeSingle();
    if (error || !data) return NextResponse.json({ error: "הקוד לא נשמר" }, { status: 500 });
  } else if (b.action === "resend" && ["stay", "out", "ret"].includes(String(b.kind))) {
    force = { kind: b.kind as MailKind, channel: b.channel === "wa" ? "wa" : "email" };
  } else return NextResponse.json({ error: "bad action" }, { status: 400 });

  // saved; only the live site sends (previews use the same database)
  if (process.env.VERCEL_ENV !== "production") return NextResponse.json({ ok: true, started: 0 });
  try {
    const { started } = await sendDueMails(db, { orderId, force });
    return NextResponse.json({ ok: true, started });
  } catch (e) {
    console.error("[guest-emails admin]", e);
    return NextResponse.json({ ok: true, started: 0 }); // the next run sends it
  }
}
