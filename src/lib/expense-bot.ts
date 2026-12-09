import { randomUUID } from "node:crypto";
import { createServerClient } from "@/lib/supabase-server";
import type { BotIn, BotOut, BotState } from "@/lib/receipt-bot";

/*
 * Expenses from Idan's Telegram bot, inside the receipts step.
 * He writes "הוצאה" (or taps the button), then sends a photo or a PDF of the
 * supplier's invoice, or just writes it. Gemini reads what is there, and the
 * bot asks only for what is missing: what kind of expense, what it was for,
 * which apartment, who was paid, how much. It ends with one "save" button.
 * The file goes to the private "expenses" bucket, the row to the `expenses`
 * table. A row with a file is emailed to morning's expense inbox by n8n
 * (OHIeUwvjAzfXOHDf, every 10 minutes) and waits there for approval.
 * A receipt photo Idan sends to WhatsApp 5866 starts this same flow.
 */

export type ExpenseState = {
  sup?: string; date?: string; cat?: string; why?: string; noWhy?: boolean;
  apt?: string; doc?: string; file?: string;
  ask?: "why" | "apt" | "sup";
};

const CATS: Record<string, string> = {
  clean: "🧹 ניקיון",
  linen: "🛏 מצעים וכביסה",
  fix: "🔧 תיקונים וציוד",
  rent: "🏠 שכירות לבעלים",
  trip: "✈️ טיסות והסעות",
  other: "✍️ אחר",
};
const CAT_KB = Object.entries(CATS).map(([k, t]) => ({ t, c: `rc:e:c:${k}` }));
const X = { t: "✖️ ביטול", c: "rc:x" };
const GENERAL = "כללי";

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
const dmy = (d?: string) => d ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}` : "";
const sum = (n: number, cur?: string) => `${cur === "ILS" ? "₪" : "€"}${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf" };

function saidCurrency(text: string): "ILS" | "EUR" | undefined {
  if (/₪|שקל|ש"ח|ש״ח|\bשח\b|\bnis\b|\bils\b/i.test(text)) return "ILS";
  if (/€|יורו|אירו|\beur(o|os)?\b/i.test(text)) return "EUR";
  return undefined;
}

/** Our own apartments (the ones that have expenses), as the bot shows them. */
const APTS = ["דום 113", "דום 302", "דום 311", "דום 707", "נב 93", "נב 148", "נב 154", "נב 163", "אולימפיאדס 726", "אולימפיאדס 606", "גלסייה 35", "ג'וקר 12", "סרק i3"];

type Read = { sup?: string; amount?: number; currency?: "ILS" | "EUR"; date?: string; cat?: string; why?: string; apt?: string; doc?: string };

/** What the message and the invoice say, as fields. Unknown = null. */
async function read(input: BotIn, s: BotState): Promise<Read> {
  if (!process.env.GEMINI_API_KEY) return {};
  const e = s.ex || {};
  const prompt = `אתה קורא הודעה של בעל עסק (השכרת דירות נופש בוואל טורנס) שרושם הוצאה של העסק. ההודעה יכולה להיות צילום או PDF של חשבונית / קבלה מספק, משפט חופשי, או תיקון למה שכבר נרשם.
מה שכבר ידוע: ${JSON.stringify({ supplier: e.sup ?? null, amount: s.amount ?? null, currency: s.currency ?? null, date: e.date ?? null, category: e.cat ?? null, reason: e.why ?? null, apartment: e.apt ?? null })}
החזר JSON בלבד עם השדות (null אם לא כתוב במפורש, לא לנחש):
- supplier: שם הספק, כלומר מי שקיבל את הכסף (בחשבונית: מי שהוציא אותה)
- amount: הסכום הכולל לתשלום כולל מע"מ, מספר בלבד
- currency: "ILS" לשקלים, "EUR" ליורו
- date: תאריך המסמך או התאריך שנכתב, בצורה YYYY-MM-DD (היום ${today()})
- docNumber: מספר החשבונית או הקבלה
- category: אחד מ: "clean" (ניקיון), "linen" (מצעים, מגבות, כביסה), "fix" (תיקונים, תחזוקה, ציוד וריהוט לדירה), "rent" (שכירות או תשלום לבעל דירה), "trip" (טיסות, הסעות, סקי פס או ציוד ללקוח), "other". רק אם ברור מהמסמך או מההודעה.
- reason: במשפט קצר בעברית, על מה ההוצאה (למשל "החלפת מנעול בדלת"). רק אם כתוב או ברור מהמסמך.
- apartment: אם נכתבה דירה, השם המדויק שלה מתוך הרשימה: ${JSON.stringify(APTS)}. אם נכתב שזה כללי לעסק: "${GENERAL}".
ההודעה: ${JSON.stringify(input.text || "")}`;
  const parts: unknown[] = [{ text: prompt }];
  if (input.image?.base64) parts.push({ inline_data: { mime_type: input.image.mime || "image/jpeg", data: input.image.base64 } });
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
      signal: AbortSignal.timeout(45_000),
    });
    const j = await r.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const raw = JSON.parse(j.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "{}") as Record<string, unknown>;
    const str = (v: unknown, n: number) => typeof v === "string" && v.trim() ? v.trim().slice(0, n) : undefined;
    const amount = Number(String(raw.amount ?? "").replace(/,/g, ""));
    const apt = str(raw.apartment, 80);
    const date = str(raw.date, 10);
    return {
      sup: str(raw.supplier, 80),
      amount: amount > 0 && amount < 500_000 ? Math.round(amount * 100) / 100 : undefined,
      // a currency counts when it is written, or when the document itself shows it
      currency: saidCurrency(String(input.text || "")) ?? (input.image && (raw.currency === "ILS" || raw.currency === "EUR") ? raw.currency : undefined),
      date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today() ? date : undefined,
      cat: typeof raw.category === "string" && CATS[raw.category] ? raw.category : undefined,
      why: str(raw.reason, 160),
      apt: apt && (apt === GENERAL || APTS.includes(apt)) ? apt : undefined,
      doc: str(raw.docNumber, 40),
    };
  } catch {
    return {};
  }
}

