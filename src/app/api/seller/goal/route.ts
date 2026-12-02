import { NextRequest, NextResponse } from "next/server";
import { sellerAccess } from "@/lib/api-auth";
import { createServerClient } from "@/lib/supabase-server";
import { readSellerConfig, sellersOf, updateSellerConfig } from "@/lib/seller-store";

/*
 * The monthly goal on the seller's home, set by Idan for each seller:
 * paid orders ("deals"), the € bonus he gets when he reaches them, and his share in €.
 * GET  → { goal } (a seller: his own), or every seller's goals (Idan)
 * POST { email, orders?, bonus?, share? }   Idan only (empty = no goal)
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
  if (!access.isAdmin) return NextResponse.json({ ok: false, error: "admins only" }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const db = createServerClient();
  const email = String(b.email || "").toLowerCase();
  if (!sellersOf(await readSellerConfig(db)).some(s => s.email === email)) return NextResponse.json({ ok: false, error: "seller" }, { status: 400 });
  const orders = num(b.orders, 500), share = num(b.share, 1_000_000), bonus = num(b.bonus, 100_000);
  if ([orders, share, bonus].some(Number.isNaN)) return NextResponse.json({ ok: false, error: "number" }, { status: 400 });
  await updateSellerConfig(db, cfg => {
    cfg.goals = cfg.goals ?? {};
    if (!orders && !share) delete cfg.goals[email];
    else cfg.goals[email] = { ...(orders ? { orders } : {}), ...(orders && bonus ? { bonus } : {}), ...(share ? { share } : {}), at: new Date().toISOString() };
  });
  return NextResponse.json({ ok: true });
}
