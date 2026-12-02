/*
 * The lead groups the seller home counts and the leads screen filters by (?f=…),
 * from real lead fields only. Safe in the browser.
 *   open      not closed (no order, not won, not lost)
 *   recent    wrote in the last 5 days (what the home shows first)
 *   old       open and silent for more than 7 days (the leads screen keeps them apart)
 *   new       first message today (Israel time)
 *   hot       open, wrote in the last 3 days, and got a quote or asked for a person
 *   cold      open and silent for more than 7 days
 *   needs     the bot asked for a person (or a person is in the chat now), in the last 5 days
 *   followup  got a quote, last wrote 2–5 days ago and hasn't ordered: time to check in
 */
export type BucketLead = { status: string; live?: boolean; order?: unknown; quotes?: number; firstAt?: string; lastAt?: string; owner?: string | null; lastMessage?: string };
/** the customer's last words say no ("לצערי לא תודה"): never hot, never a task */
const DECLINED = /לא\s*תודה|לא\s*רלוונטי|ירד\s*מהפרק|כבר\s*(סגרנו|הזמנו)|סגרנו\s*(עם|במקום)|no\s*thanks|not\s*interested/i;
export const declined = (l: BucketLead) => DECLINED.test(String(l.lastMessage || ""));
export const BUCKETS = ["mine", "free", "new", "open", "recent", "old", "hot", "cold", "needs", "followup"] as const;
export type Bucket = (typeof BUCKETS)[number];
export const BUCKET_LABEL: Record<Bucket, string> = {
  mine: "שלי", free: "פנויים", new: "חדשים היום", open: "פתוחים", recent: "מ-5 הימים האחרונים", old: "לפני יותר משבוע", hot: "חמים", cold: "קרים", needs: "מחכים לאדם", followup: "לחזור אליהם",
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
/** what counts as "lately" on the home and in the leads list */
export const RECENT_DAYS = 5;

export const isOpen = (l: BucketLead) => !l.order && l.status !== "won" && l.status !== "lost";
const live = (l: BucketLead) => isOpen(l) && !declined(l);

export function inBucket(l: BucketLead, b: Bucket, now = Date.now()): boolean {
  const last = leadAt(l.lastAt);
  switch (b) {
    case "mine": return !!l.owner;
    case "free": return !l.owner;
    case "new": return !!leadAt(l.firstAt) && israelDay(leadAt(l.firstAt)) === israelDay(now);
    case "open": return isOpen(l);
    case "recent": return !!last && now - last <= RECENT_DAYS * DAY;
    case "old": return isOpen(l) && !!last && now - last > 7 * DAY;
    case "hot": return live(l) && !!last && now - last <= 3 * DAY && ((l.quotes ?? 0) > 0 || l.status === "needs_idan" || !!l.live);
    case "cold": return isOpen(l) && !!last && now - last > 7 * DAY;
    case "needs": return live(l) && (l.status === "needs_idan" || !!l.live) && !!last && now - last <= RECENT_DAYS * DAY;
    case "followup": return live(l) && (l.quotes ?? 0) > 0 && !!last && now - last >= 2 * DAY && now - last <= RECENT_DAYS * DAY;
  }
}
