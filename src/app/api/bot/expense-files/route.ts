import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";

/*
 * For n8n (OHIeUwvjAzfXOHDf), every 10 minutes: the Telegram-bot expenses that have a
 * file and were not yet sent to morning. GET = the list with short-lived file
 * links; POST {ids} = mark them sent. Same key as the receipt bot (RECEIPT_BOT_KEY).
 */
export const dynamic = "force-dynamic";

const CATS: Record<string, string> = { clean: "ניקיון", linen: "מצעים וכביסה", fix: "תיקונים וציוד", rent: "שכירות לבעלים", trip: "טיסות והסעות", other: "אחר" };

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const allowed = (req: NextRequest) => {
  const key = process.env.RECEIPT_BOT_KEY || "";
  return !!key && same(req.headers.get("x-bot-key") || "", key);
};

export async function GET(req: NextRequest) {
  if (!allowed(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = createServerClient();
  const { data, error } = await db.from("expenses")
    .select("id,expense_date,supplier,amount,currency,category,reason,apartment,doc_number,file_path")
    .not("file_path", "is", null).is("morning_sent_at", null)
    .order("created_at", { ascending: true }).limit(30);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const items = [];
  for (const r of data ?? []) {
    const { data: link } = await db.storage.from("expenses").createSignedUrl(String(r.file_path), 3600);
    if (!link?.signedUrl) continue;
    const ext = String(r.file_path).split(".").pop() || "pdf";
    items.push({
      id: r.id, url: link.signedUrl, name: `expense-${String(r.expense_date || "").slice(0, 10)}.${ext}`,
      subject: [r.supplier || "הוצאה", r.amount, r.currency].filter(Boolean).join(" "),
      note: ["הוצאה מבוט הטלגרם", CATS[String(r.category)] || "", r.reason, r.apartment || "כללי לעסק", r.doc_number ? `מסמך ${r.doc_number}` : ""].filter(Boolean).join(" · "),
    });
  }
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  if (!allowed(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json().catch(() => ({})) as { ids?: unknown };
  const ids = Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === "string").slice(0, 30) : [];
  if (!ids.length) return NextResponse.json({ ok: true, marked: 0 });
  const { error, count } = await createServerClient().from("expenses")
    .update({ morning_sent_at: new Date().toISOString() }, { count: "exact" }).in("id", ids).is("morning_sent_at", null);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, marked: count ?? 0 });
}
