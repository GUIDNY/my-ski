import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { morningConfigured } from "@/lib/morning";
import { applyCurrencyButton, receiptBot, type BotState } from "@/lib/receipt-bot";

/*
 * The receipts step of Idan's Telegram bot (n8n). One message in, one answer
 * out: { text, buttons?, state }. n8n keeps `state` and sends it back with the
 * next message. Closed unless RECEIPT_BOT_KEY is set and the caller sends it.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function POST(req: NextRequest) {
  const key = process.env.RECEIPT_BOT_KEY || "";
  if (!key || !same(req.headers.get("x-bot-key") || "", key)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!morningConfigured()) return NextResponse.json({ text: "מורנינג לא מוגדר באתר, אי אפשר להפיק קבלות.", state: null });
  const b = await req.json().catch(() => ({})) as { text?: unknown; button?: unknown; image?: { base64?: unknown; mime?: unknown } | null; state?: BotState | null };
  const image = b.image && typeof b.image.base64 === "string" && b.image.base64.length < 8_000_000
    ? { base64: b.image.base64, mime: typeof b.image.mime === "string" ? b.image.mime : "image/jpeg" } : undefined;
  const out = await receiptBot(applyCurrencyButton({
    text: typeof b.text === "string" ? b.text.slice(0, 1500) : "",
    button: typeof b.button === "string" ? b.button.slice(0, 40) : "",
    image,
    state: b.state && typeof b.state === "object" ? b.state : null,
  }));
  return NextResponse.json(out);
}
