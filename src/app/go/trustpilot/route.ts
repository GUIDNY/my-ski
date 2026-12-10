import { NextResponse } from "next/server";

/*
 * The second button of the after-holiday WhatsApp (template skishare_after_holiday_v2) opens this,
 * and it sends the customer to SkiShare's review form on Trustpilot. The template's link is fixed
 * once Meta approves it, so the target lives here and can change without a new template.
 */
const TRUSTPILOT = "https://www.trustpilot.com/evaluate/skisharebook.com";

export function GET() {
  return NextResponse.redirect(TRUSTPILOT, 302);
}
