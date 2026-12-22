import { SITE } from "@/lib/site";

/*
 * Prices for the Hebrew guides, read once while the site is built from the
 * live site's own API (/api/week-prices, /api/package-prices), our apartments
 * included. Why not loadWeekPrices(true) / loadPackageWeeks(): they read our
 * calendar through a timed cache, a timed cache makes the page rebuild on the
 * server, and a page with a Hebrew address then answers 500 (22.12.2026). So:
 * no `cache` and no `revalidate` here, ever. The browser refreshes the numbers.
 */
const asked = new Map<string, Promise<unknown>>();

/** null when the live site doesn't answer: the page then falls back to the agency weeks from the database */
export async function builtPrices<T extends { asOf: string; weeks: unknown[] }>(path: string): Promise<T | null> {
  if (!asked.has(path)) asked.set(path, fetch(`${SITE}${path}`, { signal: AbortSignal.timeout(20_000) }).then(r => (r.ok ? r.json() : null)).catch(() => null));
  const d = (await asked.get(path)) as (T & { ok?: boolean }) | null;
  return d?.ok && Array.isArray(d.weeks) && d.weeks.length > 0 && typeof d.asOf === "string" ? ({ asOf: d.asOf, weeks: d.weeks } as unknown as T) : null;
}
