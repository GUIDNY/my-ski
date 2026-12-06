import { createServerClient } from "@/lib/supabase-server";
import { issueReceipt, saveDraftInMorning, PAY_METHODS, type ReceiptDraft } from "@/lib/morning";
import { receiptDraftFromOrder } from "@/lib/receipt-build";

/*
 * Receipts from Idan's Telegram bot (n8n "חופשת סקי - טלגרם בוט הצעת מחיר").
 * He writes "קבלה", then a name, a sentence or a screenshot of the payment.
 * This reads it (Gemini), finds the order, asks only for what is missing, and
 * ends with two buttons: a draft in morning, or a real receipt.
 *
 * The server keeps nothing between messages: n8n sends the `state` back each
 * time. A real receipt is issued only on the "rc:i" button, and only while the
 * state says the summary was shown (step "ready").
 */

export type BotState = {
  name?: string; amount?: number; currency?: "ILS" | "EUR"; method?: string;
  orderId?: string; orderLabel?: string; noOrder?: boolean;
  candidates?: { id: string; label: string; customers?: string }[];
  step?: "ready";
};
export type BotIn = { text?: string; button?: string; image?: { base64: string; mime: string }; state?: BotState | null };
export type BotOut = { text: string; buttons?: { t: string; c: string }[]; state: BotState | null };

type OrderRow = Record<string, unknown> & { id: string; code?: string | null; customer_name?: string | null; apartment_name?: string | null; checkin?: string | null; checkout?: string | null; status?: string | null };

const dm = (d: string | null | undefined) => d ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "";
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const orderLabel = (o: OrderRow) => `${String(o.customer_name || "לקוח/ה").split(",")[0].trim()} · ${String(o.apartment_name || "").slice(0, 28)} · ${dm(o.checkin)}–${dm(o.checkout)} · ${o.code}`;
const methodLabel = (k?: string) => PAY_METHODS.find(m => m.key === k)?.label || "";
const money = (s: BotState) => `${s.currency === "EUR" ? "€" : "₪"}${Number(s.amount).toLocaleString("en-US")}`;

/** A currency counts only when it is written: the model likes to guess shekels. A screenshot may show it instead. */
function saidCurrency(input: BotIn): "ILS" | "EUR" | undefined {
  const t = String(input.text || "");
  if (/₪|שקל|ש"ח|ש״ח|\bשח\b|\bnis\b|\bils\b/i.test(t)) return "ILS";
  if (/€|יורו|אירו|\beur(o|os)?\b/i.test(t)) return "EUR";
  return undefined;
}
/** "יובל" on the order of "יובל דיין, אריאל לזימי" becomes "יובל דיין". */
function fullName(name: string, customers: unknown): string {
  const hit = String(customers || "").split(",").map(x => x.trim()).find(x => x && x !== name && x.split(/\s+/).includes(name));
  return hit || name;
}

/** What the message (and the screenshot) says, as fields. Unknown = null. */
async function read(input: BotIn, s: BotState): Promise<{ name?: string; amount?: number; currency?: "ILS" | "EUR"; method?: string; orderCode?: string; noOrder?: boolean; pick?: number }> {
  if (!process.env.GEMINI_API_KEY) return {};
  const prompt = `אתה קורא הודעה של בעל עסק שרוצה להפיק קבלה ללקוח ששילם. ההודעה יכולה להיות שם, משפט חופשי, או צילום מסך של העברה/ביט/אישור תשלום.
מה שכבר ידוע: ${JSON.stringify({ name: s.name ?? null, amount: s.amount ?? null, currency: s.currency ?? null, method: s.method ?? null })}
${s.candidates?.length ? `הוצגה לו רשימת הזמנות ממוספרת 1 עד ${s.candidates.length}. אם הוא ענה במספר כזה, החזר אותו ב-pick.` : ""}
החזר JSON בלבד עם השדות (null אם לא כתוב במפורש, לא לנחש):
- name: השם שעל הקבלה, כלומר מי ששילם (בצילום העברה: שם המעביר, לא המקבל)
- amount: מספר בלבד
- currency: "ILS" לשקלים, "EUR" ליורו
- method: אחד מ: "card_link" (לינק תשלום / PayPlus), "card" (אשראי אחר), "transfer" (העברה בנקאית), "bit" (ביט, פייבוקס או אפליקציית תשלום), "cash" (מזומן), "cheque" (צ'ק), "other"
- orderCode: קוד הזמנה של 6 תווים באנגלית ומספרים, אם נכתב
- noOrder: true רק אם הוא כתב שאין הזמנה או "בלי הזמנה"
- pick: מספר מהרשימה, אם ענה במספר
ההודעה: ${JSON.stringify(input.text || "")}`;
  const parts: unknown[] = [{ text: prompt }];
  if (input.image?.base64) parts.push({ inline_data: { mime_type: input.image.mime || "image/jpeg", data: input.image.base64 } });
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
      signal: AbortSignal.timeout(40_000),
    });
    const j = await r.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const raw = JSON.parse(j.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "{}") as Record<string, unknown>;
    const amount = Number(String(raw.amount ?? "").replace(/,/g, ""));
    return {
      name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 80) : undefined,
      amount: amount > 0 && amount < 500_000 ? Math.round(amount * 100) / 100 : undefined,
      currency: saidCurrency(input) ?? (input.image && (raw.currency === "ILS" || raw.currency === "EUR") ? raw.currency : undefined),
      method: PAY_METHODS.some(m => m.key === raw.method) ? String(raw.method) : undefined,
      orderCode: typeof raw.orderCode === "string" && /^[a-z0-9]{5,8}$/i.test(raw.orderCode.trim()) ? raw.orderCode.trim().toLowerCase() : undefined,
      noOrder: raw.noOrder === true,
      pick: Number.isInteger(raw.pick) ? Number(raw.pick) : undefined,
    };
  } catch {
    return {};
  }
}

