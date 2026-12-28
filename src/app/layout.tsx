import type { Metadata, Viewport } from "next";
import { heeboVariables } from "./heebo";
import { siteFontVariables } from "./site-fonts";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";
import Footer from "@/components/Footer";
import ChromeGate from "@/components/ChromeGate";
import CookieConsent from "@/components/CookieConsent";
import DeepLinkHandler from "@/components/DeepLinkHandler";
import AiConcierge from "@/components/AiConcierge";
import WhatsAppFloat from "@/components/WhatsAppFloat";
import OpenAIPixel from "@/components/OpenAIPixel";
import { Analytics } from "@vercel/analytics/next";
import AnalyticsConsent from "@/components/AnalyticsConsent";
import MetaPixel from "@/components/MetaPixel";
import GoogleAdsTag from "@/components/GoogleAdsTag";
import ClarityTag from "@/components/ClarityTag";
import Attribution from "@/components/Attribution";
import { SITE_LD, ldJson } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL("https://skisharebook.com"),
  // pages set their own title, description, canonical and share preview
  // (src/lib/page-meta.ts); these are only the fallbacks
  title: "SkiShare: חופשת סקי בואל טורנס",
  description: "חופשות סקי בואל טורנס בעברית: דירות לחבר'ה ולזוגות, סקי פס, הסעה משדה התעופה וציוד. כל אחד מהחבורה משלם את החלק שלו.",
  icons: {
    icon: [
      { url: "/favicon.png", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  // no og:url here: a page that forgot its own would point at the home page
  openGraph: {
    type: "website",
    siteName: "SkiShare",
    title: "SkiShare: חופשת סקי בואל טורנס",
    description: "דירות לחבר'ה ולזוגות בואל טורנס, ומוסיפים סקי פס, הסעה וציוד.",
    locale: "he_IL",
    images: [{ url: "/api/og/page?path=%2F", width: 1200, height: 630, type: "image/jpeg", alt: "SkiShare · Val Thorens" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "SkiShare: חופשת סקי בואל טורנס",
    description: "דירות לחבר'ה ולזוגות בואל טורנס, ומוסיפים סקי פס, הסעה וציוד.",
    images: ["/api/og/page?path=%2F"],
  },
  // iOS Smart App Banner — Safari shows "Open in app" if installed, else App Store
  itunes: { appId: "6782095727" },
};

// No maximumScale before this: on the iOS App Store app (Capacitor WKWebView,
// see capacitor.config.ts), focusing any control with a sub-16px computed
// font triggers WebKit's automatic zoom-to-focused-element, and inside a
// native WebView (no Safari chrome/pinch-reset) that reads as the whole
// screen suddenly blowing up huge with no way back — this is what was
// reported for the AI concierge launcher/chat inputs.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

const TRANSLATE_GUARD = `(function(){var N=window.Node&&Node.prototype;if(N&&!N.__gt){N.__gt=1;var r=N.removeChild,i=N.insertBefore;`
  + `N.removeChild=function(c){return c&&c.parentNode!==this?c:r.apply(this,arguments)};`
  + `N.insertBefore=function(n,f){return f&&f.parentNode!==this?n:i.apply(this,arguments)}}})()`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The English and French site (/en, /fr) sets lang/dir to its own before the
    // first paint (components/intl/IntlShell.tsx), hence suppressHydrationWarning.
    <html
      lang="he"
      dir="rtl"
      suppressHydrationWarning
      className={`${siteFontVariables} ${heeboVariables} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* A browser's page translation (Chrome's Google Translate) moves the text into its own <font>
            elements, and React crashed the page when it later removed or inserted next to them
            (28.12.2026: a customer opened his quote translated to English and got "This page couldn't load").
            Ignore those two calls instead of throwing; the same guard as components/intl/IntlShell.tsx. */}
        <script dangerouslySetInnerHTML={{ __html: TRANSLATE_GUARD }} />
        {/* points AI tools at the facts file (React moves this link into <head>) */}
        <link rel="alternate" type="text/markdown" href="/llms.txt" title="SkiShare facts for AI assistants" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(SITE_LD) }} />
        <SiteHeader />
        <div className="flex-1 flex flex-col">{children}</div>
        <ChromeGate hide={["/admin", "/seller", "/quote/print", "/en", "/fr"]}><Footer /></ChromeGate>
        <DeepLinkHandler />
        <AiConcierge />
        <WhatsAppFloat />
        <CookieConsent />
        <AnalyticsConsent />
        <OpenAIPixel />
        <Analytics />
        <GoogleAdsTag />
        <MetaPixel />
        <ClarityTag />
        <Attribution />
      </body>
    </html>
  );
}
