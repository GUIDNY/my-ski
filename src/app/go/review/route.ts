import { NextResponse } from "next/server";

/*
 * The button of the WhatsApp review request (template skishare_review_request_v1) opens this,
 * and it sends the customer to SkiShare's Google profile. The template's link is fixed once
 * Meta approves it, so the target lives here and can change without a new template.
 */
const GOOGLE_PROFILE = "https://maps.google.com/?cid=941453451527916176";

export function GET() {
  return NextResponse.redirect(GOOGLE_PROFILE, 302);
}
