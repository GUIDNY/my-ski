import { NextRequest, NextResponse } from "next/server";
import { sellerAccess } from "@/lib/api-auth";
import { N8N_UA } from "@/lib/airbnb-calendar";
import { createServerClient } from "@/lib/supabase-server";
import { readSellerConfig, sellersOf } from "@/lib/seller-store";
import { sellerIn } from "@/lib/sellers";
import { AGENCY_MARKUP } from "@/lib/profit";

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
    // the seller's cut on each apartment (Idan 10.12.2026: a % of its price on ours, higher where Airbnb sells it badly;
    // on agency apartments his share of our margin, so he sees his profit there too)
    if (!create && Array.isArray(j.free)) {
      try {
        const db = createServerClient();
        const [cfg, apts] = await Promise.all([readSellerConfig(db), db.from("apartments").select("id, name")]);
        const cuts = cfg.apartmentCut ?? {};
        const share = sellerIn(sellersOf(cfg), access.user.email)?.share ?? 0.25;
        const agencyCut = share * (1 - 1 / AGENCY_MARKUP);
        const nameOf = new Map((apts.data ?? []).map(a => [String(a.id), String(a.name ?? "").trim()]));
        for (const f of j.free as { id?: unknown; name?: unknown; isLaCime?: boolean; cut?: number | null }[]) {
          // agency apartments: his share of our margin on them (sold at cost x AGENCY_MARKUP), as a part of the price
          const c = f.isLaCime ? agencyCut : Number(cuts[nameOf.get(String(f.id)) ?? String(f.name ?? "").trim()]);
          f.cut = c > 0 && c < 1 ? c : null;
        }
      } catch { /* no cut shown, the list still works */ }
    }
    return NextResponse.json(j);
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "n8n did not answer" }, { status: 504 });
  }
}
