import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { requireAdmin } from "@/lib/api-auth";
import { bookTrip, quoteTrip, WinterideError } from "@/lib/winteride";
import { partBooking, partQuote, requestParts, rideOptions, surelyNotBooked, type RequestPart } from "@/lib/order-transfer";
import { placeOf } from "@/lib/residences";
import { waPhone } from "@/lib/wa-booking";
import { chargeTransfer } from "@/lib/transfer-pay";

/*
 * A customer's request from the transfers page (admin only).
 *   { action: "preview" }                      today's price, nothing is booked
 *   { action: "book", totalCents, onRequest }  books it at the price the admin
 *                                              confirmed: real and billable
 *   { action: "reopen" } / { action: "found", ref }  after checking with Winteride
 * The row moves pending → booking first, so two clicks can't book twice. An
 * unclear answer, or one way booked without the other, stops at "check".
 */
export const maxDuration = 180;

const fail = (error: string, status: number, more: Record<string, unknown> = {}) => NextResponse.json({ error, ...more }, { status });

/** today's price of every booking the request needs; throws when one can't be booked */
async function prices(parts: RequestPart[]) {
  const out = [];
  for (const p of parts) {
    const ride = rideOptions(await quoteTrip(partQuote(p)), p.draft).find(o => o.key === p.draft.option);
    if (!ride) throw new Error("ההסעה שהלקוח בחר לא זמינה עכשיו");
    out.push(ride);
  }
  return { rides: out, totalCents: out.reduce((s, r) => s + r.priceCents, 0), onRequest: out.some(r => r.onRequest) };
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const db = createServerClient();

  const { data: t, error } = await db.from("transfers").select("*").eq("id", id).maybeSingle();
  if (error) return fail(error.message, 500);
  if (!t) return fail("הבקשה לא נמצאה", 404);
  // an order's transfer is booked from the orders screen, with its own checks
  if (t.order_id) return fail("את ההסעה הזו מזמינים מדף ההזמנות", 409);

  if (body.action === "reopen" || body.action === "found") {
    const ref = String(body.ref ?? "").trim().slice(0, 120);
    if (body.action === "found" && !ref) return fail("חסר מספר הזמנה", 400);
    if (body.action === "reopen" && t.winteride_ref) return fail(`כבר יש הזמנה ב-Winteride: ${t.winteride_ref}. אי אפשר להזמין שוב מכאן`, 409);
    // a booking still running can't be decided by hand yet
    const stale = new Date(Date.now() - 210_000).toISOString();
    const { data, error: e } = await db.from("transfers")
      .update(body.action === "reopen" ? { status: "pending", booking_started_at: null, winteride_status: null } : { status: "confirmed", winteride_ref: ref, winteride_status: "checked by hand" })
      .eq("id", id).or(`status.eq.check,and(status.eq.booking,booking_started_at.lt.${stale})`).select().maybeSingle();
    if (e) return fail(e.message, 500);
    return data ? NextResponse.json({ transfer: data }) : fail("ההזמנה עוד בתהליך, אפשר לנסות שוב בעוד 4 דקות", 409);
  }

  // Idan 15.12.2026: charge the card the customer left (held in PayPlus), e.g. after booking by hand
  if (body.action === "charge") {
    if (!t.pay_tx_uid) return fail("אין אשראי שמור בבקשה הזו", 400);
    const c = await chargeTransfer(db, id);
    const { data: now } = await db.from("transfers").select("*").eq("id", id).maybeSingle();
    return c.ok ? NextResponse.json({ transfer: now, charged: !c.skipped }) : fail(`לא חויב: ${c.error}`, 502, { transfer: now });
  }

  // Idan 15.12.2026: booked by hand with another supplier (Cool Runnings and the like), not through Winteride
  if (body.action === "manual") {
    const supplier = String(body.supplier ?? "").trim().slice(0, 60);
    if (!supplier) return fail("חסר שם הספק", 400);
    const cost = Number(body.cost);
    const { data, error: e } = await db.from("transfers")
      .update({ status: "confirmed", supplier, supplier_ref: String(body.ref ?? "").trim().slice(0, 120) || null, supplier_cost: cost > 0 ? cost : null })
      .eq("id", id).is("winteride_ref", null).or("status.is.null,status.eq.pending").select().maybeSingle();
    if (e) return fail(e.message, 500);
    if (!data) return fail("הבקשה כבר הוזמנה או בתהליך", 409);
    const c = body.charge === true && data.pay_tx_uid ? await chargeTransfer(db, id) : null;
    const { data: now } = await db.from("transfers").select("*").eq("id", id).maybeSingle();
    return NextResponse.json({ transfer: now ?? data, charged: !!c?.ok && !c.skipped, chargeError: c && !c.ok ? c.error : undefined });
  }

  if (body.action !== "preview" && body.action !== "book") return fail("צריך לרענן את הדף ולנסות שוב", 400);
  if (t.winteride_ref || (t.status && t.status !== "pending")) return fail("הבקשה כבר הוזמנה או טופלה", 409);

  let address = "";
  if (t.apartment_id) {
    const { data: apt } = await db.from("apartments").select("name,source").eq("id", t.apartment_id).maybeSingle();
    const residence = apt ? placeOf(apt).residence : null;
    if (residence) address = `Résidence ${residence}, Val Thorens`;
  }
  const digits = waPhone(t.customer_phone);
  const plan = requestParts(t, digits ? `+${digits}` : "", address);
  if ("error" in plan) return fail(plan.error, 400);

  if (body.action === "preview") {
    try {
      const p = await prices(plan.parts);
      return NextResponse.json({ totalCents: p.totalCents, onRequest: p.onRequest, bookings: plan.parts.length });
    } catch (e) {
      return fail(e instanceof Error ? e.message : "לא התקבל מחיר", 502);
    }
  }

  // from here only this request may book: a second click finds nothing pending
  const { data: claimed, error: claimError } = await db.from("transfers")
    .update({ status: "booking", booking_started_at: new Date().toISOString() })
    .eq("id", id).or("status.is.null,status.eq.pending").select().maybeSingle();
  if (claimError) return fail(claimError.message, 500);
  if (!claimed) return fail("הבקשה כבר הוזמנה או בתהליך", 409);
  const set = (v: Record<string, unknown>) => db.from("transfers").update(v).eq("id", id);
  const backToPending = () => set({ status: "pending", booking_started_at: null }).eq("status", "booking");

  let now;
  try {
    now = await prices(plan.parts);
  } catch (e) {
    await backToPending();
    return fail(`לא הוזמן: ${e instanceof Error ? e.message : "לא הצלחנו לבדוק שוב את המחיר"}`, 502);
  }
  if (now.totalCents !== Number(body.totalCents) || (now.onRequest && body.onRequest !== true)) {
    await backToPending();
    return fail("לא הוזמן: המחיר או הזמינות השתנו. צריך ללחוץ שוב כדי לראות את המחיר החדש", 409);
  }

  const done: { ref: string; booking_id?: string; status?: string; cents: number }[] = [];
  const booked = () => ({
    winteride_ref: done.map(b => b.ref).join(", "), winteride_booking_id: done.map(b => b.booking_id ?? "").join(", "),
    winteride_status: done.map(b => b.status ?? "").join(", "),
  });
  const partly = (text: string) => (done.length ? `כיוון אחד כבר הוזמן (${done.map(b => b.ref).join(", ")}). ${text}` : text);

  for (let i = 0; i < plan.parts.length; i++) {
    let problem = "", sure = false;
    try {
      const b = await bookTrip(partBooking(plan.parts[i], now.rides[i].priceCents, `${id.slice(0, 8)}-${i + 1}`));
      if (b.ref) {
        done.push({ ref: b.ref, booking_id: b.booking_id, status: b.status, cents: b.price_total_cents || now.rides[i].priceCents });
        // saved after every booking, so a number can't get lost if the next one fails
        if (i < plan.parts.length - 1) await set(booked());
        continue;
      }
      problem = "Winteride ענתה בלי מספר הזמנה";
    } catch (e) {
      problem = e instanceof Error ? e.message : "שגיאה";
      sure = e instanceof WinterideError && surelyNotBooked(e.status, e.code);
    }
    if (sure && !done.length) { await backToPending(); return fail(`לא הוזמן. Winteride ענתה: ${problem}`, 502); }
    await set({ ...(done.length ? booked() : {}), status: "check", winteride_status: problem.slice(0, 200) });
    return fail(partly(sure ? `הכיוון השני לא הוזמן: ${problem}. צריך להשלים אותו ב-Winteride`
      : "לא ברור אם ההזמנה נוצרה. לא לנסות שוב לפני שבודקים ב-Winteride"), 502, { check: true });
  }

  const { data: saved, error: saveError } = await set({ ...booked(), status: "confirmed" }).select().single();
  const cents = done.reduce((s, b) => s + b.cents, 0);
  // booked: now charge the card the customer left, if any (a failed charge never undoes the booking)
  const c = t.pay_tx_uid ? await chargeTransfer(db, id) : null;
  return NextResponse.json({
    charged: !!c?.ok && !c.skipped, chargeError: c && !c.ok ? c.error : undefined,
    transfer: saved ? { ...saved, ...(c?.ok && !c.skipped ? { pay_status: "charged" } : {}) } : { ...claimed, ...booked(), status: "confirmed" }, totalCents: cents, priceDiffers: cents !== now.totalCents,
    ...(saveError ? { warning: `ההזמנה נוצרה (${done.map(b => b.ref).join(", ")}) אבל לא נשמרה באתר: ${saveError.message}. לא להזמין שוב!` } : {}),
  });
}
