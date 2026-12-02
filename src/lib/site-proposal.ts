import { aptPath } from "@/lib/apartment-url";
/*
 * A site quote (apartment + the add-ons picked on the site) as ProposalData,
 * priced on the server from live data with quoteLines(), the same way the
 * quote page prices it. Used by the PDF (/quote/print) and the quote page
 * (/q/<name>/<id>). Only choices come in, never prices.
 */
import { createServerClient } from "@/lib/supabase-server";
import { rulesWithAirbnb } from "@/lib/airbnb-calendar";
import { decodeExtras } from "@/lib/quote-extras";
import { byCode, transferOptions } from "@/lib/transfer-options";
import { quoteLines } from "@/lib/quote-lines";
import { AIRPORT_CITY, dayLabel, time24, type DirectFlight, type FlightAirport } from "@/lib/flight-format";
import { GROUP_FLIGHT_NOTE, beforeGroupMargin, flightSell, flightMargin, isGroupFlight } from "@/lib/flight-margin";
import { manualFlight, type ManualFlightRow } from "@/lib/manual-flight";
import type { Apartment, ProposalBlock, ProposalData, ProposalSection, SkiPass } from "@/types";

const SITE = "https://skisharebook.com";
const HE_MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const eur = (n: number) => `€${Math.round(n).toLocaleString("en-US")}`;
const isIso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const longDate = (iso: string) => { const d = new Date(iso + "T12:00:00"); return `${d.getDate()} ב${HE_MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const WEEKDAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
const dayDate = (iso: string) => `${WEEKDAYS[new Date(iso + "T12:00:00").getDay()]}, ${longDate(iso)}`;
// The PDF browser on the server has no emoji font: emoji would print as empty boxes.
const plain = (t: string) => t.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, "").replace(/[ \t]+/g, " ").trim();
/** the description as a short paragraph + up to 8 points, without emoji */
function describe(desc: string): ProposalBlock[] {
  const lines = desc.split("\n").map(plain).filter(l => l.length > 1);
  if (!lines.length) return [];
  const [first, ...rest] = lines;
  return [{ type: "text", text: first }, ...(rest.length ? [{ type: "list", items: rest.slice(0, 8) } as ProposalBlock] : [])];
}



export async function buildSiteProposal(one: (k: string) => string): Promise<{ data: ProposalData; payUrl: string; guests: number; profitHints: { aptTotal: number; nights: number; flightQty: number; flightMargin: number; total: number; perPerson: number; adjust: number; siteAptTotal: number } } | null> {
  const apartmentId = one("apartment_id");
  // a two-apartment booking (/combo): the second apartment is priced the same way and added
  const apartmentId2 = /^[0-9a-f-]{36}$/i.test(one("apartment_id2")) && one("apartment_id2") !== apartmentId ? one("apartment_id2") : "";
  const checkin = one("checkin"), checkout = one("checkout");
  const guests = Math.min(Math.max(parseInt(one("guests")) || 2, 1), 40);
  const cancel = ["regular", "flexible", "none"].includes(one("cancel")) ? one("cancel") : "regular";
  const service = one("service") === "ai" ? "ai" : "human";
  const extras = decodeExtras(one("x")) ?? {};
  const quoteId = /^[a-z0-9]{4,12}$/i.test(one("q")) ? one("q") : "";
  let retDepart = one("rd").slice(0, 16) || null, retArrive = one("ra").slice(0, 16) || null;
  // the outbound times and airline the quote showed, for when the flight cache doesn't keep them
  const outDepart = one("od").slice(0, 16) || null, outArrive = one("oa").slice(0, 16) || null;
  const airlineShown = one("al").slice(0, 60) || null;

  if (!/^[0-9a-f-]{36}$/i.test(apartmentId) || !isIso(checkin) || !isIso(checkout) || checkout <= checkin) return null;

  const db = createServerClient();
  const [{ data: apt }, rulesMap, { data: passes }, { data: flights }, saved] = await Promise.all([
    db.from("apartments").select("*").eq("id", apartmentId).maybeSingle(),
    rulesWithAirbnb(db, apartmentId2 ? [apartmentId, apartmentId2] : [apartmentId]),
    db.from("ski_passes").select("*").eq("available", true),
    db.from("flight_price_cache").select("*").eq("origin", "TLV").in("dest", ["GVA", "LYS"]).eq("checkin", checkin).eq("checkout", checkout),
    // when this very quote was made (an id of another stay doesn't count)
    quoteId ? db.from("quotes").select("created_at, price_adjust").eq("id", quoteId).eq("apartment_id", apartmentId).eq("checkin", checkin).eq("checkout", checkout).maybeSingle() : null,
  ]);
  if (!apt) return null;
  const a = apt as Apartment;
  let b: Apartment | null = null;
  if (apartmentId2) {
    const { data: apt2 } = await db.from("apartments").select("*").eq("id", apartmentId2).maybeSingle();
    b = (apt2 as Apartment | null) ?? null;
  }

  // the cheapest direct flight the site found for these dates (the cache /api/flight-price fills)
  let direct: DirectFlight | null = ((flights ?? []) as { dest: FlightAirport; price_eur: number | null; nonstop: boolean; airline?: string | null; url?: string | null; depart_time?: string | null; arrive_time?: string | null }[])
    .filter(f => f.nonstop && typeof f.price_eur === "number")
    .map(f => ({ airport: f.dest, city: AIRPORT_CITY[f.dest], price: Number(flightSell(f.price_eur)), airline: f.airline ?? airlineShown, url: f.url ?? null, departTime: f.depart_time ?? outDepart, arriveTime: f.arrive_time ?? outArrive }))
    .sort((x, y) => x.price - y.price)[0] ?? null;
  // a flight an admin typed in: its saved price and times, only for its own dates
  if (extras.flight?.manual) {
    const { data: typed } = await db.from("manual_flights").select("*").eq("id", extras.flight.manual).eq("checkin", checkin).eq("checkout", checkout).maybeSingle();
    if (typed) {
      direct = manualFlight(typed as ManualFlightRow);
      retDepart = direct.manual?.ret.departTime ?? null;
      retArrive = direct.manual?.ret.arriveTime ?? null;
    }
  }
  const groupFlight = !beforeGroupMargin(saved?.data?.created_at, direct?.manual?.checkedAt);
  const flightQty = extras.flight?.qty ?? guests;
  const flightAirport = direct?.manual ? direct.airport : undefined;

  // the transfer the quote picked, priced live again (the shuttle needs flight numbers, which the link doesn't carry)
  let transferPick: { name: string; total: number; perPerson: number; legs: string } | null = null;
  if (extras.transfer) {
    const t = await transferOptions({ airport: flightAirport ?? extras.transfer.airport ?? direct?.airport, outDate: checkin, retDate: checkout, pax: extras.transfer.qty }).catch(() => null);
    const o = t?.ok ? (byCode(t, extras.transfer.kind === "sh" ? undefined : extras.transfer.kind) ?? t.options.find(x => x.key === t.best)) : undefined;
    if (o) transferPick = { name: o.name, total: o.total, perPerson: o.perPerson, legs: "הלוך וחזור" };
  }
  const calc = quoteLines({
    apt: a, rules: rulesMap?.get(apartmentId) ?? [], passes: (passes ?? []) as SkiPass[],
    checkin, checkout, guests, extras, cancel, service, flight: direct, groupFlight, transferPick,
  });
  // a special price the staff set for this quote (the seller corner): on the apartment's price
  const adjust = Math.round(Number((saved?.data as { price_adjust?: number } | null | undefined)?.price_adjust)) || 0;
  const siteAptTotal = calc.aptTotal;
  const applied = adjust && calc.aptTotal + adjust > 0 ? adjust : 0;
  if (applied) {
    calc.lines[0] = { ...calc.lines[0], amount: calc.lines[0].amount + adjust, sub: undefined };
    calc.aptTotal += adjust;
    calc.total += adjust;
    calc.perPerson = Math.round(calc.total / Math.max(guests, 1));
  }
  if (b) {
    // the second apartment's stay, right after the first one's, both named
    const cb = quoteLines({ apt: b, rules: rulesMap?.get(b.id) ?? [], passes: [], checkin, checkout, guests, extras: {}, cancel: "regular", service: "human", flight: null });
    const stayB = cb.lines[0];
    calc.lines[0] = { ...calc.lines[0], label: `${a.name}: ${calc.lines[0].label}` };
    calc.lines.splice(1, 0, { ...stayB, key: "stay2", label: `${b.name}: ${stayB.label}` });
    calc.aptTotal += cb.aptTotal;
    calc.total += stayB.amount;
    calc.perPerson = Math.round(calc.total / Math.max(guests, 1));
  }
  const flightLine = calc.lines.find(l => l.key === "flight");

  const nameSlug = a.name.trim().replace(/\s+/g, "-").replace(/[/?#&]/g, "");
  const code = Object.keys(extras).length ? new URLSearchParams({ x: one("x") }).toString() : "";
  const typedLink = direct?.manual ? `&flight=1&mf=${direct.manual.id}` : "";
  // (an older quote for two apartments opens the quote itself: /combo has the new group price)
  const payUrl = b && (groupFlight || !quoteId)
    ? `${SITE}/combo?a=${a.id}&b=${b.id}&checkin=${checkin}&checkout=${checkout}&guests=${guests}${typedLink}`
    : quoteId
    ? `${SITE}/q/${encodeURIComponent(nameSlug)}/${quoteId}${code ? `?${code}` : ""}`
    : `${SITE}${aptPath(a)}?checkin=${checkin}&checkout=${checkout}&guests=${guests}${typedLink}`;
  const today = new Date();
  const issued = `${today.getDate()}.${today.getMonth() + 1}.${today.getFullYear()}`;

  const sections: ProposalSection[] = [];
  sections.push({
    heading: b ? "הדירות" : "הדירה",
    blocks: [
      { type: "kv", rows: [
        ...(b ? [["דירות", `${a.name} + ${b.name}`] as [string, string]] : [["דירה", a.name] as [string, string]]),
        ["מקום", "ואל טורנס, צרפת"],
        ["כניסה", dayDate(checkin)],
        ["יציאה", dayDate(checkout)],
        ["לילות", calc.weekly ? "7 (שבת עד שבת)" : String(calc.nights)],
        ["אנשים", String(guests)],
        ...(!b && a.sqm ? [["גודל", `${a.sqm} מ"ר`] as [string, string]] : []),
        ...(b ? [["מתאימות", `עד ${(a.max_guests || 0) + (b.max_guests || 0)} אנשים`] as [string, string]] : a.max_guests ? [["מתאימה", `עד ${a.max_guests} אנשים`] as [string, string]] : []),
      ] },
      // both apartments in the photos: the first one's main photo, then two of the second one, then the rest by turns
      ...(b ? [{ type: "gallery", urls: (() => { const ia = (a.images ?? []).slice(0, 6), ib = (b.images ?? []).slice(0, 6); const rest = Array.from({ length: 6 }, (_, i) => [ia[i + 1], ib[i + 2]]).flat().filter(Boolean) as string[]; return [ia[0], ib[0], ib[1], ...rest].filter(Boolean) as string[]; })() } as ProposalBlock,
        // each apartment's own photos, opened from its own button on the quote page
        ...[a, b].filter(x => x.images?.length).map(x => ({ type: "gallery", urls: (x.images ?? []).slice(0, 30), caption: x.name } as ProposalBlock))] : a.images?.length ? [{ type: "gallery", urls: a.images.slice(0, 3) } as ProposalBlock] : []),
      ...(a.description ? describe(a.description) : []),
    ],
  });

  sections.push({
    heading: "המחיר",
    blocks: [
      { type: "table", header: ["מה", "פירוט", "מחיר"],
        rows: calc.lines.map(l => [l.label, l.sub ?? "", l.amount < 0 ? `−${eur(-l.amount)}` : eur(l.amount)]),
        total: ["סה\"כ לכל החבורה", "", eur(calc.total)] },
      { type: "summary", rows: [
        ["מחיר לאדם", `${eur(calc.perPerson)} (${guests} ${guests === 1 ? "אדם" : "אנשים"})`],
        ["בתשלום בכרטיס", "נוספת עמלת סליקה של 1.9%"],
      ] },
      ...(flightLine && groupFlight && isGroupFlight(flightQty) ? [{ type: "note", text: GROUP_FLIGHT_NOTE } as ProposalBlock] : []),
      { type: "note", text: `המחירים נכונים ל-${issued}. מחיר הדירה לפי לוח המחירים לתאריכים האלה${!flightLine ? "" : direct?.manual ? `, ומחיר הטיסה נבדק ב${dayLabel(direct.manual.checkedAt.slice(0, 10))} ויכול להשתנות עד שסוגרים את הטיסה` : ", ומחיר הטיסה כמו ב-Google Flights באותו יום, והוא יכול להשתנות עד שסוגרים את הטיסה"}.` },
    ],
  });

  if (flightLine && direct) {
    const d = time24(direct.departTime), ar = time24(direct.arriveTime);
    const rd = time24(retDepart), ra = time24(retArrive);
    sections.push({
      heading: "הטיסה",
      blocks: [
        { type: "banner", text: `טיסה ישירה הלוך וחזור, תל אביב – ${direct.city}` },
        { type: "kv", rows: [
          ...(direct.airline ? [["חברת תעופה", direct.airline] as [string, string]] : []),
          ["הלוך", `${dayLabel(checkin)}${d && ar ? `, המראה ${d}, נחיתה ${ar}` : ""}`],
          ["חזור", `${dayLabel(checkout)}${rd && ra ? `, המראה ${rd}, נחיתה ${ra}` : ""}`],
          // (the ticket price can change on the page with the number of tickets: a newer quote has it only in the price list)
          ...(groupFlight ? [] : [["מחיר", `${eur(direct.price)} לאדם, הלוך וחזור`] as [string, string]]),
        ] },
        ...((d || rd) ? [{ type: "note", text: "השעות לפי השעון המקומי בכל שדה." } as ProposalBlock] : []),
      ],
    });
  }

  sections.push({
    heading: "תשלום",
    blocks: [
      { type: "text", text: "אפשר לשלם באתר בכרטיס אשראי, עד 3 תשלומים בלי ריבית, וכל אחד מהחבורה יכול לשלם את החלק שלו. בהעברה בנקאית אין עמלה (הפרטים למטה)." },
      { type: "payment", label: "להזמנה ולתשלום באתר", url: payUrl },
    ],
  });

  const keys = new Set(calc.lines.map(l => l.key));
  const valid = new Date(today.getTime() + 14 * 86400000);
  const dm = (iso: string) => { const d = new Date(iso + "T12:00:00"); return `${d.getDate()}.${d.getMonth() + 1}`; };
  const data: ProposalData = {
    hero: {
      image: a.images?.[0],
      perPerson: eur(calc.perPerson),
      total: eur(calc.total),
      guests,
      chips: [`${dm(checkin)} עד ${dm(checkout)}`, calc.weekly ? "שבוע שלם, שבת עד שבת" : `${calc.nights} לילות`, `${guests} ${guests === 1 ? "אדם" : "אנשים"}`, ...(a.sqm ? [`${a.sqm} מ"ר`] : [])],
      included: (["apartment", "skipass", "transfer", "equipment", "flight"] as const).filter(k => k === "apartment" || keys.has(({ skipass: "pass", transfer: "transfer", equipment: "equipment", flight: "flight" } as Record<string, string>)[k])),
      payUrl,
      validUntil: `${valid.getDate()}.${valid.getMonth() + 1}.${valid.getFullYear()}`,
    },
    title: b ? `${a.name} + ${b.name}` : a.name,
    subtitle: `ואל טורנס · ${calc.weekly ? "שבוע שלם" : `${calc.nights} לילות`} · ${guests} ${guests === 1 ? "אדם" : "אנשים"}${quoteId ? ` · הצעה \u2068${quoteId}\u2069` : ""}`,
    intro: `הצעת מחיר אישית לחופשה בואל טורנס, ${longDate(checkin)} עד ${longDate(checkout)}. כל המחירים באירו, לפי מה שבחרתם באתר.`,
    sections,
    ...(flightLine && groupFlight ? { groupFlight: true } : {}),
  };

  // for the admin-only profit badge on /q pages
  const profitHints = { aptTotal: calc.aptTotal, nights: calc.nights, flightQty: flightLine ? flightQty : 0, flightMargin: flightMargin(flightQty, groupFlight), total: calc.total, perPerson: calc.perPerson, adjust: applied, siteAptTotal };
  return { data, payUrl, guests, profitHints };
}
