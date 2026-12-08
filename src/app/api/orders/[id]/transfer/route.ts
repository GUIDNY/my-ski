import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@/lib/supabase-server";
import { requireAdmin } from "@/lib/api-auth";
import { cleanFlight } from "@/lib/flight-checkin";
import { waPhone } from "@/lib/wa-booking";
import { placeOf } from "@/lib/residences";
import { bookTrip, quoteTrip, WinterideError } from "@/lib/winteride";
import {
  cleanDraft, draftFromOrder, hasOut, hasRet, missingForBooking, missingForQuote, rideOptions, surelyNotBooked,
  winterideBooking, winterideTrip, type TransferDraft,
} from "@/lib/order-transfer";

/*
 * The transfer of one order (admin only).
 *   GET   the saved transfer, or a draft filled from the order
 *   PUT   { draft }                 save the draft
 *   POST  { action: "quote", draft } live prices, nothing is booked
 *         { action: "book", priceCents } books the SAVED draft: real and billable
 *         { action: "reopen" }       it was checked with Winteride: nothing was booked
 *         { action: "found", ref }   it was checked with Winteride: this is the booking
 * One live transfer per order (unique index transfers_one_per_order). Booking
 * moves the row draft → booking first, so two clicks can't book twice, and an
 * unclear answer stops at "check" instead of trying again.
 */
export const maxDuration = 120;

const LIVE = ["draft", "booking", "check", "confirmed"];
const fail = (error: string, status: number, more: Record<string, unknown> = {}) => NextResponse.json({ error, ...more }, { status });

const liveTransfer = (db: SupabaseClient, orderId: string) =>
  db.from("transfers").select("*").eq("order_id", orderId).in("status", LIVE).maybeSingle();

