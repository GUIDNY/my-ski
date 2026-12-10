import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";

/*
 * GET /api/bot/arrivals?date=YYYY-MM-DD — for the daily 10:00 WhatsApp to Idan and Roy (n8n):
 * our site customers who arrive that day, on our own AND agency apartments (agency units are
 * not in Hostex, so the cleaning summary never shows them). One short line each: who, where,
 * how many, flight and landing, and what they ordered (transfer, ski pass, equipment).
 * Closed unless RECEIPT_BOT_KEY is set and the caller sends it (customer names and phones).
 */
export const dynamic = "force-dynamic";

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const AIRLINE: Record<string, string> = { elal: "אל על", israir: "ישראייר", arkia: "ארקיע", transavia: "טרנסאוויה", easyjet: "איזיג׳ט", wizz: "וויז", bluebird: "בלובירד" };
const AIRPORT: Record<string, string> = { LYS: "בליון", GVA: "בז׳נבה" };

type Leg = { no?: string; date?: string; time?: string; arr?: string; airport?: string };
type Pass = { bought?: boolean; area?: string };
type Row = {
  code: string; status: string; customer_name: string | null; customer_phone: string | null;
  apartment_id: string | null; apartment_name: string | null; extra_apartment_name: string | null;
  checkin: string; guests: number | null; group_id: string | null;
  transfer: boolean | null; transfer_details: string | null; ski_pass: boolean | null; equipment: boolean | null;
  ops: Record<string, unknown> | null;
};

/** "2 חדרים — … — LB710" → "LB710 (La Cime)"; our own names stay */
const aptLabel = (name: string | null, agency: boolean) => {
  const n = String(name || "").trim();
  if (!agency) return n;
  const code = n.split("—").map(s => s.trim()).filter(Boolean).pop() || n;
  return `${code.slice(0, 30)} (דירת סוכנות La Cime)`;
};

export async function GET(req: NextRequest) {
  const key = process.env.RECEIPT_BOT_KEY || "";
  if (!key || !same(req.headers.get("x-bot-key") || "", key)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const date = req.nextUrl.searchParams.get("date") || "";
  if (!ISO.test(date)) return NextResponse.json({ error: "date must be YYYY-MM-DD" }, { status: 400 });

  const db = createServerClient();
  // checkin is stored as Israel midnight, so look at the whole Israel day around it
  const from = new Date(Date.parse(date + "T00:00:00Z") - 12 * 3600e3).toISOString();
  const to = new Date(Date.parse(date + "T00:00:00Z") + 12 * 3600e3).toISOString();
  const [{ data, error }, { data: agency }] = await Promise.all([
    db.from("orders")
      .select("code,status,customer_name,customer_phone,apartment_id,apartment_name,extra_apartment_name,checkin,guests,group_id,transfer,transfer_details,ski_pass,equipment,ops")
      .in("status", ["approved", "hold"]).gte("checkin", from).lt("checkin", to),
    db.from("apartments").select("id").eq("source", "la_cime"),
  ]);
  if (error) return NextResponse.json({ error: "lookup failed" }, { status: 503 });
  const agencyIds = new Set((agency ?? []).map(a => a.id));

  // friends who each paid their share are one booking
  const seen = new Set<string>();
  const customers = ((data ?? []) as Row[]).filter(o => {
    const k = o.group_id || o.code;
    if (seen.has(k)) return false;
    seen.add(k); return true;
  }).map(o => {
    const ops = o.ops || {};
    const f = (ops.x_flight && typeof ops.x_flight === "object" ? ops.x_flight : {}) as { airline?: string; out?: Leg };
    const out = f.out || {};
    const land = out.arr ? `נוחתים ${AIRPORT[out.airport || ""] || out.airport || ""} ${out.arr}`.replace(/\s+/g, " ").trim() : "";
    const flight = [[AIRLINE[f.airline || ""] || f.airline || "", out.no || ""].filter(Boolean).join(" "), land].filter(Boolean).join(", ");
    const landing = flight || (o.transfer_details ? String(o.transfer_details).split("|")[0].replace(/^הגעה:\s*\S+\s*·?\s*/, "").trim() : "");
    const passes = Array.isArray(ops.x_passes) ? ops.x_passes as Pass[] : [];
    const pass = !o.ski_pass ? "" : passes.length
      ? `סקי פס (נקנו ${passes.filter(p => p.bought).length} מתוך ${passes.length})`
      : `סקי פס ${ops.x_pass3v ? "3 עמקים" : "ואל טורנס"}`;
    const wants = [o.transfer ? "הסעה" : "", pass, o.equipment ? "ציוד" : ""].filter(Boolean).join(", ");
    const apt = aptLabel(o.apartment_name, !!o.apartment_id && agencyIds.has(o.apartment_id)) + (o.extra_apartment_name ? ` + ${aptLabel(o.extra_apartment_name, false)}` : "");
    return {
      code: o.code,
      name: String(o.customer_name || "").split(/[,+]/)[0].trim().slice(0, 40),
      more: Math.max(0, String(o.customer_name || "").split(/[,+]/).filter(s => s.trim()).length - 1),
      phone: String(o.customer_phone || "").replace(/[^\d+]/g, ""),
      apartment: apt, guests: o.guests ?? null,
      flight: landing || "לא רשומה", wants: wants || "רק דירה",
      pending: o.status === "hold",
    };
  });
  return NextResponse.json({ date, customers }, { headers: { "Cache-Control": "no-store" } });
}
