import { NextRequest, NextResponse } from "next/server";
import { sellerAccess } from "@/lib/api-auth";
import { N8N_UA } from "@/lib/airbnb-calendar";

/*
 * The group quote builder for the sellers (same as /api/admin/quote-builder): free apartments
 * with our sale price, and a quote built from the ones picked. Goes to the same n8n quote engine
 * as the bots. The quote is marked with the seller's email (createdBy) so it can be tied to them.
 * Nothing is sent to the customer: the answer is the quote's link.
 */
export const maxDuration = 180;

export async function POST(req: NextRequest) {
  const access = await sellerAccess(req);
  if (access instanceof NextResponse) return access;
  const base = process.env.N8N_SITE_URL;
  if (!base) return NextResponse.json({ ok: false, error: "n8n is not configured" }, { status: 500 });
  const b = await req.json().catch(() => ({}));
  if (b.action !== "options" && b.action !== "create") return NextResponse.json({ ok: false, error: "bad action" }, { status: 400 });
  const create = b.action === "create";
  try {
    const res = await fetch(`${base}/quote`, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json", "User-Agent": N8N_UA },
      body: JSON.stringify({ ...b, createdBy: access.user.email || "" }),
      signal: AbortSignal.timeout(create ? 170_000 : 60_000),
    });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j) return NextResponse.json({ ok: false, error: `n8n answered ${res.status}` }, { status: 502 });
    return NextResponse.json(j);
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "n8n did not answer" }, { status: 504 });
  }
}
