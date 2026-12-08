import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Manager shifts (who covers Airbnb and the business, Sunday to Saturday).
 * Kept like the coupons list: the latest sync_log row with job='shifts'.
 * One save changes one week; the server merges it into the latest document,
 * so two people editing different weeks don't overwrite each other.
 */
export const SHIFT_PEOPLE = ["גינדי", "עמית"] as const;
export const SHIFT_DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"] as const;
export const SHIFT_STATUSES = ["", "on", "part", "off", "sick"] as const;
export type ShiftStatus = (typeof SHIFT_STATUSES)[number];
export type ShiftCell = { status: ShiftStatus; note: string };
/** person -> 7 cells (Sunday..Saturday); weeks saved with 5 are padded on read */
export type ShiftWeek = Record<string, ShiftCell[]>;
/** Sunday date (YYYY-MM-DD) -> week */
export type ShiftDoc = Record<string, ShiftWeek>;

const KEEP_WEEKS = 30;

export const isWeekKey = (s: unknown): s is string => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T12:00:00Z");
  return !isNaN(d.getTime()) && d.getUTCDay() === 0;
};

export function cleanWeek(raw: unknown): ShiftWeek {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: ShiftWeek = {};
  for (const p of SHIFT_PEOPLE) {
    const cells = Array.isArray(src[p]) ? (src[p] as unknown[]) : [];
    out[p] = SHIFT_DAYS.map((_, i) => {
      const c = (cells[i] && typeof cells[i] === "object" ? cells[i] : {}) as Partial<ShiftCell>;
      const status = (SHIFT_STATUSES as readonly string[]).includes(String(c.status || "")) ? (String(c.status || "") as ShiftStatus) : "";
      return { status, note: String(c.note || "").slice(0, 200) };
    });
  }
  return out;
}

export async function readShifts(db: SupabaseClient): Promise<ShiftDoc> {
  const { data } = await db.from("sync_log").select("detail").eq("job", "shifts")
    .order("id", { ascending: false }).limit(1).maybeSingle();
  const weeks = (data?.detail as { weeks?: ShiftDoc } | null)?.weeks;
  return weeks && typeof weeks === "object" ? weeks : {};
}

export async function saveShiftWeek(db: SupabaseClient, week: string, data: ShiftWeek): Promise<ShiftDoc> {
  const weeks = { ...(await readShifts(db)), [week]: data };
  const keep = Object.keys(weeks).sort().slice(-KEEP_WEEKS);
  const trimmed: ShiftDoc = {};
  for (const k of keep) trimmed[k] = weeks[k];
  await db.from("sync_log").insert({ job: "shifts", ok: true, detail: { weeks: trimmed } });
  return trimmed;
}
