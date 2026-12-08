import { cleanFlight, airlineOf } from "@/lib/flight-checkin";

/** A phone as typed in the order → the digits wa.me wants (Israeli 05x → 9725x, 00… → …). "" when unusable. */
export function waPhone(raw: string | null | undefined): string {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "972" + d.slice(1);
  else if (/^5\d{8}$/.test(d)) d = "972" + d; // 52xxxxxxx typed without the 0
  return d.length >= 10 && d.length <= 15 ? d : "";
}

type O = { customer_name?: string | null; code?: string | null; flight?: boolean | null; ops?: Record<string, unknown> | null };

/** The booking-details WhatsApp text Idan sends from his own phone. Orders carry no gender, so the neutral form. */
export function waBookingText(o: O): string {
  const first = String(o.customer_name || "").trim().split(/[\s,]+/)[0] || "";
  const fl = cleanFlight(o.ops && o.ops.x_flight);
  const a = fl && fl.airline && fl.airline !== "other" ? airlineOf(fl.airline)?.name || fl.airline : "";
  const hasFlight = !!fl || !!o.flight;
  const parts = [
    `אהלן${first ? ` ${first}` : ""} 😊`,
    `מצורף קישור לצפייה בפרטי ההזמנה שלך:\nhttps://skisharebook.com/my${o.code ? `?code=${encodeURIComponent(o.code)}` : ""}`,
    `קוד ההזמנה: ${o.code || ""}`,
    `הקישור פותח את פרטי החופשה. אם תתבקש/י, יש להזין את הקוד.`,
    ...(hasFlight ? [`הטיסה שלך היא${a ? ` עם חברת ${a}` : ""}. שימ/י לב לבצע צ'ק אין החל מ-24 שעות לפני מועד ההמראה. מספר הזמנת הטיסה והקישור לביצוע הצ'ק אין נמצאים בתוך פרטי ההזמנה.`] : []),
    `לכל שאלה אנחנו זמינים בשמחה!`,
    `שתהיה חופשת סקי מטורפת! 🏂❄️\nצוות SkiShare`,
  ];
  return parts.join("\n\n");
}

/** With a phone: straight to that chat. Without one: WhatsApp opens with the text ready and Idan picks the contact. */
export const waBookingLink = (o: O & { customer_phone?: string | null }) => {
  const p = waPhone(o.customer_phone);
  return o.code ? `https://wa.me/${p}?text=${encodeURIComponent(waBookingText(o))}` : "";
};
