import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { phoneDigits } from "@/lib/sellers";
import { readSellerConfig, sellerData, sellersOf, updateSellerConfig } from "@/lib/seller-store";
import { telegramSend } from "@/lib/telegram";
import { SITE } from "@/lib/site";

/*
 * "לקחתי" in the WhatsApp leads group (Idan 13.12.2026): the WAHA bot on our server ("שמואל") posts each new
 * lead once; the first seller who answers "לקחתי" gets it, here, as if Idan had assigned it in /seller/assign.
 * The seller is found by his WhatsApp number (the sellers table, /seller/assign).
 * Auth: Bearer CRON_SECRET (the WAHA server) or x-claim-key = LEAD_CLAIM_KEY (n8n: "לקחתי" on the 4903 quote alert). Server to server only.
 * POST { action: "ping" }                         → { ok: true }
 * POST { action: "status", leads: [ids] }        → { ok: true, taken: { id: seller name } } (read only)
 * POST { lead, phone, name? }  lead = the lead id (WhatsApp digits / web_… / m_…), phone = who wrote "לקחתי"
 *   → { ok: true, seller: name } | { ok: false, reason: "unknown" (not a seller) | "taken", seller?: name }
 */
export const dynamic = "force-dynamic";

const LEAD = /^(web_[A-Za-z0-9_-]{16,64}|\d{8,15}|m_[a-z0-9]{10})$/;

export async function POST(req: NextRequest) {
  // the WAHA server sends CRON_SECRET; n8n (a seller's "לקחתי" on the 4903 quote alert, 15.12) sends LEAD_CLAIM_KEY (its own key, 15.12)
  const secret = process.env.CRON_SECRET || "", claimKey = process.env.LEAD_CLAIM_KEY || "";
  const okAuth = (!!secret && req.headers.get("authorization") === `Bearer ${secret}`) || (!!claimKey && req.headers.get("x-claim-key") === claimKey);
  if (!okAuth) return NextResponse.json({ ok: false }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (b.action === "ping") return NextResponse.json({ ok: true });
  // "איזה לידים נשארו?" in the group (Idan 16.12.2026): which of these leads already have a seller
  // (by "לקחתי" in the group, on the 4903 alert, or by Idan in /seller/assign). Read only.
  if (b.action === "status") {
    const ids = (Array.isArray(b.leads) ? b.leads : []).map(String).filter((l: string) => LEAD.test(l)).slice(0, 200);
    const cfg = await readSellerConfig(createServerClient());
    const SELLERS = sellersOf(cfg);
    const taken: Record<string, string> = {};
    for (const id of ids) {
      const s = cfg.leads[id]?.seller;
      if (s) taken[id] = SELLERS.find(x => x.email === s)?.name || "מישהו";
    }
    return NextResponse.json({ ok: true, taken });
  }

  const lead = String(b.lead || "");
  const phone = phoneDigits(String(b.phone || ""));
  if (!LEAD.test(lead) || !/^\d{9,15}$/.test(phone)) return NextResponse.json({ ok: false, reason: "bad input" }, { status: 400 });

  const db = createServerClient();
  const cfg = await readSellerConfig(db);
  const SELLERS = sellersOf(cfg);
  const me = SELLERS.find(s => s.phone && s.phone.slice(-9) === phone.slice(-9));
  if (!me) return NextResponse.json({ ok: false, reason: "unknown" });

  // first "לקחתי" wins: a lead already given to another seller (by Idan or by an earlier "לקחתי") stays his
  const cur = cfg.leads[lead];
  const holder = cur?.seller ? SELLERS.find(s => s.email === cur.seller) : undefined;
  if (holder && holder.email !== me.email) return NextResponse.json({ ok: false, reason: "taken", seller: holder.name });

  if (!holder) {
    const leadPhone = /^\d+$/.test(lead) ? lead : phoneDigits(String(b.leadPhone || ""));
    await updateSellerConfig(db, c => { c.leads[lead] = { seller: me.email, phone: leadPhone, at: new Date().toISOString() }; });
    const chat = sellerData(cfg, me.email).telegram;
    if (chat) {
      const who = String(b.name || "").slice(0, 60) || leadPhone || "ליד";
      try { await telegramSend(chat, `📌 הליד שלך (לקחת ב${b.via === "alert" ? "וואטסאפ" : "קבוצה"})\n${who}\n${SITE}/seller/chats?lead=${encodeURIComponent(lead)}`); } catch { /* saved either way */ }
    }
  }
  return NextResponse.json({ ok: true, seller: me.name });
}
