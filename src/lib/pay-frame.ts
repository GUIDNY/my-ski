/*
 * Go to the PayPlus payment page. The customer pays on PayPlus's own page, in the whole
 * window, and PayPlus sends them back to /pay/success|failure.
 * (Until 5.12.2026 the page was shown inside the site, in an iframe with a "secure payment"
 * header: Google Safe Browsing had flagged the site as deceptive, and a framed card form
 * under our own header is a pattern its scanner distrusts.)
 */
export function openPayment(url: string) {
  if (typeof window !== "undefined") window.location.assign(url);
}
