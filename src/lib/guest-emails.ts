import { airlineName, checkinUrl, cleanFlight, zonedMs, type FlightInfo } from "./flight-checkin";
import { cleanStay } from "./checkin";
import { orderLang, portalUrl } from "./order-lang";

/*
 * The automatic messages of an order, each by email AND on WhatsApp: which ones, when, and what they say.
 *   stay : 48 hours before the arrival (16:00 in Val Thorens), how to get into the apartment
 *   out / ret : 24 hours before each flight, the airline's check-in is open
 * Pure code: guest-emails-run.ts reads the database and sends.
 * How to get into each apartment is private (table apartment_entry), never in this file.
 */
const SITE = "https://skisharebook.com";
const H = 3600_000;
const CHECKIN_TIME = "16:00";

export type MailKind = "stay" | "out" | "ret" | "review";
/** the review request goes to orders that end on this day or later (no backlog to old customers) */
const REVIEW_FROM = "2026-12-10";
const CHECKOUT_TIME = "11:00";
export type Channel = "email" | "wa";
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
export type Problem = "no_email" | "no_phone" | "no_time" | "too_long" | "no_apartment" | "agency" | "key_code" | "check_unit" | "no_flight" | "no_airline";
export type PlannedMail = {
  kind: MailKind; channel: Channel; ref: string; to: string; due: number; end: number;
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
/**
 * The phone for an automatic WhatsApp: an Israeli mobile, or a number with its country code.
 * Anything else isn't guessed (a French 06… must not become a stranger's Israeli number).
 */
export const waTo = (o: MailOrder) => waNumber(o.customer_phone);
export function waNumber(phone: unknown): string {
  const raw = String(phone || "").trim();
  let d = raw.replace(/\D/g, "");
  const intl = raw.startsWith("+") || d.startsWith("00") || d.startsWith("972");
  if (d.startsWith("00")) d = d.slice(2);
  if (!intl) d = /^05\d{8}$/.test(d) ? `972${d.slice(1)}` : /^5\d{8}$/.test(d) ? `972${d}` : "";
  if (d.startsWith("9720")) d = `972${d.slice(4)}`;
  if (d.startsWith("972")) return /^9725\d{8}$/.test(d) ? d : "";
  return /^[1-9]\d{9,14}$/.test(d) ? d : "";
}
/** every phone that gets the automatic WhatsApps: the order's phone, then the group's extra phones (ops.x_phones) */
export const waAll = (o: MailOrder): string[] => {
  const extra = opsOf(o).x_phones;
  return [...new Set([waTo(o), ...(Array.isArray(extra) ? extra.map(waNumber) : [])].filter(Boolean))];
};
const flightOf = (o: MailOrder) => {
  const f = cleanFlight(opsOf(o).x_flight);
  return f && (o.flight || f.out.date || f.ret.date) ? f : null;
};

/** every automatic message of an order, also the ones that can't go out yet */
export function plannedMails(o: MailOrder, apts: Map<string, AptInfo>, entries: Map<string, Entry>): PlannedMail[] {
  const phones = waAll(o);
  return planned(o, apts, entries).flatMap(m => {
    // the review request is a WhatsApp only; with no phone there is nothing to show or fix
    if (m.kind === "review") return phones.map(to => ({ ...m, channel: "wa" as const, to }));
    const wa: PlannedMail = { ...m, channel: "wa", to: "" };
    delete wa.oldSent; // the old reminder was only an email
    if (!wa.problem && m.kind !== "stay" && m.noTime) wa.problem = "no_time"; // the template says that check-in is open
    if (!wa.problem && m.kind === "stay" && !buildWa("stay", o, apts, entries)) wa.problem = "too_long";
    return [
      { ...m, problem: m.to ? m.problem : "no_email" as const },
      // one WhatsApp per phone (a group of 6 can all get it); none = one line that says the phone is missing
      ...(phones.length ? phones.map(to => ({ ...wa, to })) : [{ ...wa, problem: "no_phone" as const }]),
    ];
  });
}

/** the messages by what they need, before the way they're sent */
function planned(o: MailOrder, apts: Map<string, AptInfo>, entries: Map<string, Entry>): PlannedMail[] {
  const ops = opsOf(o);
  if (ops.x_gear) return []; // equipment only
  const to = mailTo(o);
  const list: PlannedMail[] = [];

  if (o.checkin && o.status === "approved") {
    const at = zonedMs(o.checkin, CHECKIN_TIME, "Europe/Paris");
    const ids = [o.apartment_id, o.extra_apartment_id].filter(Boolean) as string[];
    const m: PlannedMail = {
      kind: "stay", channel: "email", to, ref: [o.checkin, ...(ids.length ? ids : [o.id])].join("|"),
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
    list.push(m);
  }

  // two days after the stay ends: a request for a Google review, once per order
  if (o.checkout && o.checkout >= REVIEW_FROM && o.status === "approved") {
    const at = zonedMs(o.checkout, CHECKOUT_TIME, "Europe/Paris");
    list.push({ kind: "review", channel: "wa", to: "", ref: [o.id, o.checkout].join("|"), due: at + 48 * H, end: at + 8 * 24 * H, problem: null });
  }

  if (o.status === "approved" || o.status === "hold") {
    const f = flightOf(o);
    if (o.flight && !f) list.push({ kind: "out", channel: "email", to, ref: "", due: 0, end: 0, problem: "no_flight" });
    if (f) for (const [kind, l, tz, old] of [["out", f.out, "Asia/Jerusalem", f.remOut], ["ret", f.ret, "Europe/Paris", f.remRet]] as const) {
      if (!l.date) { if (o.flight) list.push({ kind, channel: "email", to, ref: "", due: 0, end: 0, problem: "no_flight" }); continue; }
      const dep = zonedMs(l.date, l.time || "12:00", tz);
      list.push({
        kind, channel: "email", to, ref: [o.id, l.date, f.airline, f.pnr].join("|"), due: dep - 24 * H, end: dep - H,
        problem: !f.airline ? "no_airline" : null,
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

/** Idan's wording, only in the apartment's message. Roy's number isn't in the code (the repository is public) */
function royLine(en: boolean) {
  const tel = String(process.env.GUEST_CONTACT_PHONE || "").replace(/\D/g, "");
  const m = tel.match(/^972(\d{2})(\d{3})(\d{4})$/);
  const phone = m ? ` ${en ? "His phone:" : "הטלפון שלו:"} <a href="tel:+${tel}" style="color:#1652F0">${ltr(en ? `+972 ${m[1]}-${m[2]}-${m[3]}` : `0${m[1]}-${m[2]}-${m[3]}`)}</a>` : "";
  return `<p style="margin:22px 0 0;font-weight:700">${en ? "Your representative in the village is Roy Hakimi, and he will welcome you." : "הנציג שלכם בעיירה הוא רועי חכימי והוא יקבל אתכם."}${phone}</p>`;
}

const firstName = (o: MailOrder) => String(o.customer_name || "").split(/[,&/]/)[0].trim().split(/\s+/)[0];
const helloOf = (o: MailOrder, en: boolean) => {
  const first = firstName(o);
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

function airlineText(f: FlightInfo, en: boolean) {
  const n = airlineName(f);
  if (n === "חברה אחרת" || n === "חברת התעופה") return en ? "the airline" : "חברת התעופה";
  return en ? ({ elal: "El Al", israir: "Israir", arkia: "Arkia" } as Record<string, string>)[f.airline] ?? n : n;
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
        + blocks + (extra.length ? table(extra, en) : "") + royLine(en)
        + button(portal, en ? "Open my booking" : "לאזור האישי")
        + `<p style="margin:22px 0 0">${en ? "Have a wonderful holiday!<br>The SkiShare team" : "שתהיה לכם חופשה מושלמת,<br>צוות SkiShare"}</p>`, en),
    };
  }

  const f = flightOf(o)!;
  const back = kind === "ret", l = back ? f.ret : f.out;
  const air = airlineText(f, en);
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

/**
 * The WhatsApp message (templates approved by Meta, sent from the business number; the fixed text
 * is in the templates, with Roy's name and a call button only in the apartment's). null = too long for WhatsApp, never cut.
 */
export function buildWa(kind: MailKind, o: MailOrder, apts: Map<string, AptInfo>, entries: Map<string, Entry>) {
  const en = orderLang(o) === "en";
  const t = (he: string, eng: string) => (en ? eng : he);
  // template values can't have line breaks, tabs or long gaps, and can't be empty
  const flat = (v: string) => v.replace(/\s*[\r\n\t]+\s*/g, " · ").replace(/ {2,}/g, " ").trim() || "-";
  const name = flat(firstName(o) || t("חברים", "there")).slice(0, 40);
  const text = (v: string) => ({ type: "text", text: v });
  const build = (template: string, values: string[], links: number) => ({
    messaging_product: "whatsapp", type: "template",
    template: {
      name: template, language: { code: en ? "en" : "he" },
      components: [
        { type: "body", parameters: values.map(text) },
        ...Array.from({ length: links }, (_, i) => ({ type: "button", sub_type: "url", index: String(i), parameters: [text(o.code)] })),
      ],
    },
  });

  // after the holiday: a picture on top, the returning-customer code and the two review links (Google, Trustpilot) are fixed in the template
  if (kind === "review") {
    const m = build("skishare_after_holiday_v2", [name], 0);
    m.template.components.unshift({ type: "header", parameters: [{ type: "image", image: { link: `${SITE}/wa/after-holiday.jpg` } }] } as never);
    return m;
  }

  if (kind === "stay") {
    const ids = [o.apartment_id, o.extra_apartment_id].filter(Boolean) as string[];
    const st = cleanStay(opsOf(o).x_stay);
    const single = ids.length <= 1;
    const own = single ? st : null;
    const where: string[] = [], how: string[] = [], parking = new Set<string>();
    for (const id of ids.length ? ids : [""]) {
      const e = entries.get(id), title = apts.get(id)?.name || "";
      const note = e && (en ? e.note_en : e.note_he);
      const place = own?.address || (e
        ? [`${t("בניין", "building")} ${e.building}`, `${t("דירה", "apartment")} ${e.unit}`, e.floor && `${t("קומה", "floor")} ${e.floor}`, note].filter(Boolean).join(", ")
        : title);
      const entry = own?.notes || (e?.entry === "box"
        ? `${t("יש כספת מפתחות על הדלת. הקוד:", "There is a key box on the door. Code:")} ${e.key_code}`
        : t("הדירה פתוחה והמפתחות בפנים.", "The apartment is open and the keys are inside."));
      where.push(single ? place : `${title}: ${place}`);
      how.push(single ? entry : `${title}: ${entry}`);
      if (e?.parking) parking.add(e.parking);
    }
    if (!single && st?.address) where.push(st.address);
    if (!single && st?.notes) how.push(st.notes);
    if (st?.ref) where.push(`${t("מספר הזמנה", "booking number")}: ${st.ref}`);
    const values = [
      name, flat(fmtDay(String(o.checkin), en)), flat(where.join(" | ")), flat(how.join(" | ")),
      parking.size ? `${t("החניון הציבורי הקרוב הוא", "The nearest public car park is")} ${[...parking].join(", ")}` : t("אפשר לשאול את רועי", "please ask Roy"),
    ];
    return values.join("").length > 750 ? null : build("skishare_checkin_stay_v2", values, 1);
  }

  const f = flightOf(o)!;
  const back = kind === "ret", l = back ? f.ret : f.out;
  const values = [
    name, t(back ? "החזור" : "ההלוך", back ? "return" : "outbound"),
    flat(airlineText(f, en) + (l.no ? `, ${l.no}` : "")), flat(`${fmtDay(l.date, en)}, ${l.time}`),
  ];
  return f.pnr ? build("skishare_checkin_flight_v3", [...values, f.pnr], 2) : build("skishare_checkin_flight_nocode_v2", values, 1);
}

/** what the booking confirmation shows, on top of an order's usual fields */
export type ConfirmOrder = MailOrder & {
  apartment_name?: string | null; extra_apartment_name?: string | null; guests?: number | null; nights?: number | null;
  total_eur?: number | string | null; share_amount?: number | string | null;
  transfer?: boolean | null; ski_pass?: boolean | null; equipment?: boolean | null;
};

/**
 * The booking confirmation the admin sends by hand from the order card ("✉️ מייל" → אישור הזמנה):
 * the order's details, what's included and the total. Never the entry details: they go out 48 hours before.
 */
export function buildConfirm(o: ConfirmOrder, en: boolean): { subject: string; html: string } {
  const t = (he: string, eng: string) => (en ? eng : he);
  const eur = (v: unknown) => { const n = Number(v); return n > 0 ? `€${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : ""; };
  const apts = [o.apartment_name, o.extra_apartment_name].filter(Boolean).map(esc).join(" + ");
  const rows: [string, string][] = [[t("מספר הזמנה", "Booking number"), `<span dir="ltr" style="letter-spacing:1px">${esc(o.code)}</span>`]];
  rows.push([t("יעד", "Destination"), t("ואל טורנס, צרפת", "Val Thorens, France")]);
  if (apts) rows.push([t("דירה", "Apartment"), apts]);
  if (o.checkin) rows.push([t("הגעה", "Arrival"), `${esc(fmtDay(o.checkin, en))} · ${t("כניסה מ-", "check-in from ")}${ltr(CHECKIN_TIME)}`]);
  if (o.checkout) rows.push([t("עזיבה", "Departure"), `${esc(fmtDay(o.checkout, en))} · ${t("יציאה עד ", "check-out by ")}${ltr(CHECKOUT_TIME)}`]);
  if (o.nights) rows.push([t("לילות", "Nights"), String(o.nights)]);
  if (o.guests) rows.push([t("אורחים", "Guests"), String(o.guests)]);
  const inc = [t("לינה", "Accommodation"), o.flight && t("טיסות", "Flights"), o.transfer && t("הסעות משדה התעופה ובחזרה", "Airport transfers"),
    o.ski_pass && t("סקי פס", "Ski pass"), o.equipment && t("ציוד סקי", "Ski equipment")].filter(Boolean) as string[];
  rows.push([t("כלול בהזמנה", "Included"), inc.map(esc).join(" · ")]);
  const f = flightOf(o);
  if (f) for (const [label, l] of [[t("טיסת הלוך", "Outbound flight"), f.out], [t("טיסת חזור", "Return flight"), f.ret]] as const)
    if (l.date) rows.push([label, [esc(airlineText(f, en)), l.no && ltr(l.no), esc(fmtDay(l.date, en)), l.time && ltr(l.time)].filter(Boolean).join(" · ")]);
  const share = eur(o.share_amount), total = eur(o.total_eur);
  if (share) rows.push([t("החלק שלכם", "Your share"), share]);
  else if (total) rows.push([t("סה״כ", "Total"), `<span style="font-size:18px">${total}</span>`]);
  const h1 = `<h1 style="font-size:22px;margin:0 0 10px">${t("ההזמנה שלכם אושרה ✓", "Your booking is confirmed ✓")}</h1>`;
  const intro = `<p style="margin:0 0 16px">${helloOf(o, en)}<br>${t("תודה שבחרתם ב-SkiShare! ההזמנה שלכם לוואל טורנס אושרה. אלה כל הפרטים:", "Thank you for booking with SkiShare! Your holiday in Val Thorens is confirmed. Here are all the details:")}</p>`;
  const next = `<p style="margin:22px 0 0">${t("פרטי הכניסה לדירה יישלחו אליכם 48 שעות לפני ההגעה, במייל ובוואטסאפ.", "The apartment's entry details will be sent to you 48 hours before arrival, by email and WhatsApp.")}${f ? ` ${t("תזכורת לצ׳ק-אין לטיסה תגיע 24 שעות לפני כל טיסה.", "A flight check-in reminder will arrive 24 hours before each flight.")}` : ""}</p>`;
  return {
    subject: en ? `Your booking is confirmed (${o.code}) | SkiShare` : `אישור הזמנה ${o.code} | SkiShare`,
    html: shell(h1 + intro + table(rows, en) + next + button(portalUrl(SITE, o), t("לאזור האישי", "Open my booking"))
      + `<p style="margin:22px 0 0">${t("מחכים לכם,<br>צוות SkiShare", "See you soon,<br>The SkiShare team")}</p>`, en),
  };
}
