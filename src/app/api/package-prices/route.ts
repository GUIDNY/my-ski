import { NextResponse } from "next/server";
import { loadPackageWeeks } from "@/lib/package-prices-server";

/** the package price per person of every open Saturday (the "build a package" block refreshes from here) */
export async function GET() {
  const data = await loadPackageWeeks().catch(() => null);
  if (!data) return NextResponse.json({ ok: false }, { status: 502 });
  return NextResponse.json({ ok: true, ...data }, {
    // one answer an hour for everyone, from the CDN
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=600" },
  });
}
