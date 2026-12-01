import type { MetadataRoute } from "next";

const SITE_URL = "https://skisharebook.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/admin", "/seller", "/api", "/auth", "/profile", "/my", "/go"] },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
