import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildMail, buildWa, isDue, plannedMails, type AptInfo, type Channel, type Entry, type MailKind, type MailOrder, type MailState, type PlannedMail } from "./guest-emails";

/*
 * Sends the automatic emails and WhatsApp messages. One row per message in order_emails (unique:
 * kind + ref + address; a WhatsApp has kind "wa_…", its phone, and Meta's payload instead of the html),
 * so a second run never sends it again:
 *   sending → n8n was told, it hasn't taken the email yet (safe to try again)
 *   taken   → n8n took it and is sending it with Gmail / WhatsApp (not tried again by itself: it may have gone out)
 *   sent    → Gmail sent it / WhatsApp accepted it (the only state shown as "נשלחה")
 *   failed  → it was refused: tried again on the next runs
 * n8n gets only the row's id and a one-time token, and takes the email itself from
 * /api/guest-emails/[id]: a stranger who finds the webhook can't send anything through it.
 */
const HOOK = "https://n8n.skisharebook.com/webhook/skishare-guest-email";
const COLS = "id, code, status, apartment_id, extra_apartment_id, checkin, checkout, flight, customer_name, customer_email, customer_phone, ops";
export const STUCK_MS = 10 * 60_000;
export const MAX_TRIES = 8;

export type MailRow = { id: string; order_id: string; kind: string; ref: string; to_email: string; state: MailState; attempts: number; error: string | null; updated_at: string; sent_at: string | null };
export type OrderMails = { order: MailOrder; mails: PlannedMail[] };

const rowKind = (m: { kind: MailKind; channel: Channel }) => (m.channel === "wa" ? `wa_${m.kind}` : m.kind);
const keyOf = (kind: string, ref: string, to: string) => `${kind}~${ref}~${to}`;
export const rowKey = (m: PlannedMail) => keyOf(rowKind(m), m.ref, m.to);
/** a template that Meta hasn't approved yet (error 132xxx) is worth waiting for */
export const gaveUp = (row: MailRow) => row.attempts >= (/\b132\d{3}\b/.test(row.error ?? "") ? 600 : MAX_TRIES);

/** the orders that aren't over, the emails each one should get, and the emails there already are */
export async function loadMails(db: SupabaseClient, orderId?: string) {
  // 10 days back: the review request goes out two days after the stay ends, and can wait a week
  const from = new Date(Date.now() - 10 * 86400_000).toISOString().slice(0, 10);
  let q = db.from("orders").select(COLS).in("status", ["approved", "hold"]).gte("checkout", from);
  if (orderId) q = q.eq("id", orderId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const orders = (data ?? []) as unknown as MailOrder[];
  const ids = [...new Set(orders.flatMap(o => [o.apartment_id, o.extra_apartment_id]).filter(Boolean))] as string[];
  const none = Promise.resolve({ data: [], error: null });
  const [a, e, r] = await Promise.all([
    ids.length ? db.from("apartments").select("id, name, source").in("id", ids) : none,
    ids.length ? db.from("apartment_entry").select("*").in("apartment_id", ids) : none,
    db.from("order_emails").select("id, order_id, kind, ref, to_email, state, attempts, error, updated_at, sent_at").gte("created_at", new Date(Date.now() - 120 * 86400_000).toISOString()),
  ]);
  // never go on without them: a missing entry row would turn a key box into "the apartment is open"
  for (const x of [a, e, r]) if (x.error) throw new Error(x.error.message);
  const apts = new Map(((a.data ?? []) as AptInfo[]).map(x => [x.id, x]));
  const entries = new Map(((e.data ?? []) as Entry[]).map(x => [x.apartment_id, x]));
  const rows = new Map(((r.data ?? []) as MailRow[]).map(x => [keyOf(x.kind, x.ref, x.to_email), x]));
  return { list: orders.map(o => ({ order: o, mails: plannedMails(o, apts, entries) })) as OrderMails[], apts, entries, rows };
}

/** tells n8n that an email is waiting; it takes it and reports back by itself */
export async function callMailHook(id: string, token: string): Promise<boolean> {
  try {
    const r = await fetch(HOOK, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, token }), signal: AbortSignal.timeout(10_000) });
    return r.ok;
  } catch { return false; }
}

/** sends what is due now (only one order's, when given). force: an email the admin asked to send again */
export async function sendDueMails(db: SupabaseClient, opts: { orderId?: string; force?: { kind: MailKind; channel: Channel } } = {}) {
  const { list, apts, entries, rows } = await loadMails(db, opts.orderId);
  const now = Date.now();
  let started = 0;
  for (const { order, mails } of list) for (const m of mails) {
    if (!isDue(m, now)) continue;
    const token = randomBytes(24).toString("hex");
    const row = rows.get(rowKey(m));
    const forced = opts.force?.kind === m.kind && opts.force.channel === m.channel;
    const wa = m.channel === "wa" ? buildWa(m.kind, order, apts, entries) : null;
    if (m.channel === "wa" && !wa) continue;
    const content = wa ? { subject: null, html: JSON.stringify({ ...wa, to: m.to }) } : buildMail(m.kind, order, apts, entries);
    const fresh = { state: "sending", token, ...content, error: null, updated_at: new Date().toISOString() };
    let id: string | null = null;
    if (!row) {
      // two runs at once: the unique key lets only one of them in
      const { data } = await db.from("order_emails").insert({ order_id: order.id, kind: rowKind(m), ref: m.ref, to_email: m.to, ...fresh }).select("id").maybeSingle();
      id = data?.id ?? null;
    } else {
      const stuck = now - Date.parse(row.updated_at) > STUCK_MS;
      const again = (row.state === "failed" && (!gaveUp(row) || forced))
        || (row.state === "sending" && stuck)
        || (row.state === "taken" && stuck && forced);
      if (!again) continue;
      const { data } = await db.from("order_emails").update({ ...fresh, attempts: row.attempts + 1 })
        .eq("id", row.id).eq("state", row.state).eq("updated_at", row.updated_at).select("id").maybeSingle();
      id = data?.id ?? null;
    }
    if (id && await callMailHook(id, token)) started++;
  }
  return { orders: list.length, started };
}
