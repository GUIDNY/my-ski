import { NextRequest, NextResponse } from "next/server";
import { sellerAccess } from "@/lib/api-auth";
import { createServerClient } from "@/lib/supabase-server";
import { readSellerConfig, sellersOf, updateSellerConfig } from "@/lib/seller-store";

/*
 * The monthly goal on the seller's home: paid orders and/or his share in €.
 * GET  → { goal } (his own), or every seller's goals for Idan
 * POST { orders?, share? }           a seller sets his own (empty = no goal)
 * POST { email, orders?, share? }    Idan sets a seller's goal
 */
export const dynamic = "force-dynamic";

const num = (v: unknown, max: number) => v === null || v === "" || v === undefined ? undefined : Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= max ? Math.round(Number(v)) : NaN;

export async function GET(req: NextRequest) {
  const access = await sellerAccess(req);
  if (access instanceof NextResponse) return access;
  const cfg = await readSellerConfig(createServerClient());
  if (access.isAdmin) return NextResponse.json({ ok: true, goals: cfg.goals ?? {} });
  return NextResponse.json({ ok: true, goal: cfg.goals?.[access.seller!.email] ?? null });
}

export async function POST(req: NextRequest) {
  const access = await sellerAccess(req);
  if (access instanceof NextResponse) return access;
  const b = await req.json().catch(() => ({}));
  const db = createServerClient();
  const email = access.isAdmin && b.email ? String(b.email).toLowerCase() : access.seller?.email ?? "";
  if (!email) return NextResponse.json({ ok: false, error: "seller" }, { status: 400 });
  if (access.isAdmin && !sellersOf(await readSellerConfig(db)).some(s => s.email === email)) return NextResponse.json({ ok: false, error: "seller" }, { status: 400 });
  const orders = num(b.orders, 500), share = num(b.share, 1_000_000);
  if (Number.isNaN(orders) || Number.isNaN(share)) return NextResponse.json({ ok: false, error: "number" }, { status: 400 });
  await updateSellerConfig(db, cfg => {
    cfg.goals = cfg.goals ?? {};
    if (!orders && !share) delete cfg.goals[email];
    else cfg.goals[email] = { ...(orders ? { orders } : {}), ...(share ? { share } : {}), at: new Date().toISOString() };
  });
  return NextResponse.json({ ok: true });
}
