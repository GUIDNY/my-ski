import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { isAdminUser, requireAdmin, sessionUser } from "@/lib/api-auth";
import { readManualInput } from "@/lib/manual-flight";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const QUOTE = /^[a-z0-9]{4,12}$/i;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/*
 * Admin only: saves a flight typed by hand and answers with its id. With
 * quoteId the flight also goes into that site quote (/q), on the quote's own
 * dates, so the link the customer already has shows it.
 */
export async function POST(req: NextRequest) {
  const user = await sessionUser(req);
  if (!user) return fail("צריך להתחבר", 401);
  if (!isAdminUser(user)) return fail("רק למנהלים", 403);
  const b = await req.json().catch(() => ({}));
  const input = readManualInput(b);
  if ("error" in input) return fail(input.error, 400);

  const db = createServerClient();
  let checkin = String(b.checkin ?? ""), checkout = String(b.checkout ?? "");
  const quoteId = b.quoteId ? String(b.quoteId) : "";
  if (quoteId) {
    if (!QUOTE.test(quoteId)) return fail("מספר ההצעה לא תקין", 400);
    const { data: q, error } = await db.from("quotes").select("checkin,checkout").eq("id", quoteId).maybeSingle();
    if (error) return fail("לא הצלחנו לקרוא את ההצעה", 500);
    if (!q) return fail("ההצעה לא נמצאה", 404);
    checkin = q.checkin ?? ""; checkout = q.checkout ?? "";
  }
  if (!ISO.test(checkin) || !ISO.test(checkout) || checkout <= checkin) return fail("חסרים תאריכים", 400);

  const id = randomBytes(5).toString("hex");
  const { error } = await db.from("manual_flights").insert({ id, checkin, checkout, ...input.values, created_by: user.email ?? null });
  if (error) { console.error("manual flight not saved:", error.message); return fail("הטיסה לא נשמרה", 500); }
  if (quoteId) {
    const { error: qe } = await db.from("quotes").update({ manual_flight: id }).eq("id", quoteId);
    if (qe) { console.error("manual flight not added to the quote:", qe.message); return fail("הטיסה לא נוספה להצעה", 500); }
  }
  return NextResponse.json({ id }, { status: 201 });
}

/** takes the typed flight out of a site quote */
export async function DELETE(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const quoteId = req.nextUrl.searchParams.get("quoteId") ?? "";
  if (!QUOTE.test(quoteId)) return fail("מספר ההצעה לא תקין", 400);
  const { error } = await createServerClient().from("quotes").update({ manual_flight: null }).eq("id", quoteId);
  return error ? fail("הטיסה לא הוסרה", 500) : NextResponse.json({ ok: true });
}