/** the columns the transfers screen shows, from the draft */
const columns = (d: TransferDraft) => ({
  draft: d,
  direction: d.trip === "both" ? "both" : d.trip === "out" ? "outbound" : "return",
  outbound_date: hasOut(d) ? d.out.date || null : null, outbound_time: hasOut(d) ? d.out.time || null : null, outbound_flight: hasOut(d) ? d.out.no || null : null,
  return_date: hasRet(d) ? d.ret.date || null : null, return_time: hasRet(d) ? d.ret.time || null : null, return_flight: hasRet(d) ? d.ret.no || null : null,
  airport: (hasOut(d) ? d.out.airport : d.ret.airport) || null,
  passengers: d.pax, luggage: d.luggage, ski: d.ski,
  customer_name: d.name || "—", customer_email: d.email || null, customer_phone: d.phone || null,
  total_price: d.priceCents ? d.priceCents / 100 : null,
  vehicle_class: d.optionName || null, vehicle_class_id: d.option && d.option !== "shared" ? d.option : null,
  service_type: d.option === "shared" ? "shared" : "private",
});

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const db = createServerClient();
  const [{ data: o }, { data: t, error }] = await Promise.all([
    db.from("orders").select("*").eq("id", id).maybeSingle(), liveTransfer(db, id),
  ]);
  if (error) return fail(error.message, 500);
  if (!o) return fail("ההזמנה לא נמצאה", 404);
  if (t) return NextResponse.json({ transfer: t, draft: cleanDraft(t.draft) });

  const ops = (o.ops ?? {}) as Record<string, unknown>;
  const stay = (ops.x_stay && typeof ops.x_stay === "object" ? ops.x_stay : {}) as { address?: unknown };
  let address = typeof stay.address === "string" ? stay.address.trim() : "";
  if (!address && o.apartment_id) {
    const { data: apt } = await db.from("apartments").select("name,source").eq("id", o.apartment_id).maybeSingle();
    const residence = apt ? placeOf(apt).residence : null;
    if (residence) address = `Résidence ${residence}, Val Thorens`;
  }
  const digits = waPhone(o.customer_phone);
  return NextResponse.json({
    transfer: null,
    draft: draftFromOrder(o, { flight: cleanFlight(ops.x_flight), phone: digits ? `+${digits}` : "", address }),
  });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const draft = cleanDraft(body.draft);
  const db = createServerClient();
  const { data: t, error } = await liveTransfer(db, id);
  if (error) return fail(error.message, 500);
  if (t && t.status !== "draft") return fail("ההסעה כבר הוזמנה או בבדיקה, אי אפשר לשנות את הטיוטה", 409);
  if (t) {
    const { data, error: e } = await db.from("transfers").update(columns(draft)).eq("id", t.id).eq("status", "draft").select().maybeSingle();
    if (e) return fail(e.message, 500);
    return data ? NextResponse.json({ transfer: data, draft }) : fail("ההסעה כבר בתהליך הזמנה", 409);
  }
  const { data: o } = await db.from("orders").select("id,apartment_id").eq("id", id).maybeSingle();
  if (!o) return fail("ההזמנה לא נמצאה", 404);
  const { data, error: e } = await db.from("transfers")
    .insert({ ...columns(draft), order_id: id, status: "draft" }).select().single();
  if (e) return fail(e.code === "23505" ? "כבר יש הסעה להזמנה הזו, צריך לפתוח את החלון מחדש" : e.message, e.code === "23505" ? 409 : 500);
  return NextResponse.json({ transfer: data, draft }, { status: 201 });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  if (body.action === "quote") {
    const d = cleanDraft(body.draft);
    const missing = missingForQuote(d);
    if (missing.length) return fail(`חסר: ${missing.join(", ")}`, 400);
    try {
      return NextResponse.json({ options: rideOptions(await quoteTrip(winterideTrip(d)), d) });
    } catch (e) {
      const noAnswer = e instanceof WinterideError && e.status === null;
      return fail(noAnswer ? "Winteride לא ענו בזמן. אפשר לנסות שוב בעוד רגע." : e instanceof Error ? e.message : "לא התקבל מחיר", 502);
    }
  }

  const db = createServerClient();

  if (body.action === "reopen" || body.action === "found") {
    const ref = String(body.ref ?? "").trim().slice(0, 60);
    if (body.action === "found" && !ref) return fail("חסר מספר הזמנה", 400);
    // a booking still running (up to 2 minutes) can't be decided by hand yet
    const stale = new Date(Date.now() - 150_000).toISOString();
    const { data, error } = await db.from("transfers")
      .update(body.action === "reopen" ? { status: "draft", booking_started_at: null } : { status: "confirmed", winteride_ref: ref, winteride_status: "checked by hand" })
      .eq("order_id", id).or(`status.eq.check,and(status.eq.booking,booking_started_at.lt.${stale})`).select().maybeSingle();
    if (error) return fail(error.message, 500);
    return data ? NextResponse.json({ transfer: data }) : fail("ההזמנה עוד בתהליך, אפשר לנסות שוב בעוד 3 דקות", 409);
  }

  if (body.action !== "book") return fail("unknown action", 400);

  const { data: o } = await db.from("orders").select("id,code,status").eq("id", id).maybeSingle();
  if (!o) return fail("ההזמנה לא נמצאה", 404);
  if (o.status !== "approved") return fail("אפשר להזמין הסעה רק להזמנה מאושרת", 409);

  // from here only this request may book: a second click finds no draft
  const { data: t, error } = await db.from("transfers")
    .update({ status: "booking", booking_started_at: new Date().toISOString() })
    .eq("order_id", id).eq("status", "draft").select().maybeSingle();
  if (error) return fail(error.message, 500);
  if (!t) return fail("אין טיוטה להזמנה, או שההסעה כבר הוזמנה או בתהליך", 409);
  const backToDraft = (more: Record<string, unknown> = {}) =>
    db.from("transfers").update({ status: "draft", booking_started_at: null, ...more }).eq("id", t.id).eq("status", "booking");

  const d = cleanDraft(t.draft);
  const missing = missingForBooking(d);
  if (missing.length) { await backToDraft(); return fail(`חסר: ${missing.join(", ")}`, 400); }
  if (Number(body.priceCents) !== d.priceCents) { await backToDraft(); return fail("הטיוטה השתנתה, צריך לפתוח את החלון מחדש", 409); }

  // the price the admin confirmed must still be the price
  let options;
  try {
    options = rideOptions(await quoteTrip(winterideTrip(d)), d);
  } catch (e) {
    await backToDraft();
    return fail(`לא הוזמן: לא הצלחנו לבדוק שוב את המחיר (${e instanceof Error ? e.message : "שגיאה"})`, 502);
  }
  const now = options.find(x => x.key === d.option);
  if (!now || now.priceCents !== d.priceCents || (now.onRequest && !d.onRequest)) {
    const changed = { ...d, option: "", optionName: "", priceCents: 0, onRequest: false };
    await backToDraft(columns(changed));
    return fail("לא הוזמן: המחיר או הזמינות השתנו. צריך לבחור שוב", 409, { options, draft: changed });
  }

  let b;
  try {
    b = await bookTrip(winterideBooking(d, o.code));
  } catch (e) {
    const [status, code] = e instanceof WinterideError ? [e.status, e.code] : [null, ""];
    const message = e instanceof Error ? e.message : "שגיאה";
    if (surelyNotBooked(status, code)) { await backToDraft(); return fail(`לא הוזמן. Winteride ענתה: ${message}`, 502); }
    await db.from("transfers").update({ status: "check", winteride_status: message.slice(0, 200) }).eq("id", t.id);
    return fail("לא ברור אם ההזמנה נוצרה. לא לנסות שוב לפני שבודקים ב-Winteride", 502, { check: true });
  }
  if (!b.ref) {
    await db.from("transfers").update({ status: "check", winteride_status: "no booking number" }).eq("id", t.id);
    return fail("Winteride ענתה בלי מספר הזמנה. לא לנסות שוב לפני שבודקים ב-Winteride", 502, { check: true });
  }

  const { data: saved, error: saveError } = await db.from("transfers").update({
    status: "confirmed", winteride_ref: b.ref, winteride_booking_id: b.booking_id ?? null, winteride_status: b.status ?? null,
    ...(b.price_total_cents ? { total_price: b.price_total_cents / 100 } : {}),
  }).eq("id", t.id).select().single();
  return NextResponse.json({
    transfer: saved ?? { ...t, status: "confirmed", winteride_ref: b.ref, winteride_status: b.status },
    booking: { ref: b.ref, status: b.status, price_total_cents: b.price_total_cents, paid_by: b.paid_by },
    ...(saveError ? { warning: `ההזמנה נוצרה (${b.ref}) אבל לא נשמרה באתר: ${saveError.message}. לא להזמין שוב!` } : {}),
  });
}
