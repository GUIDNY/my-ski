import { createServerClient } from "@/lib/supabase-server";
import { issueReceipt, saveDraftInMorning, PAY_METHODS, type ReceiptDraft } from "@/lib/morning";
import { receiptDraftFromOrder } from "@/lib/receipt-build";
import { expenseBot, expenseList, type ExpenseState } from "@/lib/expense-bot";

/*
 * Receipts from Idan's Telegram bot (n8n "חופשת סקי - טלגרם בוט הצעת מחיר").
 * He writes "קבלה", then a name, a sentence or a screenshot of the payment.
 * "קבלה" alone opens a guided flow with buttons: site order or regular, what
 * it is for, the name, the amount, how it was paid. A sentence or a screenshot
 * is still read (Gemini) at any point, and only what is missing is asked.
 * It ends with a draft in morning, or a real receipt.
 * Keyboards have 2, 4 or 6 buttons only: n8n sends fixed layouts.
 * The same step also records business expenses ("הוצאה"): see expense-bot.ts.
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
  kind?: "site" | "reg" | "exp";
  ex?: ExpenseState;
  desc?: string;
  ask?: "name" | "desc";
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

const CANCEL: BotOut = { text: "בוטל. לא נשמר כלום.", state: null };
const X = { t: "✖️ ביטול", c: "rc:x" };
const KIND = [{ t: "🌐 קבלה להזמנה מהאתר", c: "rc:k:s" }, { t: "✍️ קבלה רגילה", c: "rc:k:r" }, { t: "💸 הוצאה", c: "rc:k:e" }, X];
const WHAT: Record<string, { t: string; desc: string }> = {
  transfer: { t: "🚐 הסעה", desc: "הסעה לוואל טורנס" },
  full: { t: "🏔 הזמנה מלאה", desc: "חופשת סקי בוואל טורנס" },
  gear: { t: "🎿 ציוד", desc: "השכרת ציוד סקי" },
  extra: { t: "➕ תוספת", desc: "תוספת להזמנה" },
};
const WHAT_KB = [...Object.entries(WHAT).map(([k, v]) => ({ t: v.t, c: `rc:t:${k}` })), { t: "✍️ אחר", c: "rc:t:other" }, X];
const METHOD_KB = [
  { t: "📱 ביט", c: "rc:m:bit" }, { t: "🏦 העברה", c: "rc:m:transfer" },
  { t: "💵 מזומן", c: "rc:m:cash" }, { t: "💳 אשראי", c: "rc:m:card" },
  { t: "🔗 לינק תשלום", c: "rc:m:card_link" }, { t: "🧾 צ'ק", c: "rc:m:cheque" },
];

/** The newest site orders, for the "🇮🇱" menu button and for picking one with a tap. */
async function latestOrders(n: number): Promise<OrderRow[]> {
  const db = createServerClient();
  const { data } = await db.from("orders").select("*").in("status", ["approved", "hold"]).order("created_at", { ascending: false }).limit(n);
  return (data || []) as OrderRow[];
}
const shortLabel = (o: OrderRow) => `${String(o.customer_name || "לקוח/ה").split(",")[0].trim().slice(0, 16)} · ${dm(o.checkin)}`;

