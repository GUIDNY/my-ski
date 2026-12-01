import { NextRequest, NextResponse } from "next/server";
import { checkinUrl } from "@/lib/flight-checkin";
import { flightByCode } from "@/lib/flight-link";

/** The WhatsApp button "לאתר חברת התעופה": opens the check-in page of the order's airline */
export const dynamic = "force-dynamic";

export async function GET(_: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const o = await flightByCode((await params).code);
  const url = (o?.flight && checkinUrl(o.flight)) || o?.portal || "https://skisharebook.com/my";
  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer"); // the order code isn't passed on to the airline
  return res;
}
