import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { addExpense, attachExpenseFile, morningConfigured } from "@/lib/morning";
import { getEurToIls } from "@/lib/fx";

/*
 * For n8n (OHIeUwvjAzfXOHDf): a photo or PDF from the WhatsApp group "הוצאות".
 * Idan (9.12): no questions — read the receipt, take the category from the word
 * written with the photo, and save it in morning (סקי שר בע"מ) as an APPROVED expense
 * with the file attached. Any failure before the expense exists returns an error,
 * so n8n falls back to the old way (a draft by email). Key: RECEIPT_BOT_KEY.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

// the בע"מ business's own categories in morning (ids are not secret)
const CLS = {
  flights: { id: "b56dc7ff-8286-4410-9fa2-9d8d691d0035", t: "טיסות" },
  clientFlights: { id: "5805fb5a-944c-4374-a2ae-3b48ccdb76de", t: "טיסות ללקוחות" },
  transfers: { id: "ac8ea251-4375-4911-a341-1ddc49785f9f", t: "הסעות" },
  staff: { id: "55c77889-37d7-47f8-bb2e-fd55cf1d00bd", t: "עובדים" },
  agencyApt: { id: "c43fbf02-565c-4609-b827-528bea283a70", t: "דירת סוכנות" },
  software: { id: "4bfdd513-ae37-4773-a2c2-83b7a18124bb", t: "תוכנות ניהול" },
  other: { id: "1ce0136c-c47a-44a8-9a82-92b576ec5eb9", t: "עלויות אחרות" },
};

/** the word Idan writes with the photo → category. First match wins; none = עלויות אחרות. */
function category(caption: string) {
  const c = caption.toLowerCase();
  if (/טיס.*לקוח|לקוח.*טיס/.test(c)) return CLS.clientFlights;
  if (/טיס|flight/.test(c)) return CLS.flights;
  if (/הסע|העבר|רכבת|אוטובוס|מונית|transfer|taxi|train/.test(c)) return CLS.transfers;
  if (/עובד|צוות|staff/.test(c)) return CLS.staff;
  if (/דיר.*סוכנות|סוכנות/.test(c)) return CLS.agencyApt;
  if (/תוכנ|מנוי|software/.test(c)) return CLS.software;
  return CLS.other;
}

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());

type Read = { supplier?: string; amount?: number; currency?: string; vat?: number; date?: string; number?: string; kind?: string; what?: string };

async function read(b64: string, mime: string): Promise<Read> {
  if (!process.env.GEMINI_API_KEY) return {};
  const prompt = `זו קבלה או חשבונית של הוצאה של העסק. החזר JSON בלבד (null אם לא כתוב):
supplier (מי שהוציא את המסמך), amount (הסכום הכולל ששולם, מספר), currency (קוד ISO בן 3 אותיות כפי שמופיע במסמך: ILS, EUR, CHF...), vat (סכום המע"מ/TVA/MwSt שכתוב במסמך, מספר), date (YYYY-MM-DD, היום ${today()}), number (מספר המסמך), kind ("invoice" חשבונית מס, "invoice_receipt" חשבונית מס קבלה, "receipt" קבלה, "bill" אחר), what (במילים ספורות בעברית, על מה ההוצאה).`;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: b64 } }] }], generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
    signal: AbortSignal.timeout(40_000),
  });
  const j = await r.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const raw = JSON.parse(j.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "{}") as Record<string, unknown>;
  const str = (v: unknown, n: number) => typeof v === "string" && v.trim() ? v.trim().slice(0, n) : undefined;
  const num = (v: unknown) => { const n = Number(String(v ?? "").replace(/,/g, "")); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined; };
  const date = str(raw.date, 10);
  return {
    supplier: str(raw.supplier, 80), amount: num(raw.amount), vat: num(raw.vat),
    currency: str(raw.currency, 3)?.toUpperCase(),
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today() && date >= "2010-01-01" ? date : undefined,
    number: str(raw.number, 40), kind: str(raw.kind, 20), what: str(raw.what, 80),
  };
}

const DOC: Record<string, number> = { invoice: 305, invoice_receipt: 320, receipt: 400, bill: 20 };

export async function POST(req: NextRequest) {
  const key = process.env.RECEIPT_BOT_KEY || "";
  if (!key || !same(req.headers.get("x-bot-key") || "", key)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!morningConfigured()) return NextResponse.json({ error: "morning not configured" }, { status: 503 });
  const b = await req.json().catch(() => ({})) as { b64?: string; mime?: string; caption?: string; sender?: string };
  const mime = String(b.mime || "image/jpeg");
  if (!b.b64 || !/^(image\/|application\/pdf)/.test(mime)) return NextResponse.json({ error: "no file" }, { status: 400 });
  const caption = String(b.caption || "").slice(0, 200);

  const r = await read(b.b64, mime).catch(() => ({} as Read));
  // only what can be saved correctly goes in directly; the rest falls back to a draft
  if (!r.amount || !r.supplier) return NextResponse.json({ error: "could not read amount/supplier" }, { status: 422 });
  if (r.currency !== "ILS" && r.currency !== "EUR") return NextResponse.json({ error: `currency ${r.currency || "unknown"}` }, { status: 422 });
  const rate = r.currency === "EUR" ? await getEurToIls() : 1;
  if (!(rate > 0)) return NextResponse.json({ error: "no rate" }, { status: 503 });
  const cls = category(caption);
  // Israeli VAT only on shekel documents; foreign receipts have none to claim
  const vat = r.currency === "ILS" && r.vat && r.vat < r.amount ? r.vat : 0;

  let id: string;
  try {
    ({ id } = await addExpense({
      supplier: r.supplier, amount: r.amount, currency: r.currency, currencyRate: Math.round(rate * 10000) / 10000, vat,
      date: r.date || today(), number: r.number || "ללא מספר", documentType: DOC[r.kind || ""] || 20,
      classificationId: cls.id, description: r.what || cls.t,
      remarks: ["מקבוצת הוואטסאפ הוצאות", caption].filter(Boolean).join(" · "),
    }));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "morning failed" }, { status: 502 });
  }
  // the expense exists now: never report failure (that would make a duplicate draft)
  let file = "attached";
  try {
    const ext = mime === "application/pdf" ? "pdf" : (mime.split("/")[1] || "jpg");
    await attachExpenseFile(id, { base64: b.b64, mime, name: `receipt-${r.date || today()}.${ext}` });
  } catch (e) {
    file = e instanceof Error ? e.message : "file failed";
    console.error("expense-direct file", id, file);
  }
  return NextResponse.json({ ok: true, id, category: cls.t, supplier: r.supplier, amount: r.amount, currency: r.currency, file });
}
