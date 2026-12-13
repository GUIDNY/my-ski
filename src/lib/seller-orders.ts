import type { SupabaseClient } from "@supabase/supabase-js";
import { phoneDigits } from "@/lib/sellers";
import { leadList, phoneOwners, type LeadRow } from "@/lib/seller-leads";
import { readSellerConfig, sellersOf, type SellerConfig } from "@/lib/seller-store";
import { apartmentsForProfit, profitFromData } from "@/lib/proposal-profit";
import { apartmentProfit } from "@/lib/profit";

/*
 * Whose order is it, and how much did we make on it.
 * - owner: only Idan's choice (orders[code].seller: an email, or "" for nobody). The seller whose
 *   lead that phone is (lib/seller-leads) is only a suggestion for him (suggested).
 * - profit: Idan's number when he set one; otherwise the estimate from the order's
 *   proposal (lib/proposal-profit), or from its site quote (the apartment only; a friend's share of a
 *   group quote gets his part: his guests out of the quote's); other orders wait for his number.
 * - share: on OUR apartments the apartment's cut (seller config apartmentCut: a % of the apartment's
 *   price, Idan 10.12.2026), on agency apartments and flights the seller's part of our profit
 *   (lib/sellers.ts). Only for paid orders (approved / hold), never for cancelled or unpaid ones.
 */
export type SellerOrder = {
  code: string; customer: string; phone: string; apartment: string;
  checkin: string | null; checkout: string | null; guests: number; total: number; status: string; createdAt: string;
  owner: string | null; ownerBy: "auto" | "manual" | null;
  profit: number | null; profitBy: "manual" | "proposal" | "quote" | null;
  share: number | null; counts: boolean; proposalId: string | null;
  /** the group booking it's part of (friends who each paid their share): one deal */
  group?: string | null;
  /** the seller the automatic rule would pick (Idan's hint; never counted) */
  suggested: string | null;
};

const PAID = new Set(["approved", "hold"]);

