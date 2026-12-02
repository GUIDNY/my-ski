import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { createServerClient } from "@/lib/supabase-server";

/*
 * A special price for one site quote (/q/<id>), set by an admin from the seller corner:
 * POST { id, adjust } — adjust is in EUR on the apartment's price (minus = a discount).
 * The quote page, its PDF and its payment all read it from the row (lib/site-proposal).
 */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const b = await req.json().catch(() => ({}));
  const id = String(b.id ?? "");
  const adjust = Math.round(Number(b.adjust));
  if (!/^[a-z0-9]{4,12}$/i.test(id) || !Number.isFinite(adjust) || Math.abs(adjust) > 20000) return NextResponse.json({ ok: false, error: "bad input" }, { status: 400 });
  const { data, error } = await createServerClient().from("quotes").update({ price_adjust: adjust }).eq("id", id).select("id").maybeSingle();
  if (error || !data) return NextResponse.json({ ok: false, error: error?.message ?? "not found" }, { status: error ? 500 : 404 });
  return NextResponse.json({ ok: true, adjust });
}
