import { getEurToIls, SELL_MARKUP } from "@/lib/fx";
import { NextRequest, NextResponse } from "next/server";
import { landingUrl } from "@/lib/pay-landing";
import { activeKeys } from "@/lib/payplus-keys";
import { EUR_CARDS } from "@/lib/pay-currency";
import { createServerClient } from "@/lib/supabase-server";

/** A payment page was asked for (or refused): kept in sync_log (job 'pay_open'), so a customer who
 *  stopped at the payment can be seen. No customer details, only the quote or order and the amount. */
async function noteOpen(ok: boolean, detail: Record<string, unknown>) {
  try { await createServerClient().from("sync_log").insert({ job: "pay_open", ok, detail }); } catch { /* never blocks a payment */ }
}

/**
 * Creates a PayPlus hosted payment-page link and returns its URL.
 * Prices are in EUR across the site; when PAYPLUS_CURRENCY=ILS we convert
 * to shekels using the current EUR rate (refreshed every 12h).
 * Secret stays server-side. Env: PAYPLUS_API_KEY, PAYPLUS_SECRET_KEY,
 * PAYPLUS_PAGE_UID, PAYPLUS_BASE_URL, PAYPLUS_CURRENCY, EUR_ILS_MARKUP.
 */
export async function POST(req: NextRequest) {
  const keys = activeKeys();
  const API_KEY = keys?.apiKey;
  const SECRET = keys?.secret;
  const PAGE_UID = keys?.pageUid;
  const BASE = process.env.PAYPLUS_BASE_URL || "https://restapi.payplus.co.il";
  if (!API_KEY || !SECRET) return NextResponse.json({ error: "PayPlus keys missing" }, { status: 500 });
  if (!PAGE_UID) return NextResponse.json({ error: "PAYPLUS_PAGE_UID not set" }, { status: 500 });

  const b = await req.json().catch(() => ({}));
  const amountEur = Number(b.amount);
  if (!amountEur || amountEur <= 0) return NextResponse.json({ error: "invalid amount" }, { status: 400 });

  // currency chosen by the customer (falls back to env default)
  const asked = (b.currency === "EUR" || b.currency === "ILS") ? b.currency : (process.env.PAYPLUS_CURRENCY || "ILS");
  // the terminal has no euro approval yet: a euro payment is charged in shekels (lib/pay-currency)
  const CURRENCY = EUR_CARDS ? asked : "ILS";

  const origin = req.headers.get("origin") || `https://${req.headers.get("host")}`;
  // the English/French site sends lang "en"|"fr": its customers come back to /en/pay/… or /fr/pay/…
  const back = b.lang === "en" || b.lang === "fr" ? `${origin}/${b.lang}` : origin;
  let desc = (b.description as string) || "SkiShare";

  // Convert EUR → ILS at the sell (cash) rate when charging in shekels
  let amount = amountEur;
  // native: the amount is already in the chosen currency (a link Idan asks the bot for, e.g. "₪1,500")
  // (a native euro amount charged in shekels is still converted)
  const native = b.native === true && asked === CURRENCY;
  if (CURRENCY === "ILS" && native) amount = Math.round(amountEur);
  else if (CURRENCY === "ILS") {
    const sell = (await getEurToIls()) * SELL_MARKUP;
    amount = Math.round(amountEur * sell); // whole shekels
    desc = `${desc} (€${amountEur} · שער ${sell.toFixed(3)})`;
  }

  // a customer from abroad (the English/French site, or "foreign card" on a quote): the page in
  // English, no Israeli ID field, no installments (foreign cards don't take them)
  const foreign = b.lang === "en" || b.lang === "fr" || b.foreign === true;
  const payload: Record<string, unknown> = {
    payment_page_uid: PAGE_UID,
    language_code: b.lang === "fr" ? "fr" : foreign ? "en" : "he",
    ...(foreign ? { hide_identification_id: true, hide_payments_field: true } : {}),
    ...(keys?.terminalUid ? { terminal_uid: keys.terminalUid } : {}),
    // 1 = charge now · 2 = approval/J2 (hold, captured manually later)
    // hold: a transfer request only keeps the card (J5); it is charged when the admin approves it
    charge_method: b.hold === true ? 2 : Number(process.env.PAYPLUS_CHARGE_METHOD || "1"),
    amount,
    currency_code: CURRENCY,
    sendEmailApproval: true,
    sendEmailFailure: false,
    refURL_success: `${back}/pay/success${b.order_code ? `?order=${b.order_code}` : ""}`,
    refURL_failure: `${back}/pay/failure`,
    refURL_cancel: `${back}/pay/failure`,
    refURL_callback: `${origin}/api/payplus/callback`,
    more_info: desc,
    // the order on the site, or (no order yet) the quote it came from, "p:<proposal id>": the callback turns it into an order;
    // "t:<transfer id>": a transfer request's card hold (the callback marks the transfer)
    ...(b.order_code ? { more_info_1: String(b.order_code) } : (typeof b.ref === "string" && /^[pt]:[\w-]{6,60}$/.test(b.ref) ? { more_info_1: b.ref } : {})),
    customer: {
      customer_name: b.name || undefined,
      email: b.email || undefined,
      phone: b.phone || undefined,
    },
    items: [{ name: desc, quantity: 1, price: amount }],
  };

  try {
    const res = await fetch(`${BASE}/api/v1.0/PaymentPages/generateLink`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: JSON.stringify({ api_key: API_KEY, secret_key: SECRET }),
      },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    const link = json?.data?.payment_page_link;
    await noteOpen(json?.results?.status === "success" && !!link, {
      ref: payload.more_info_1 ?? null, eur: amountEur, amount, currency: CURRENCY, foreign, hold: b.hold === true, link_only: b.landing === true,
      ...(link ? {} : { why: String(json?.results?.message ?? res.status).slice(0, 120) }),
    });
    if (json?.results?.status === "success" && link) {
      // Return the actual charged amount/currency too — when converting
      // EUR→ILS, `amount` here is the real shekel figure, not the caller's
      // original euro number, so callers can label the link correctly.
      // landing: a link to send as is (the bot): the site's page with the terms checkbox, then PayPlus
      if (b.landing === true) {
        const page = landingUrl(origin, { u: link, a: amount, c: CURRENCY, t: desc.slice(0, 140) });
        return NextResponse.json({ url: page, payplus: link, amount, currency: CURRENCY });
      }
      return NextResponse.json({ url: link, amount, currency: CURRENCY });
    }
    return NextResponse.json({ error: json?.results?.message || "PayPlus error", raw: json }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "request failed" }, { status: 500 });
  }
}
