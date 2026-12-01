import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { sendDueMails } from "@/lib/guest-emails-run";

/*
 * Every 15 minutes (n8n "SkiShare – תזכורת צ'ק-אין לטיסה", and Vercel cron as a backup):
 * the apartment's check-in details 48 hours before the arrival, and the airline's
 * check-in 24 hours before each flight. It only sends what is due, each email once,
 * and returns only counts, so it needs no key.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  // previews use the live database: only the live site sends
  if (process.env.VERCEL_ENV !== "production") return NextResponse.json({ ok: false, error: "live site only" });
  try {
    return NextResponse.json({ ok: true, ...(await sendDueMails(createServerClient())) });
  } catch (e) {
    console.error("[guest-emails]", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
