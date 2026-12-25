import type { NextConfig } from "next";

// Bots that get the page title, description and canonical inside <head>.
// Next streams metadata into <body> for everyone else, which Googlebot reads
// only after rendering and AI crawlers (they don't run JavaScript) may miss.
// Setting this replaces Next's default list, so the default (copied from
// next/dist/shared/lib/router/utils/html-bots.js, 16.2.6) comes first.
const NEXT_DEFAULT_HTML_LIMITED =
  String.raw`[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight`;
const SEARCH_AND_AI_BOTS =
  String.raw`Googlebot|GPTBot|OAI-SearchBot|ChatGPT-User|PerplexityBot|Perplexity-User|ClaudeBot|Claude-SearchBot|Claude-User|CCBot|Amazonbot|meta-externalagent|meta-externalfetcher|Bytespider|DuckAssistBot|MistralAI-User|cohere-ai|YouBot|Diffbot|TelegramBot`;

// Sent with every page. No full Content-Security-Policy on purpose: the site
// loads payment, maps and several measuring tags, and a strict list would
// break one of them the day it changes. `frame-ancestors` alone already
// stops other sites from showing ours inside a frame (our own pages may).
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // nothing on the site uses these
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  htmlLimitedBots: new RegExp(`${NEXT_DEFAULT_HTML_LIMITED}|${SEARCH_AND_AI_BOTS}`, "i"),
  // @sparticuz/chromium's compressed binaries (bin/*.br) are loaded from a
  // computed path at runtime, so Next's static file tracer misses them —
  // without this, the PDF route's Chromium executablePath() 404s in prod.
  outputFileTracingIncludes: {
    "/api/proposals/\\[id\\]/pdf": ["./node_modules/@sparticuz/chromium/bin/**/*"],
    "/api/flight-return": ["./node_modules/@sparticuz/chromium/bin/**/*"],
  },
  // Addresses of the site that was on this domain before. Google still has
  // them (Search Console: "Not found (404)"), so the ones with a page here now
  // move to it for good. Matching ignores case (/home is also /Home), so a
  // source must never equal its destination in another case (/Quote → /quote
  // would loop). The rest (old admin, payment and sales pages) stay 404.
  async redirects() {
    const FULL_GUIDE = "/guide/" + encodeURIComponent("המדריך-המלא-לואל-טורנס");
    // Google shows people in Israel who search our name the English home page (Search Console,
    // 1-23.12.2026: 28 of its clicks, more than any Hebrew page), and that site has no way to Hebrew.
    // Someone whose browser reads Hebrew and who comes from a search engine gets the Hebrew page.
    // Links inside the site, shared links and crawlers (no Accept-Language) are not touched.
    const HEBREW_FROM_SEARCH = [
      { type: "header" as const, key: "accept-language", value: String.raw`(?:.*[,\s])?(?:he|iw)(?:[-,;\s].*)?` },
      { type: "header" as const, key: "referer", value: String.raw`(?:https?://(?:www\.)?(?:google\.[a-z.]+|bing\.com|duckduckgo\.com)|android-app://com\.google\.android\.googlequicksearchbox)(?:/.*)?` },
    ];
    return [
      { source: "/en", has: HEBREW_FROM_SEARCH, destination: "/", permanent: false },
      ...["about", "apartments", "val-thorens-weather"].map(p => ({ source: `/en/${p}`, has: HEBREW_FROM_SEARCH, destination: `/${p}`, permanent: false })),
      // www.skisharebook.com is the same site: one address for search engines
      { source: "/:path*", has: [{ type: "host", value: "www.skisharebook.com" }], destination: "https://skisharebook.com/:path*", permanent: true },
      { source: "/home", destination: "/", permanent: true },
      { source: "/PrivacyPolicy", destination: "/privacy", permanent: true },
      { source: "/termsandconditions", destination: "/terms", permanent: true },
      { source: "/ValThorensInfo", destination: FULL_GUIDE, permanent: true },
      { source: "/valthorens", destination: FULL_GUIDE, permanent: true },
      { source: "/cabins", destination: "/apartments", permanent: true },
      { source: "/SearchResults", destination: "/apartments", permanent: true },
      { source: "/LongTermApartments", destination: "/seasonaires", permanent: true },
      { source: "/PersonalArea", destination: "/my", permanent: true },
      { source: "/FlightBooking", destination: "/packages", permanent: true },
      { source: "/FlightForm", destination: "/packages", permanent: true },
      { source: "/EquipmentRental", destination: "/packages", permanent: true },
      { source: "/CabinManagement", destination: "/apartments", permanent: true },
      { source: "/BookingPayment", destination: "/apartments", permanent: true },
      { source: "/DepositPayment", destination: "/apartments", permanent: true },
      { source: "/ThankYou", destination: "/", permanent: true },
      { source: "/forecast", destination: "/val-thorens-weather", permanent: true },
      { source: "/GeneralInfo", destination: FULL_GUIDE, permanent: true },
      { source: "/ApartmentDetails", destination: "/apartments", permanent: true },
      { source: "/CabinBookingManagement", destination: "/apartments", permanent: true },
      { source: "/SkiShareCRM", destination: "/", permanent: true },
      { source: "/LeadManagement", destination: "/", permanent: true },
      { source: "/PaymentSimulator", destination: "/", permanent: true },
      { source: "/MayrhofenInfo", destination: "/guide", permanent: true },
      { source: "/PartyTicket", destination: "/guide/" + encodeURIComponent("אפרה-סקי-ומסעדות-בואל-טורנס"), permanent: true },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      {
        // serve the Apple App Site Association as JSON (Universal Links)
        source: "/.well-known/apple-app-site-association",
        headers: [{ key: "Content-Type", value: "application/json" }],
      },
      {
        // data endpoints are not pages: keep them out of search results
        source: "/api/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      // the English and French pages share the Hebrew root layout (<html lang="he">,
      // fixed in the browser): say their language in the response too (Bing reads it)
      { source: "/en", headers: [{ key: "Content-Language", value: "en" }] },
      { source: "/en/:path*", headers: [{ key: "Content-Language", value: "en" }] },
      { source: "/fr", headers: [{ key: "Content-Language", value: "fr" }] },
      { source: "/fr/:path*", headers: [{ key: "Content-Language", value: "fr" }] },
    ];
  },
};

export default nextConfig;
