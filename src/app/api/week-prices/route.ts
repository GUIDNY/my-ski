import { NextResponse } from "next/server";
import { loadWeekPrices } from "@/lib/week-prices-server";

/** the cheapest open apartment of every Saturday ahead (the guide's price table refreshes from here); ?own=1 counts our own apartments too */
export async function GET(req: Request) {
  const prices = await loadWeekPrices(new URL(req.url).searchParams.get("own") === "1");
  if (!prices) return NextResponse.json({ ok: false }, { status: 502 });
  return NextResponse.json({ ok: true, ...prices }, {
    // one answer an hour for everyone, from the CDN
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=600" },
  });
}
