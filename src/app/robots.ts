import type { MetadataRoute } from "next";

const SITE_URL = "https://skisharebook.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/admin", "/seller", "/api", "/auth", "/profile", "/my", "/go",
        // Search Console, 22.12.2026: only 8% of Google's crawling reached pages. Fonts (a new
        // address on every deploy) and the router's prefetch files took much of the rest.
        "/*.woff2", "/*_rsc="] },
    ],
    sitemap: [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/sitemap-apartments.xml`],
  };
}
