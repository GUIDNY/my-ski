/*
 * Runs after `next build`: a page with a Hebrew address must be fully static.
 * With a revalidate time (its own, or from a timed cache anywhere in its data)
 * Next rebuilds it on the server and puts the address in a header, Hebrew is
 * not allowed there, and the page answers 500. On 22.12.2026 that took 65
 * guides away from Google for about ten minutes. A failed build keeps the
 * previous version live.
 */
import { readFileSync } from "node:fs";

const { routes } = JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8"));
const hebrew = Object.entries(routes).filter(([path]) => /[^\x00-\x7F]/.test(decodeURIComponent(path)));
const timed = hebrew.filter(([, r]) => r.initialRevalidateSeconds !== false);
if (!hebrew.length || timed.length) {
  console.error(hebrew.length ? `Hebrew pages with a revalidate time (they would answer 500):\n${timed.map(([p, r]) => `  ${decodeURIComponent(p)} (${r.initialRevalidateSeconds}s)`).join("\n")}` : "No prerendered Hebrew pages found: are the guides still static?");
  process.exit(1);
}
console.log(`${hebrew.length} Hebrew pages, all static`);