/** A typed apartment ("113", "נב 154", "i3", "כללי"). One clear match, or nothing. */
function matchApartment(text: string): string | undefined {
  const t = text.trim().toLowerCase();
  if (/^(כללי|לעסק|כל הדירות|general)/.test(t)) return GENERAL;
  if (t.split(/\s+/).length > 4) return undefined;
  const num = /\d{2,3}|i3/.exec(t)?.[0];
  const hits = APTS.filter(a => num ? new RegExp(`(^|\\D)${num}$`).test(a) : a.startsWith(t));
  return hits.length === 1 ? hits[0] : undefined;
}

async function storeFile(image: { base64: string; mime: string }): Promise<string | undefined> {
  const ext = EXT[image.mime];
  if (!ext) return undefined;
  const path = `${today().slice(0, 7)}/${randomUUID()}.${ext}`;
  const { error } = await createServerClient().storage.from("expenses").upload(path, Buffer.from(image.base64, "base64"), { contentType: image.mime, upsert: false });
  return error ? undefined : path;
}

/** "הוצאות": the newest rows and this month's totals. Changes nothing. */
export async function expenseList(): Promise<BotOut> {
  const db = createServerClient();
  const month = today().slice(0, 7);
  const [{ data: last }, { data: inMonth }] = await Promise.all([
    db.from("expenses").select("expense_date,supplier,amount,currency,category,apartment").order("created_at", { ascending: false }).limit(8),
    db.from("expenses").select("amount,currency").gte("expense_date", `${month}-01`),
  ]);
  type Row = { expense_date?: string; supplier?: string; amount?: number; currency?: string; category?: string; apartment?: string };
  const rows = (last || []) as Row[];
  if (!rows.length) return { text: "עוד לא נרשמו הוצאות. כתוב <b>הוצאה</b> כדי לרשום אחת.", state: null };
  const tot: Record<string, number> = {};
  for (const r of (inMonth || []) as Row[]) tot[r.currency || "EUR"] = (tot[r.currency || "EUR"] || 0) + Number(r.amount || 0);
  const totals = Object.entries(tot).map(([c, n]) => sum(n, c)).join(" + ") || "0";
  return {
    text: `💸 <b>הוצאות אחרונות</b>\n${rows.map(r => `• ${dmy(r.expense_date)} · ${esc(r.supplier || "ספק")} · <b>${sum(Number(r.amount), r.currency)}</b> · ${esc((CATS[r.category || ""] || "").replace(/^\S+\s/, ""))}${r.apartment ? ` · ${esc(r.apartment)}` : ""}`).join("\n")}\n\nסך הכול החודש: <b>${totals}</b>`,
    state: null,
  };
}

