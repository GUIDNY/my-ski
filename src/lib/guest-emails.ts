import { airlineName, checkinUrl, cleanFlight, zonedMs } from "./flight-checkin";
import { cleanStay } from "./checkin";
import { orderLang, portalUrl } from "./order-lang";

/*
 * The automatic emails of an order: which ones, when, and what they say.
 *   stay : 48 hours before the arrival (16:00 in Val Thorens), how to get into the apartment
 *   out / ret : 24 hours before each flight, the airline's check-in is open
 * Pure code: guest-emails-run.ts reads the database and sends.
 * How to get into each apartment is private (table apartment_entry), never in this file.
 */
const SITE = "https://skisharebook.com";
const H = 3600_000;
const CHECKIN_TIME = "16:00";

export type MailKind = "stay" | "out" | "ret";
export type MailState = "sending" | "taken" | "sent" | "failed";
export type Entry = {
  apartment_id: string; building: string; unit: string; floor: string; note_he: string; note_en: string;
  entry: "open" | "box"; key_code: string; parking: string; check_note: string;
};
export type MailOrder = {
  id: string; code: string; status: string; apartment_id: string | null; extra_apartment_id: string | null;
  checkin: string | null; checkout: string | null; flight?: boolean | null;
  customer_name: string | null; customer_email: string | null; customer_phone: string | null; ops: unknown;
};
export type AptInfo = { id: string; name: string; source: string | null };
/** what stops an email: shown in the admin, with a way to fix it */
export type Problem = "no_email" | "no_apartment" | "agency" | "key_code" | "check_unit" | "no_flight" | "no_airline";
export type PlannedMail = {
  kind: MailKind; ref: string; to: string; due: number; end: number;
  problem: Problem | null; detail?: string; apartmentId?: string;
  /** sent by the old reminder */
  oldSent?: string;
  /** the flight has no takeoff time: noon is used */
  noTime?: boolean;
};

const opsOf = (o: MailOrder) => (o.ops && typeof o.ops === "object" ? o.ops : {}) as Record<string, unknown>;
export const mailTo = (o: MailOrder) => {
  const m = String(o.customer_email || "").trim().toLowerCase();
  return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(m) ? m : "";
};
const flightOf = (o: MailOrder) => {
  const f = cleanFlight(opsOf(o).x_flight);
  return f && (o.flight || f.out.date || f.ret.date) ? f : null;
};

/** every automatic email of an order, also the ones that can't go out yet */
export function plannedMails(o: MailOrder, apts: Map<string, AptInfo>, entries: Map<string, Entry>): PlannedMail[] {
  const ops = opsOf(o);
  if (ops.x_gear) return []; // equipment only
  const to = mailTo(o);
  const list: PlannedMail[] = [];

  if (o.checkin && o.status === "approved") {
    const at = zonedMs(o.checkin, CHECKIN_TIME, "Europe/Paris");
    const ids = [o.apartment_id, o.extra_apartment_id].filter(Boolean) as string[];
    const m: PlannedMail = {
      kind: "stay", to, ref: [o.checkin, ...(ids.length ? ids : [o.id])].join("|"),
      due: at - 48 * H, end: at + 14 * H, problem: null, // a late arrival can still use it in the night
    };
    const st = cleanStay(ops.x_stay);
    const single = ids.length === 1;
    for (const id of ids) {
      if (m.problem) break;
      const e = entries.get(id), a = apts.get(id);
      const ownText = single && !!st?.notes; // the order says how to get in
      if (!e && !a) m.problem = "no_apartment";
      else if (!e && a?.source && !ownText) m.problem = "agency";
      else if (e?.check_note && !(single && st?.address)) { m.problem = "check_unit"; m.detail = e.check_note; }
      else if (e?.entry === "box" && !e.key_code && !ownText) { m.problem = "key_code"; m.apartmentId = id; }
      if (m.problem) m.detail ||= a?.name || "";
    }
    if (!ids.length && !(st?.address && st.notes)) m.problem = "no_apartment";
    if (!to) m.problem = "no_email";
    list.push(m);
  }

  if (o.status === "approved" || o.status === "hold") {
    const f = flightOf(o);
    if (o.flight && !f) list.push({ kind: "out", to, ref: "", due: 0, end: 0, problem: "no_flight" });
    if (f) for (const [kind, l, tz, old] of [["out", f.out, "Asia/Jerusalem", f.remOut], ["ret", f.ret, "Europe/Paris", f.remRet]] as const) {
      if (!l.date) { if (o.flight) list.push({ kind, to, ref: "", due: 0, end: 0, problem: "no_flight" }); continue; }
      const dep = zonedMs(l.date, l.time || "12:00", tz);
      list.push({
        kind, to, ref: [o.id, l.date, f.airline, f.pnr].join("|"), due: dep - 24 * H, end: dep - H,
        problem: !to ? "no_email" : !f.airline ? "no_airline" : null,
        ...(old ? { oldSent: old } : {}), ...(l.time ? {} : { noTime: true }),
      });
    }
  }
  return list;
}