export async function receiptBot(input: BotIn): Promise<BotOut> {
  const s: BotState = { ...(input.state || {}) };
  const btn = String(input.button || "");
  const db = createServerClient();

  if (btn === "rc:x" || /^(ביטול|בטל|cancel)$/i.test(String(input.text || "").trim())) return CANCEL;

  // ── menu button: the newest orders from the site (changes nothing) ──
  if (btn === "rc:il") {
    const rows = await latestOrders(8);
    return {
      text: rows.length
        ? `🇮🇱 <b>הזמנות אחרונות מהאתר</b>\n${rows.map(o => `• ${esc(orderLabel(o))}${o.status === "hold" ? " · ממתינה" : ""}`).join("\n")}`
        : "אין עדיין הזמנות מהאתר.",
      state: input.state || null,
    };
  }
  // ── "קבלה" alone, or the menu button: start with the two kinds ──
  const bare = /^(קבלה|קבלות|receipt)[\s:,.]*$/i.test(String(input.text || "").trim());
  if (btn === "rc:start" || (bare && !input.image)) return { text: "🧾 <b>קבלות והוצאות</b>\nמה עושים?", buttons: KIND, state: {} };

  // ── expenses: "הוצאות" lists them, "הוצאה" (or the button) records one ──
  const first = String(input.text || "").trim();
  if (/^הוצאות[\s:,.]*$/.test(first) && !input.image) return expenseList();
  const newExpense = btn === "rc:k:e" || /^(הוצאה|הוצאות|expense)(\s|$|[:,.])/i.test(first);
  if (newExpense) return expenseBot(input, {});
  if (btn.startsWith("rc:e:") || (s.kind === "exp" && !/^rc:(k|t|m|o|n|d|i)/.test(btn))) return expenseBot(input, s);

  // ── the two final buttons ──
  if (btn === "rc:d" || btn === "rc:i") {
    if (s.step !== "ready" || !s.name || !(Number(s.amount) > 0) || !s.currency || !s.method) return { text: "הקבלה הזאת כבר לא פתוחה. כתוב <b>קבלה</b> כדי להתחיל חדשה.", state: null };
    let order: OrderRow | null = null;
    if (s.orderId) order = ((await db.from("orders").select("*").eq("id", s.orderId).single()).data as OrderRow | null) ?? null;
    const over = { clientName: s.name, amount: s.amount, currency: s.currency, payMethod: s.method };
    const draft: ReceiptDraft = order
      ? receiptDraftFromOrder(order, over)
      : { clientName: s.name, amount: Number(s.amount), currency: s.currency, payMethod: s.method, description: s.desc || "חופשת סקי בוואל טורנס", remarks: "skisharebook.com" };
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
  const txt = String(input.text || "").trim();
  const plain = !!txt && !input.image && !/\d/.test(txt) && txt.split(/\s+/).length <= 5;
  let mt: RegExpExecArray | null;
  if (btn === "rc:n") { s.noOrder = true; s.candidates = undefined; }
  else if (btn === "rc:k:s") { s.kind = "site"; s.noOrder = false; }
  else if (btn === "rc:k:r") { s.kind = "reg"; s.noOrder = true; s.candidates = undefined; }
  else if ((mt = /^rc:t:(\w+)$/.exec(btn))) {
    if (WHAT[mt[1]]) { s.desc = WHAT[mt[1]].desc; s.ask = undefined; } else { s.desc = undefined; s.ask = "desc"; }
  }
  else if ((mt = /^rc:m:(\w+)$/.exec(btn))) { if (PAY_METHODS.some(m => m.key === mt![1])) s.method = mt[1]; }
  else if ((mt = /^rc:o:(\d)$/.exec(btn))) {
    const c = s.candidates?.[Number(mt[1])];
    if (c) { s.orderId = c.id; s.orderLabel = c.label; s.name = String(c.customers || "").split(",")[0].trim() || s.name; s.candidates = undefined; s.noOrder = false; }
  }
  else if (btn === "rc:o:x") { s.candidates = undefined; s.ask = "name"; }
  // a short answer to "what is it for" / "which name" is taken as it is, no guessing
  else if (s.ask === "desc" && txt && !input.image) { s.desc = txt.slice(0, 120); s.ask = undefined; }
  else if (s.ask === "name" && plain) { s.name = txt.replace(/^על שם\s+/, "").slice(0, 80); s.ask = undefined; s.candidates = undefined; }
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
  if (s.kind === "reg" && !s.desc) {
    if (s.ask === "desc") return { text: "מה לכתוב בקבלה? כתוב במילים שלך, למשל: <b>סקי פס ליומיים</b>.", state: s };
    return { text: "✍️ <b>קבלה רגילה</b>\nעל מה?", buttons: WHAT_KB, state: s };
  }
  // a site order: the four newest as buttons, or another name
  if (s.kind === "site" && !s.name && !s.orderId && !s.candidates && s.ask !== "name") {
    const rows = await latestOrders(4);
    if (rows.length === 4) {
      s.candidates = rows.map(o => ({ id: o.id, label: orderLabel(o), customers: String(o.customer_name || "").slice(0, 200) }));
      return { text: "🌐 <b>הזמנה מהאתר</b>\nלאיזו הזמנה? אלה 4 האחרונות. להזמנה אחרת לחץ \"שם אחר\".", buttons: [...rows.map((o, i) => ({ t: shortLabel(o), c: `rc:o:${i}` })), { t: "🔎 שם אחר", c: "rc:o:x" }, X], state: s };
    }
  }
  if (!s.name) { s.ask = "name"; return { text: s.kind === "site" ? "על שם מי ההזמנה? כתוב שם או קוד הזמנה." : "מה השם המלא של מי ששילם?\nאפשר גם לשלוח צילום מסך של התשלום.", state: s }; }
  s.ask = undefined;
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
  if (!s.method) return { text: "איך הוא שילם?", buttons: METHOD_KB, state: s };

  s.step = "ready";
  return {
    text: `🧾 <b>לבדוק לפני שמאשרים</b>\n👤 <b>${esc(s.name)}</b>\n💶 <b>${money(s)}</b> · ${esc(methodLabel(s.method))}\n${s.orderId ? `📎 ${esc(s.orderLabel)}` : `📎 ${esc(s.desc || "בלי הזמנה")}`}\n\nטיוטה נשמרת במורנינג בלי מספר. "להפיק קבלה" יוצר מסמך רשמי עם מספר.\nלתיקון פשוט כתוב מה לשנות.`,
    buttons: FINAL, state: s,
  };
}

const FINAL = [{ t: "📝 טיוטה", c: "rc:d" }, { t: "✅ להפיק קבלה", c: "rc:i" }, { t: "↩️ מהתחלה", c: "rc:start" }, { t: "✖️ ביטול", c: "rc:x" }];
const NO_ORDER = [{ t: "בלי הזמנה", c: "rc:n" }, { t: "ביטול", c: "rc:x" }];

/** Currency buttons arrive as "rc:cur:ILS" / "rc:cur:EUR". */
export function applyCurrencyButton(input: BotIn): BotIn {
  const m = /^rc:cur:(ILS|EUR)$/.exec(String(input.button || ""));
  if (!m) return input;
  return { ...input, button: "", state: { ...(input.state || {}), currency: m[1] as "ILS" | "EUR" } };
}