export async function expenseBot(input: BotIn, s: BotState): Promise<BotOut> {
  const btn = String(input.button || "");
  const txt = String(input.text || "").trim();
  const db = createServerClient();
  s.kind = "exp";
  const e: ExpenseState = s.ex = { ...(s.ex || {}) };
  const wasReady = s.step === "ready";

  // ── the save button ──
  if (btn === "rc:e:s") {
    if (!wasReady || !(Number(s.amount) > 0) || !s.currency || !e.cat || !e.sup) return { text: "ההוצאה הזאת כבר לא פתוחה. כתוב <b>הוצאה</b> כדי להתחיל חדשה.", state: null };
    const { error } = await db.from("expenses").insert({
      expense_date: e.date || today(), supplier: e.sup, amount: s.amount, currency: s.currency,
      category: e.cat, reason: e.why || null, apartment: e.apt && e.apt !== GENERAL ? e.apt : null,
      doc_number: e.doc || null, file_path: e.file || null,
    });
    if (error) return { text: `ההוצאה לא נשמרה: ${esc(error.message)}\nאפשר ללחוץ שוב או לכתוב ביטול.`, buttons: SAVE, state: s };
    const { data: inMonth } = await db.from("expenses").select("amount,currency").gte("expense_date", `${today().slice(0, 7)}-01`);
    const tot: Record<string, number> = {};
    for (const r of (inMonth || []) as { amount?: number; currency?: string }[]) tot[r.currency || "EUR"] = (tot[r.currency || "EUR"] || 0) + Number(r.amount || 0);
    return {
      text: `✅ <b>ההוצאה נשמרה</b>\n${esc(e.sup)} · ${sum(Number(s.amount), s.currency)} · ${esc(CATS[e.cat].replace(/^\S+\s/, ""))}${e.file ? "\n📎 המסמך נשמר איתה, ותוך כ-10 דקות הוא נכנס למורנינג (סקי שר בע״מ) להוצאות לאישור." : "\nבלי מסמך מצורף, אז היא לא נשלחת למורנינג."}\nסך הכול החודש: <b>${Object.entries(tot).map(([c, n]) => sum(n, c)).join(" + ")}</b>\n\nלעוד הוצאה כתוב <b>הוצאה</b>. לרשימה: <b>הוצאות</b>.`,
      state: null,
    };
  }

  // ── a new message or button: fill what it gives ──
  s.step = undefined;
  let mt: RegExpExecArray | null;
  let unread = "";
  if ((mt = /^rc:e:c:(\w+)$/.exec(btn))) { if (CATS[mt[1]]) e.cat = mt[1]; }
  else if (btn === "rc:e:w0") { e.noWhy = true; e.ask = undefined; }
  else if (btn === "rc:e:a0") { e.apt = GENERAL; e.ask = undefined; }
  else if (e.ask === "why" && txt && !input.image) { e.why = txt.slice(0, 160); e.ask = undefined; }
  else if (e.ask === "sup" && txt && !input.image && !/\d{3,}/.test(txt)) { e.sup = txt.slice(0, 80); e.ask = undefined; }
  else if (txt || input.image) {
    const typedApt = e.ask === "apt" && !input.image ? matchApartment(txt) : undefined;
    if (typedApt) { e.apt = typedApt; e.ask = undefined; }
    else {
      if (input.image) {
        const path = await storeFile(input.image);
        if (path) e.file = path; else unread = "לא הצלחתי לשמור את הקובץ (מתאים: תמונה או PDF). ממשיכים בלעדיו.\n";
      }
      const body = txt.replace(/^(הוצאה|הוצאות|expense)[\s:,.-]*/i, "");
      const got = body || input.image ? await read({ ...input, text: body }, s) : {};
      if (got.sup) e.sup = got.sup;
      if (got.amount) s.amount = got.amount;
      if (got.currency) s.currency = got.currency;
      if (got.date) e.date = got.date;
      if (got.cat) e.cat = got.cat;
      if (got.why) e.why = got.why;
      if (got.apt) e.apt = got.apt;
      if (got.doc) e.doc = got.doc;
      if (e.ask === "apt" && !e.apt && !input.image && !Object.values(got).some(Boolean)) unread = `לא זיהיתי דירה בשם <b>${esc(txt.slice(0, 40))}</b>.\n`;
    }
  }

  // ── ask for what is still missing, one thing at a time ──
  const seen = e.file ? "📎 המסמך נשמר.\n" : "";
  if (!e.file && !e.sup && !(Number(s.amount) > 0) && !e.cat)
    return { text: `${unread}💸 <b>הוצאה חדשה</b>\nשלח צילום או PDF של החשבונית או הקבלה.\nאין מסמך? כתוב במשפט, למשל: <b>120 יורו למנעולן, דום 113</b>.`, state: s };
  if (!e.cat) return { text: `${unread}${seen}איזו הוצאה זו?`, buttons: CAT_KB, state: s };
  if (!e.why && !(e.noWhy && e.cat !== "other")) {
    e.ask = "why";
    return e.cat === "other"
      ? { text: `${unread}על מה ההוצאה? כתוב במשפט קצר.`, state: s }
      : { text: `${unread}${esc(CATS[e.cat])}\nעל מה בדיוק? כתוב במשפט קצר, למשל: <b>החלפת מנעול בדלת</b>.`, buttons: [{ t: "⏭ בלי פירוט", c: "rc:e:w0" }, X], state: s };
  }
  if (!e.apt) { e.ask = "apt"; return { text: `${unread}לאיזו דירה? כתוב שם או מספר, למשל <b>113</b> או <b>נב 154</b>.`, buttons: [{ t: "🏢 כללי לעסק", c: "rc:e:a0" }, X], state: s }; }
  if (!e.sup) { e.ask = "sup"; return { text: `${unread}למי שילמת? כתוב את שם הספק.`, state: s }; }
  e.ask = undefined;
  if (!(Number(s.amount) > 0)) return { text: `${unread}כמה שילמת? למשל: <b>120 יורו</b> או <b>450 שקל</b>.`, state: s };
  if (!s.currency) return { text: `${Number(s.amount).toLocaleString("en-US")} בשקלים או ביורו?`, buttons: [{ t: "₪ שקלים", c: "rc:cur:ILS" }, { t: "€ יורו", c: "rc:cur:EUR" }], state: s };

  s.step = "ready";
  return {
    text: `${unread}💸 <b>לבדוק לפני ששומרים</b>\n🏪 <b>${esc(e.sup)}</b>\n💶 <b>${sum(Number(s.amount), s.currency)}</b> · ${dmy(e.date || today())}\n🗂 ${esc(CATS[e.cat].replace(/^\S+\s/, ""))}${e.why && !CATS[e.cat].includes(e.why) ? ` · ${esc(e.why)}` : ""}\n🏠 ${esc(e.apt)}${e.doc ? `\n🔢 מסמך ${esc(e.doc)}` : ""}\n${e.file ? "📎 המסמך מצורף" : "📎 בלי מסמך (אפשר לשלוח עכשיו צילום או PDF)"}\n\nלתיקון פשוט כתוב מה לשנות.`,
    buttons: SAVE, state: s,
  };
}

const SAVE = [{ t: "✅ לשמור הוצאה", c: "rc:e:s" }, X];
