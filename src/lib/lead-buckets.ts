/*
 * The lead groups the seller home counts and the leads screen filters by (?f=…),
 * from real lead fields only. Safe in the browser.
 *   open      not closed (no order, not won, not lost)
 *   new       first message today (Israel time)
 *   hot       open, wrote in the last 3 days, and got a quote or asked for a person
 *   cold      open and silent for more than 7 days
 *   needs     the bot asked for a person (or a person is in the chat now)
 *   followup  got a quote 2–10 days ago and hasn't ordered: time to check in
 */
export type BucketLead = { status: string; live?: boolean; order?: unknown; quotes?: number; firstAt?: string; lastAt?: string; owner?: string | null };
export const BUCKETS = ["mine", "free", "new", "open", "hot", "cold", "needs", "followup"] as const;
export type Bucket = (typeof BUCKETS)[number];
export const BUCKET_LABEL: Record<Bucket, string> = {
  mine: "שלי", free: "פנויים", new: "חדשים היום", open: "פתוחים", hot: "חמים", cold: "קרים", needs: "מחכים לאדם", followup: "לחזור אליהם",
};

/** n8n writes "2026-11-04 21:47" in Israel time */
export const leadAt = (s?: string) => {
  const v = String(s || "");
  if (!v) return 0;
  const t = Date.parse(v.includes("T") ? v : v.replace(" ", "T") + ":00+02:00");
  return isNaN(t) ? 0 : t;
};
const israelDay = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
const DAY = 864e5;

export const isOpen = (l: BucketLead) => !l.order && l.status !== "won" && l.status !== "lost";

export function inBucket(l: BucketLead, b: Bucket, now = Date.now()): boolean {
  const last = leadAt(l.lastAt);
  switch (b) {
    case "mine": return !!l.owner;
    case "free": return !l.owner;
    case "new": return !!leadAt(l.firstAt) && israelDay(leadAt(l.firstAt)) === israelDay(now);
    case "open": return isOpen(l);
    case "hot": return isOpen(l) && !!last && now - last <= 3 * DAY && ((l.quotes ?? 0) > 0 || l.status === "needs_idan" || !!l.live);
    case "cold": return isOpen(l) && !!last && now - last > 7 * DAY;
    case "needs": return isOpen(l) && (l.status === "needs_idan" || !!l.live);
    case "followup": return isOpen(l) && (l.quotes ?? 0) > 0 && !!last && now - last >= 2 * DAY && now - last <= 10 * DAY;
  }
}