/** Orders whose customer name shares a word with the payer's name, best match first. */
async function findOrders(name: string): Promise<OrderRow[]> {
  const words = name.split(/[\s,]+/).map(w => w.trim()).filter(w => w.length >= 2).slice(0, 4);
  if (!words.length) return [];
  const db = createServerClient();
  const { data } = await db.from("orders").select("*").in("status", ["approved", "hold"])
    .or(words.map(w => `customer_name.ilike.%${w.replace(/[%,()]/g, "")}%`).join(","))
    .order("checkin", { ascending: false }).limit(40);
  const rows = (data || []) as OrderRow[];
  const score = (o: OrderRow) => words.filter(w => String(o.customer_name || "").includes(w)).length;
  return rows.sort((a, b) => score(b) - score(a)).filter((o, _, all) => score(o) === score(all[0])).slice(0, 5);
}

const CANCEL: BotOut = { text: "בוטל. לא נוצרה קבלה.", state: null };

export async function receiptBot(input: BotIn): Promise<BotOut> {
  const s: BotState = { ...(input.state || {}) };
  const btn = String(input.button || "");
  const db = createServerClient();

  if (btn === "rc:x" || /^(ביטול|בטל|cancel)$/i.test(String(input.text || "").trim())) return CANCEL;

  // ── the two final buttons ──
  if (btn === "rc:d" || btn === "rc:i") {
    if (s.step !== "ready" || !s.name || !(Number(s.amount) > 0) || !s.currency || !s.method) return { text: "הקבלה הזאת כבר לא פתוחה. כתוב <b>קבלה</b> כדי להתחיל חדשה.", state: null };
    let order: OrderRow | null = null;
    if (s.orderId) order = ((await db.from("orders").select("*").eq("id", s.orderId).single()).data as OrderRow | null) ?? null;
    const over = { clientName: s.name, amount: s.amount, currency: s.currency, payMethod: s.method };
    const draft: ReceiptDraft = order
      ? receiptDraftFromOrder(order, over)
      : { clientName: s.name, amount: Number(s.amount), currency: s.currency, payMethod: s.method, description: "חופשת סקי בוואל טורנס", remarks: "skisharebook.com" };
    try {
      if (btn === "rc:d") {
        const { url } = await saveDraftInMorning(draft);
        return { text: `נשמרה <b>טיוטה</b> במורנינג על שם ${esc(s.name)}, ${money(s)}.\nזו לא קבלה, אין לה מספר ושום דבר לא נשלח ללקוח.\n${esc(url)}`, state: null };
      }
      const receipt = await issueReceipt(draft);
      if (order) {
        const ops = (order.ops as Record<string, unknown>) || {};
        type Row = { name?: string; amount?: string; currency?: string; method?: string; receipt?: unknown };
        const rows: Row[] = Array.isArray(ops.x_payments) ? [...(ops.x_payments as Row[])] : [];
        const rec = { ...receipt, at: new Date().toISOString() };
        const row = { name: draft.clientName, amount: String(draft.amount), currency: draft.currency, method: draft.payMethod, receipt: rec };
        const idx = rows.findIndex(r => !r.receipt && String(r.name || "") === draft.clientName);
        if (idx >= 0) rows[idx] = { ...rows[idx], ...row }; else rows.push(row);
        await db.from("orders").update({ ops: { ...ops, x_payments: rows } }).eq("id", order.id);
      }
      return { text: `הופקה קבלה${receipt.number ? ` מספר <b>${esc(receipt.number)}</b>` : ""} על שם ${esc(s.name)}, ${money(s)}.${order ? `\nנרשמה על ההזמנה ${esc(order.code)}.` : ""}\nלא נשלח ללקוח שום מייל.${receipt.url ? `\n${esc(receipt.url)}` : ""}`, state: null };
    } catch (e) {
      return { text: `מורנינג החזיר שגיאה, לא נוצר כלום: ${esc(e instanceof Error ? e.message : "שגיאה")}\nאפשר ללחוץ שוב או לכתוב ביטול.`, buttons: FINAL, state: s };
    }
  }

  // ── a new message: read it and fill what it gives ──
  s.step = undefined;
  if (btn === "rc:n") { s.noOrder = true; s.candidates = undefined; }
  else if (input.text || input.image) {
    const got = await read(input, s);
    if (got.name) { if (got.name !== s.name && !s.orderId) s.candidates = undefined; s.name = got.name; }
    if (got.amount) s.amount = got.amount;
    if (got.currency) s.currency = got.currency;
    if (got.method) s.method = got.method;
    if (got.noOrder) { s.noOrder = true; s.candidates = undefined; }
    if (got.pick && s.candidates?.[got.pick - 1]) { const c = s.candidates[got.pick - 1]; s.orderId = c.id; s.orderLabel = c.label; s.candidates = undefined; s.noOrder = false; if (s.name) s.name = fullName(s.name, c.customers); }
    if (got.orderCode && !s.orderId) {
      const { data } = await db.from("orders").select("*").eq("code", got.orderCode).maybeSingle();
      if (data) { const o = data as OrderRow; s.orderId = o.id; s.orderLabel = orderLabel(o); s.candidates = undefined; s.noOrder = false; if (!s.name) s.name = String(o.customer_name || "").split(",")[0].trim() || undefined; }
      else return { text: `לא מצאתי הזמנה עם הקוד <b>${esc(got.orderCode)}</b>. שלח קוד אחר, או לחץ "בלי הזמנה".`, buttons: NO_ORDER, state: s };
    }
  }

  // ── ask for what is still missing, one thing at a time ──
  if (!s.name) return { text: "על שם מי הקבלה? אפשר לכתוב שם, משפט, או לשלוח צילום מסך של התשלום.", state: s };
  if (!s.orderId && !s.noOrder) {
    if (!s.candidates) {
      const found = await findOrders(s.name);
      if (found.length === 1) { s.orderId = found[0].id; s.orderLabel = orderLabel(found[0]); s.name = fullName(s.name, found[0].customer_name); }
      else if (found.length > 1) s.candidates = found.map(o => ({ id: o.id, label: orderLabel(o), customers: String(o.customer_name || "").slice(0, 200) }));
      else return { text: `לא מצאתי הזמנה על השם <b>${esc(s.name)}</b>.\nשלח קוד הזמנה, או לחץ "בלי הזמנה" לקבלה שלא קשורה להזמנה.`, buttons: NO_ORDER, state: s };
    }
    if (s.candidates) return { text: `מצאתי כמה הזמנות על השם <b>${esc(s.name)}</b>. לאיזו הקבלה? ענה במספר:\n${s.candidates.map((c, i) => `${i + 1}. ${esc(c.label)}`).join("\n")}`, buttons: NO_ORDER, state: s };
  }
  if (!(Number(s.amount) > 0)) return { text: `${s.orderLabel ? `ההזמנה: ${esc(s.orderLabel)}\n` : ""}כמה הוא שילם? למשל: <b>1500 שקל</b> או <b>400 יורו</b>.`, state: s };
  if (!s.currency) return { text: `${Number(s.amount).toLocaleString("en-US")} בשקלים או ביורו?`, buttons: [{ t: "₪ שקלים", c: "rc:cur:ILS" }, { t: "€ יורו", c: "rc:cur:EUR" }], state: s };
  if (!s.method) return { text: "איך הוא שילם? כתוב אחד: <b>ביט</b>, <b>העברה</b>, <b>מזומן</b>, <b>אשראי</b>, <b>לינק תשלום</b> או <b>צ'ק</b>.", state: s };

  s.step = "ready";
  return {
    text: `<b>קבלה, לבדוק לפני שמאשרים</b>\nעל שם: <b>${esc(s.name)}</b>\nסכום: <b>${money(s)}</b>\nאמצעי תשלום: ${esc(methodLabel(s.method))}\n${s.orderId ? `הזמנה: ${esc(s.orderLabel)}` : "בלי הזמנה"}\n\nטיוטה נשמרת במורנינג בלי מספר. "להפיק קבלה" יוצר מסמך רשמי עם מספר.\nלתיקון פשוט כתוב מה לשנות. לביטול כתוב ביטול.`,
    buttons: FINAL, state: s,
  };
}

const FINAL = [{ t: "טיוטה", c: "rc:d" }, { t: "להפיק קבלה", c: "rc:i" }];
const NO_ORDER = [{ t: "בלי הזמנה", c: "rc:n" }, { t: "ביטול", c: "rc:x" }];

/** Currency buttons arrive as "rc:cur:ILS" / "rc:cur:EUR". */
export function applyCurrencyButton(input: BotIn): BotIn {
  const m = /^rc:cur:(ILS|EUR)$/.exec(String(input.button || ""));
  if (!m) return input;
  return { ...input, button: "", state: { ...(input.state || {}), currency: m[1] as "ILS" | "EUR" } };
}