export async function sellerOrders(db: SupabaseClient, cfg?: SellerConfig, leads?: LeadRow[]): Promise<{ orders: SellerOrder[]; cfg: SellerConfig }> {
  const conf = cfg ?? await readSellerConfig(db);
  const owners = phoneOwners(conf, leads ?? await leadList() ?? []);
  const { data: rows } = await db.from("orders")
    .select("code, customer_name, customer_phone, apartment_name, checkin, checkout, guests, total_eur, status, created_at, ops")
    .order("created_at", { ascending: false }).limit(400);
  const list = rows ?? [];

  // the proposals behind the orders: their phone (when the order has none) and their profit
  const pids = [...new Set(list.map(o => (o.ops as Record<string, unknown> | null)?.x_proposal).filter((x): x is string => typeof x === "string"))];
  const props = new Map<string, { phone: string; data: unknown }>();
  if (pids.length) {
    const { data } = await db.from("proposals").select("id, client_phone, data").in("id", pids);
    for (const p of data ?? []) props.set(p.id, { phone: String(p.client_phone || ""), data: p.data });
  }
  // the site quotes behind the orders (/q): the apartment's price, for the profit estimate
  const qids = [...new Set(list.map(o => (o.ops as Record<string, unknown> | null)?.x_quote).filter((x): x is string => typeof x === "string"))];
  const quotes = new Map<string, { apartment_name: string; guests: number; nights: number; apt_total: number; price_adjust: number }>();
  if (qids.length) {
    const { data } = await db.from("quotes").select("id, apartment_name, guests, nights, apt_total, price_adjust").in("id", qids);
    for (const q of data ?? []) quotes.set(q.id, { apartment_name: String(q.apartment_name || ""), guests: Number(q.guests) || 0, nights: Number(q.nights) || 0, apt_total: Number(q.apt_total) || 0, price_adjust: Number(q.price_adjust) || 0 });
  }
  const apts = pids.length || qids.length ? await apartmentsForProfit(db) : [];

  // the cut of one of our apartments, by its name in a label ("לינה — נבס 154 …"); the longest name wins
  const cuts = Object.entries(conf.apartmentCut ?? {}).filter(([, c]) => c > 0 && c < 1).sort((a, b) => b[0].length - a[0].length);
  const cutOf = (label: string) => cuts.find(([name]) => label.includes(name))?.[1] ?? null;
  const orders = list.map(o => {
    const ops = (o.ops ?? {}) as Record<string, unknown>;
    const pid = typeof ops.x_proposal === "string" ? ops.x_proposal : null;
    const prop = pid ? props.get(pid) : undefined;
    const phone = phoneDigits(o.customer_phone) || phoneDigits(prop?.phone);
    const ov = conf.orders[o.code] ?? {};
    // Idan can give one order a different cut (e.g. 10% instead of the apartment's 5%): orders[code].cut
    const cutFor = (label: string) => (typeof ov.cut === "number" ? ov.cut : cutOf(label));

    // whose order: only what Idan set (Idan, 2.12.2026: he gives a paid order to its seller himself, from the orders screen).
    // The automatic guess (a lead of his ordered after the conversation) is kept as a hint for Idan only.
    let owner: string | null = null, ownerBy: SellerOrder["ownerBy"] = null, suggested: string | null = null;
    if (typeof ov.seller === "string") { owner = ov.seller || null; ownerBy = "manual"; }
    else {
      const t = phone ? owners.get(phone) : undefined;
      if (t && (!t.since || Date.parse(t.since) <= Date.parse(String(o.created_at)))) suggested = t.seller;
    }

    let profit: number | null = null, profitBy: SellerOrder["profitBy"] = null;
    // [what we sold, our profit on it, the apartment's cut when it is one of ours]
    let parts: { sell: number; profit: number; cut: number | null }[] | null = null;
    if (typeof ov.profit === "number") { profit = ov.profit; profitBy = "manual"; }
    else if (prop) {
      const p = profitFromData(prop.data, apts);
      if (p && p.lines.length) {
        profit = p.totalProfit; profitBy = "proposal";
        parts = p.lines.map(l => ({ sell: l.sell, profit: l.profit ?? 0, cut: l.cost === 0 ? cutFor(l.label) : null }));
      }
    } else if (typeof ops.x_quote === "string" && quotes.has(ops.x_quote)) {
      const q = quotes.get(ops.x_quote)!;
      const source = apts.find(a => a.name === q.apartment_name)?.source ?? null;
      const est = apartmentProfit(q.apartment_name, source, q.apt_total + q.price_adjust, q.nights || 7).profit;
      const part = q.guests > 0 && Number(o.guests) > 0 && Number(o.guests) < q.guests ? Number(o.guests) / q.guests : 1;
      if (est != null) {
        profit = Math.round(est * part); profitBy = "quote";
        parts = [{ sell: (q.apt_total + q.price_adjust) * part, profit: est * part, cut: source === "la_cime" ? null : cutFor(q.apartment_name) }];
      }
    }

    const seller = sellersOf(conf).find(s => s.email === owner);
    const counts = PAID.has(String(o.status));
    return {
      code: o.code, customer: String(o.customer_name || ""), phone, apartment: String(o.apartment_name || ""),
      checkin: o.checkin, checkout: o.checkout, guests: Number(o.guests) || 0, total: Number(o.total_eur) || 0,
      status: String(o.status), createdAt: String(o.created_at),
      owner, ownerBy, profit, profitBy,
      share: !seller || !counts || profit == null ? null
        // Idan's own profit number: his percent of it, as before
        : profitBy === "manual" || !parts ? Math.round(profit * seller.share)
        : Math.round(parts.reduce((t, x) => t + (x.cut != null ? x.sell * x.cut : x.profit * seller.share), 0)),
      counts, proposalId: pid, suggested, group: typeof ops.x_group === "string" ? ops.x_group : null,
    } satisfies SellerOrder;
  });
  return { orders, cfg: conf };
}

export function totals(orders: SellerOrder[]) {
  const mine = orders.filter(o => o.counts);
  return {
    // a group booking is one deal, however many friends paid
    orders: new Set(mine.map(o => o.group || o.code)).size,
    sales: mine.reduce((s, o) => s + o.total, 0),
    profit: mine.reduce((s, o) => s + (o.profit ?? 0), 0),
    share: mine.reduce((s, o) => s + (o.share ?? 0), 0),
    waitingProfit: mine.filter(o => o.profit == null).length,
  };
}
