import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { MANUAL_ID, manualFlight, type ManualFlightRow } from "@/lib/manual-flight";

// The flight behind a link's id, only for the dates it was saved for.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const id = sp.get("id") ?? "";
  if (!MANUAL_ID.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  const { data, error } = await createServerClient().from("manual_flights").select("*").eq("id", id).maybeSingle();
  if (error) return NextResponse.json({ error: "read failed" }, { status: 500 });
  if (!data || data.checkin !== sp.get("checkin") || data.checkout !== sp.get("checkout")) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ flight: manualFlight(data as ManualFlightRow) });
}
