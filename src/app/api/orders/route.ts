import { getAirbnbCalendar } from "@/lib/airbnb-calendar";
import { HOSTEX_ONLY, hostexOnlyUnavailable } from "@/lib/airbnb-rules";
import { createServerClient } from "@/lib/supabase-server";
import { couponDiscount, normCode, readCoupons, saveCoupons } from "@/lib/coupons";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { cleanGear } from "@/lib/gear";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const code = (n = 6) => Array.from({ length: n }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");

export async function GET(req: NextRequest) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const db = createServerClient();
  const { data, error } = await db.from("orders").select("*").order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const db = createServerClient();
  const b = await req.json();
  const row = {
    apartment_id:   b.apartment_id || null,
    apartment_name: b.apartment || b.apartment_name || "",
    extra_apartment_id:   b.extra_apartment_id || null,
    extra_apartment_name: b.extra_apartment_name || null,
    area:           b.area || "Val Thorens",
    checkin:        b.checkin || null,
    checkout:       b.checkout || null,
    guests:         Number(b.guests ?? 2),
    nights:         Number(b.nights ?? 1),
    ski_pass:       b.ski_pass === true || b.ski_pass === "true",
    transfer:       b.transfer === true || b.transfer === "true",
    equipment:      b.equipment === true || b.equipment === "true",
    transfer_details: b.transfer_details || null,
    flight:         b.flight === true || b.flight === "true",
    flight_price:   b.flight_price != null ? Number(b.flight_price) : null,
    flight_details: b.flight_details || null,
    cancel:         b.cancel || "none",
    service:        b.service || "human",
    total_eur:      Number(b.grand_total ?? b.total_eur ?? 0),
    group_id:       b.group_id || null,
    share_amount:   b.share_amount != null ? Number(b.share_amount) : null,
    shares_total:   b.shares_total != null ? Number(b.shares_total) : null,
    customer_name:  b.customer_name || "",
    customer_email: (b.customer_email || "").toLowerCase(),
    customer_phone: b.customer_phone || "",
  };
  // a coupon is validated and priced on the server, never trusted from the browser
  let couponUsed: { code: string; discount: number } | null = null;
  if (b.coupon && row.total_eur > 0) {
    const hit = await couponDiscount(db, String(b.coupon), row.total_eur);
    if (hit) {
      couponUsed = { code: hit.coupon.code, discount: hit.discount };
      row.total_eur = Math.max(0, row.total_eur - hit.discount);
      // in a split payment the order IS this payer's share, so the coupon comes off their share
      if (row.share_amount != null) row.share_amount = Math.max(0, row.share_amount - hit.discount);
    }
  }
  // Refuse orders for nights that are already taken (Airbnb/Hostex iCal,
  // other site orders, manual owner blocks). Without this, a direct link to
  // an apartment page let customers pay for dates booked elsewhere — only
  // the search page filtered unavailable apartments out. Shares of the same
  // split-payment group are exempt from each other's blocks. Admin can force.
  if (row.checkin && row.checkout && b.force !== true) {
    const ids = [row.apartment_id, row.extra_apartment_id].filter(Boolean) as string[];
    if (ids.length) {
      const { data: blocks } = await db.from("availability_blocks")
        .select("apartment_id,date,note")
        .in("apartment_id", ids).gte("date", row.checkin).lt("date", row.checkout);
      let groupCodes: string[] = [];
      if (row.group_id) {
        const { data: mates } = await db.from("orders").select("code").eq("group_id", row.group_id);
        groupCodes = (mates ?? []).map(m => m.code);
      }
      const clash = (blocks ?? []).filter(bl => !groupCodes.some(c => (bl.note || "").includes(c)));
      if (clash.length) {
        const dates = Array.from(new Set(clash.map(c => c.date))).sort();
        return NextResponse.json({ error: "dates_unavailable", dates }, { status: 409 });
      }
      // an apartment with no iCal blocks is checked on Hostex's calendar. Not for the next payers
      // of a split payment: there the nights are closed by their own group's first payment
      if (!groupCodes.length && ids.some(id => id in HOSTEX_ONLY)) {
        const closed = hostexOnlyUnavailable(await getAirbnbCalendar(), row.checkin, row.checkout);
        if (ids.some(id => closed.includes(id))) return NextResponse.json({ error: "dates_unavailable", dates: [] }, { status: 409 });
      }
    }
  }

  for (let i = 0; i < 5; i++) {
    const c = code();
    // the English/French site says which language the customer's emails go out in
    const lang = b.lang === "en" || b.lang === "fr" ? b.lang : null;
    // an equipment-only order (/equipment) keeps who rents what in ops.x_gear
    const gear = b.gear ? cleanGear(b.gear) : null;
    const ops = { ...(couponUsed ? { x_coupon: couponUsed } : {}), ...(lang ? { x_lang: lang } : {}), ...(gear ? { x_gear: gear } : {}) };
    const { data, error } = await db.from("orders").insert({ code: c, ...row, ...(Object.keys(ops).length ? { ops } : {}) }).select("code").single();
    if (!error && data) {
      if (couponUsed) { // best-effort usage counter
        try { const all = await readCoupons(db); const i = all.findIndex(x => normCode(x.code) === couponUsed!.code); if (i >= 0) { all[i].uses = (Number(all[i].uses) || 0) + 1; await saveCoupons(db, all); } } catch { /* counter only */ }
      }
      return NextResponse.json({ code: data.code, ...(couponUsed ? { coupon_discount: couponUsed.discount, total_eur: row.total_eur } : {}) }, { status: 201 });
    }
    if (error && !/duplicate|unique/i.test(error.message)) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ error: "could not allocate code" }, { status: 500 });
}
