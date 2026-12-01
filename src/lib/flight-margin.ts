/*
 * Our handling margin on flight prices, in ONE place. The scraper caches the
 * RAW Google Flights price; every surface that shows a price to a customer
 * (/api/flight-price, /api/flight-return, site proposals, the quote engine
 * via the API) adds this margin exactly once.
 *
 * From 3 tickets the margin is 60 (Idan, 1.12.2026): the searches price ONE
 * passenger, and an airline often charges a group more each (up to 51 more in
 * the test). A DirectFlight's price always has the 25 in it; flightUnit() adds
 * the rest by the number of tickets. The bots get the rule from /api/flight-price.
 */
export const FLIGHT_MARGIN_EUR = 25;
export const GROUP_FLIGHT_MARGIN_EUR = 60;
export const GROUP_FLIGHT_FROM = 3;
/** quotes made before this keep the 25 for everyone */
export const GROUP_FLIGHT_SINCE = "2026-12-01T03:40:00Z";
export const GROUP_FLIGHT_NOTE = "מחיר הטיסה לקבוצה הוא משוער, ונאשר אותו לפני החיוב.";

export const isGroupFlight = (tickets: number) => tickets >= GROUP_FLIGHT_FROM;
/** grouped: false = a quote from before the group margin */
export const flightMargin = (tickets: number, grouped = true) => (grouped && isGroupFlight(tickets) ? GROUP_FLIGHT_MARGIN_EUR : FLIGHT_MARGIN_EUR);
export const flightSell = (p: number | null | undefined): number | null =>
  p === null || p === undefined ? null : Number(p) + FLIGHT_MARGIN_EUR;
/** what each ticket costs, from a price that already has the 25 in it */
export const flightUnit = (price: number, tickets: number, grouped = true) => price + flightMargin(tickets, grouped) - FLIGHT_MARGIN_EUR;
/** the same ticket when the number of tickets on a quote changes */
export const flightUnitAt = (unit: number, from: number, to: number) => unit - flightMargin(from) + flightMargin(to);
/** the rule, in the API's answers (the bots multiply the price themselves) */
export const GROUP_FLIGHT_RULE = { groupFrom: GROUP_FLIGHT_FROM, groupExtra: GROUP_FLIGHT_MARGIN_EUR - FLIGHT_MARGIN_EUR };
/** a quote from before the group margin, unless its flight was typed in after it */
export const beforeGroupMargin = (quoteMadeAt: string | null | undefined, flightTypedAt?: string | null) =>
  !!quoteMadeAt && Date.parse(quoteMadeAt) < Date.parse(GROUP_FLIGHT_SINCE) && !(flightTypedAt && Date.parse(flightTypedAt) >= Date.parse(GROUP_FLIGHT_SINCE));