export const isDue = (m: PlannedMail, now: number) => !m.problem && !m.oldSent && now >= m.due && now <= m.end;

// ── the emails ──
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const lines = (s: string) => esc(s).replace(/\n/g, "<br>");
const fmtDay = (iso: string, en: boolean) =>
  new Intl.DateTimeFormat(en ? "en-GB" : "he-IL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const ltr = (s: string) => `<span dir="ltr">${esc(s)}</span>`;

function table(rows: [string, string][], en: boolean) {
  return `<table style="width:100%;border-collapse:collapse;font-size:15px">${rows.map(([k, v]) =>
    `<tr><td style="padding:10px 0;color:#6b7280;border-top:1px solid #eef2f7;vertical-align:top;width:34%">${k}</td><td style="padding:10px 0;font-weight:700;text-align:${en ? "left" : "right"};border-top:1px solid #eef2f7">${v}</td></tr>`).join("")}</table>`;
}
const button = (url: string, label: string) =>
  url ? `<p style="text-align:center;margin:22px 0 0"><a href="${esc(url)}" style="display:inline-block;background:#1652F0;color:#fff;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:8px">${label}</a></p>` : "";

function shell(inner: string, en: boolean) {
  const help = en
    ? `Questions? WhatsApp ${ltr("+972 55-517-4903")} or reply to this email.`
    : `יש שאלה? אפשר לכתוב לנו בוואטסאפ ${ltr("055-517-4903")} או להשיב למייל הזה.`;
  return `<div dir="${en ? "ltr" : "rtl"}" style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:auto;background:#fff;color:#0b1f3a;line-height:1.6;text-align:${en ? "left" : "right"}">`
    + `<div style="text-align:center;border-bottom:3px solid #1652F0"><img src="${SITE}/skishare-logo.png" alt="SkiShare" width="130" height="130" style="display:block;margin:0 auto;width:130px;height:130px"></div>`
    + `<div style="padding:24px">${inner}<p style="margin:26px 0 0;color:#6b7280;font-size:13px">${help}</p></div></div>`;
}

const helloOf = (o: MailOrder, en: boolean) => {
  const first = String(o.customer_name || "").split(/[,&/]/)[0].trim().split(/\s+/)[0];
  return first ? `${en ? "Hi" : "היי"} ${esc(first)},` : en ? "Hi," : "היי,";
};

/** how to get into one apartment; no details saved: open, with the keys inside */
function entryRows(name: string, e: Entry | undefined, en: boolean, own: { address: string; notes: string } | null): [string, string][] {
  const t = (he: string, eng: string) => (en ? eng : he);
  const rows: [string, string][] = [];
  if (own?.address) rows.push([t("כתובת", "Address"), lines(own.address)]);
  else if (e) {
    const note = en ? e.note_en : e.note_he;
    rows.push([t("בניין", "Building"), ltr(e.building)], [t("דירה", "Apartment"), ltr(e.unit)]);
    if (e.floor || note) rows.push([t("קומה", "Floor"), [e.floor && ltr(e.floor), note && esc(note)].filter(Boolean).join(" · ")]);
  } else rows.push([t("דירה", "Apartment"), esc(name)]);
  rows.push([t("איך נכנסים", "Getting in"), own?.notes ? lines(own.notes)
    : e?.entry === "box"
      ? `${t("יש כספת מפתחות על הדלת. הקוד:", "There is a key box on the door. Code:")} <span dir="ltr" style="font-size:20px;letter-spacing:2px">${esc(e.key_code)}</span>`
      : t("הדירה פתוחה והמפתחות בפנים.", "The apartment is open and the keys are inside.")]);
  if (e?.parking) rows.push([t("חניה", "Parking"), `${t("החניון הציבורי הקרוב הוא", "The nearest public car park is")} ${ltr(e.parking)}`]);
  return rows;
}

export function buildMail(kind: MailKind, o: MailOrder, apts: Map<string, AptInfo>, entries: Map<string, Entry>): { subject: string; html: string } {
  const en = orderLang(o) === "en";
  const portal = portalUrl(SITE, o);
  const h1 = (s: string) => `<h1 style="font-size:22px;margin:0 0 10px">${s}</h1>`;
  const p = (s: string) => `<p style="margin:0 0 16px">${s}</p>`;

  if (kind === "stay") {
    const ids = [o.apartment_id, o.extra_apartment_id].filter(Boolean) as string[];
    const st = cleanStay(opsOf(o).x_stay);
    const single = ids.length <= 1;
    const blocks = (ids.length ? ids : [""]).map(id => {
      const name = apts.get(id)?.name || "";
      return (single ? "" : `<h2 style="font-size:17px;margin:22px 0 6px">${esc(name)}</h2>`) + table(entryRows(name, entries.get(id), en, single && st ? st : null), en);
    }).join("");
    const extra: [string, string][] = [];
    if (st?.ref) extra.push([en ? "Booking number" : "מספר הזמנה", ltr(st.ref)]);
    if (!single && st?.address) extra.push([en ? "Address" : "כתובת", lines(st.address)]);
    if (!single && st?.notes) extra.push([en ? "Please note" : "חשוב לדעת", lines(st.notes)]);
    const day = fmtDay(String(o.checkin), en);
    return {
      subject: en ? "Your apartment check-in details | SkiShare" : "פרטי הצ׳ק-אין לדירה שלכם | SkiShare",
      html: shell(h1(en ? "Your check-in details" : "פרטי הצ׳ק-אין שלכם")
        + p(`${helloOf(o, en)}<br>${en
          ? `We look forward to seeing you in Val Thorens on ${day}. Check-in is from ${CHECKIN_TIME}. Here is everything you need to get into the apartment:`
          : `מחכים לכם בוואל טורנס ב${day}. הכניסה לדירה מ-${ltr(CHECKIN_TIME)}. אלה כל הפרטים:`}`)
        + blocks + (extra.length ? table(extra, en) : "")
        + button(portal, en ? "Open my booking" : "לאזור האישי")
        + `<p style="margin:22px 0 0">${en ? "Have a wonderful holiday!<br>The SkiShare team" : "שתהיה לכם חופשה מושלמת,<br>צוות SkiShare"}</p>`, en),
    };
  }

  const f = flightOf(o)!;
  const back = kind === "ret", l = back ? f.ret : f.out;
  const air = airlineName(f) === "חברה אחרת" || airlineName(f) === "חברת התעופה" ? (en ? "the airline" : "חברת התעופה")
    : en ? ({ elal: "El Al", israir: "Israir", arkia: "Arkia" } as Record<string, string>)[f.airline] ?? airlineName(f) : airlineName(f);
  const rows: [string, string][] = [
    [en ? "Flight" : "טיסה", esc(air) + (l.no ? ` · ${ltr(l.no)}` : "")],
    [en ? "Departure" : "המראה", esc(fmtDay(l.date, en)) + (l.time ? ` · ${ltr(l.time)}` : "")],
    ...(f.pnr ? [[en ? "Airline booking code" : "קוד ההזמנה בחברת התעופה", `<span dir="ltr" style="font-size:18px;letter-spacing:2px">${esc(f.pnr)}</span>`] as [string, string]] : []),
  ];
  // without a takeoff time we can't be sure that it's open right now
  const open = l.time
    ? en ? `Check-in for your flight ${back ? "home " : ""}is open on the airline's website.` : `הצ׳ק-אין לטיסה ${back ? "חזור " : "שלכם "}פתוח באתר חברת התעופה.`
    : en ? "Online check-in usually opens 24 hours before the flight, on the airline's website." : "הצ׳ק-אין נפתח בדרך כלל 24 שעות לפני הטיסה, באתר חברת התעופה.";
  return {
    subject: en ? `Check-in for your flight${back ? " home" : ""} | SkiShare` : `צ׳ק-אין לטיסת ה${back ? "חזור" : "הלוך"} שלכם | SkiShare`,
    html: shell(h1(en ? "Time to check in for your flight" : "הגיע הזמן לצ׳ק-אין לטיסה")
      + p(`${helloOf(o, en)}<br>${open} ${en ? "We recommend checking in now and saving your boarding passes on your phone." : "כדאי לעשות אותו עכשיו ולשמור את כרטיסי העלייה למטוס בטלפון."}`)
      + table(rows, en)
      + button(checkinUrl(f), en ? "Check in on the airline's website" : "לאתר חברת התעופה")
      + `<p style="margin:22px 0 0">${en ? `Your booking details are in <a href="${esc(portal)}" style="color:#1652F0">your personal area</a>.` : `כל פרטי ההזמנה גם <a href="${esc(portal)}" style="color:#1652F0">באזור האישי</a>.`}</p>`, en),
  };
}
