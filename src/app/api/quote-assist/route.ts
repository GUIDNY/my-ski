import { NextRequest, NextResponse } from "next/server";
import { sellerAccess } from "@/lib/api-auth";

/*
 * AI helper for the quote builder (Idan, 16.12.2026): paste a customer's message (or write what
 * they want in a few words) and get the quote builder's fields back: dates, people, ski pass,
 * equipment, transfer, flights, name and language, plus what is still missing to ask the customer.
 * For admins and sellers. Reads text only; nothing is saved or sent.
 */
export const maxDuration = 60;

const GEMINI = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;

const iso = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const bool = (v: unknown) => (typeof v === "boolean" ? v : null);

export async function POST(req: NextRequest) {
  const access = await sellerAccess(req);
  if (access instanceof NextResponse) return access;
  if (!process.env.GEMINI_API_KEY) return NextResponse.json({ ok: false, error: "AI is not configured" }, { status: 500 });
  const b = await req.json().catch(() => ({}));
  const text = String(b.text ?? "").trim().slice(0, 6000);
  if (text.length < 3) return NextResponse.json({ ok: false, error: "empty" }, { status: 400 });

  const today = new Date().toISOString().slice(0, 10);
  const prompt = `Today is ${today}. You help a salesperson at SkiShare, a company selling ski holidays in Val Thorens, France (apartments, ski pass, airport transfer, ski equipment, direct flights from Tel Aviv to Geneva or Lyon). Below is a customer's message (Hebrew, English or French), or the salesperson's short note on what the customer wants. Read it and return ONLY valid JSON:
{
 "checkin": "YYYY-MM-DD" or null,
 "checkout": "YYYY-MM-DD" or null,
 "datesGuessed": true if you had to pick dates from a vague description, else false,
 "guests": number or null,
 "skipass": true/false/null (true unless they say they don't ski or don't want a pass),
 "threeValleys": true/false/null (true if they mention 3 Vallées / שלושת העמקים, false if only Val Thorens),
 "skiDays": number or null (only if they say how many ski days),
 "equipment": true/false/null (false if they have their own equipment or say no),
 "transfer": true/false/null (false if they say they rent a car or arrange it themselves),
 "flights": true/false/null (false if they already have flights or will book them; true if they ask for flights),
 "airport": "GVA" or "LYS" or null,
 "clientName": string or null,
 "lang": "he" or "en" (en if the message is not in Hebrew),
 "summary": one short Hebrew sentence: what the customer wants,
 "missing": array of short Hebrew questions to ask the customer about what is still unknown and matters for the price (dates, number of people, ages of children, flights...), at most 3,
 "notes": array of short Hebrew notes about special wishes (budget, no Saturday travel, ski-in/ski-out, spa, separate beds, kosher...), at most 4
}
Dates: Hebrew style is day.month ("17-21.1" is 17 to 21 January). If no year, take the next time those dates come after today. If only a vague period is given ("a week in mid January"), pick 7 nights Saturday to Saturday that fit and set datesGuessed true. If the check-out is not given but the number of nights is, compute it.

The message:
"""
${text}
"""`;

  try {
    const res = await fetch(GEMINI("gemini-2.5-flash"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.1, thinkingConfig: { thinkingBudget: 0 } },
      }),
      signal: AbortSignal.timeout(45_000),
    });
    const j = await res.json().catch(() => null);
    const raw = String(j?.candidates?.[0]?.content?.parts?.[0]?.text ?? "").replace(/```json|```/g, "").trim();
    let p: Record<string, unknown> = {};
    try { p = JSON.parse(raw); } catch { return NextResponse.json({ ok: false, error: "לא הצלחתי להבין את ההודעה, נסה לנסח אחרת" }, { status: 502 }); }
    let checkin = iso(p.checkin), checkout = iso(p.checkout);
    if (checkin && checkout && checkout <= checkin) checkout = null;
    if (checkin && checkin < today) checkin = checkout = null;
    const guests = Number(p.guests);
    const strs = (v: unknown, n: number) => (Array.isArray(v) ? v.filter(x => typeof x === "string" && x.trim()).slice(0, n) as string[] : []);
    return NextResponse.json({
      ok: true,
      checkin, checkout,
      datesGuessed: p.datesGuessed === true,
      guests: guests > 0 && guests <= 40 ? Math.round(guests) : null,
      skipass: bool(p.skipass), threeValleys: bool(p.threeValleys),
      skiDays: Number(p.skiDays) > 0 && Number(p.skiDays) <= 8 ? Math.round(Number(p.skiDays)) : null,
      equipment: bool(p.equipment), transfer: bool(p.transfer), flights: bool(p.flights),
      airport: p.airport === "GVA" || p.airport === "LYS" ? p.airport : null,
      clientName: typeof p.clientName === "string" && p.clientName.trim() ? p.clientName.trim().slice(0, 60) : null,
      lang: p.lang === "en" ? "en" : "he",
      summary: typeof p.summary === "string" ? p.summary.slice(0, 300) : "",
      missing: strs(p.missing, 3),
      notes: strs(p.notes, 4),
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "AI did not answer" }, { status: 504 });
  }
}
