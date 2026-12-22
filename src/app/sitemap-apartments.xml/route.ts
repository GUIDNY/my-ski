import { aptPath } from "@/lib/apartment-url";
import { alternatesFor } from "@/lib/intl/metadata";
import { siteUrl } from "@/lib/site";
import { createServerClient } from "@/lib/supabase-server";

// The agency apartments (La Cime), apart from the main sitemap: about 800 similar
// addresses that would otherwise hide the 130 pages that matter. The list changes
// with the daily sync, so it is rebuilt every hour.
export const revalidate = 3600;

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export async function GET() {
  const { data, error } = await createServerClient().from("apartments")
    .select("id, name, type, max_guests").eq("available", true).not("source", "is", null);
  // an error, never an empty list: Google would read that as "all of them are gone"
  if (error) return new Response("temporarily unavailable", { status: 503 });
  const urls = (data ?? []).flatMap(a => {
    const p = aptPath(a);
    const links = Object.entries(alternatesFor(p))
      .map(([lang, href]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${xml(String(href))}"/>`).join("");
    return [p, `/en${p}`, `/fr${p}`].map(u => `<url><loc>${xml(siteUrl(u))}</loc>${links}</url>`);
  });
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
