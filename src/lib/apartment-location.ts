/*
 * Location facts inside an apartment description.
 *
 * The agency's descriptions end with plain lines such as "קרוב לכל השירותים…",
 * "גישה ישירה למסלולים." or "חנות השכרת סקי Skiset נמצאת 50 מטר מהמגורים."
 * `splitLocation` moves those lines out of the text so the page can show them
 * in a location section. It only ever moves whole lines, unchanged: the lines
 * that move plus the lines that stay are exactly the original lines.
 * A line that isn't clearly about location stays where it is.
 */

export type LocationKind = "place" | "slopes" | "services" | "ski-shop";
export type LocationLine = { kind: LocationKind; text: string };

// a line this long is a paragraph, not a one-fact line
const MAX_LINE = 160;

// the rental shop (brands as the agency writes them, including its own misspellings)
const SKI_SHOP = /skiset|goitschel|goistchel|סקיסט|חנות(ות)? (ה)?(שכרת|השכרת)/i;
// lines about the flat itself, even when they mention a place word ("ממוקמת בקומת קרקע")
const ABOUT_THE_FLAT = /^(דירה|דירת|סטודיו|מושלמת|מתאימ|אם )|עם גלריה|גובה|נוף|קומ(ה|ת)|מעלית|מרפסת|חדר |מיטה|מיטות|מטבח|אינטרנט|wifi|wi-fi|חיות|בעלי חיים|חניה|פונה|הפונה|מצעים|מגבות|ניקיון|סאונה|ג'קוזי|רישום/i;
const SLOPES = /מסלול|מדרון|בסקי עד|בסקי לבניין|רכבל/;
const SERVICES = /קרוב ל|קרובה ל|בקרבת|מרכז (ה)?(קניות|ספורט|מסחרי|האתר|העיירה)|גלרי(ית|ות|ה המסחרית|ה:)|גלריה המסעדות|חנויות|תחנת האוטובוס|שירותי |שירותים כוללים|דקות הליכה|קולנוע|מיני קלאב|מועדון ילדים|בית ספר לסקי|לשכת תיירות|סופרמרקט|מאפייה|ממרכז/;
const PLACE = /רובע|שכונ(ת|ה)|בחלק (ה)?(עליון|תחתון)|בחלק העליון|בכניסה לאתר|בלב (ה)?(אתר|עיירה|כפר)|ממוקמ|מיקום (מרכזי|שקט|מצוין|יוצא דופן|מועדף)/;
// a sentence that continues the previous line ("וכן כל שירותי האתר…")
const CONTINUES = /^(וכן|וגם|גם|הוא|היא|שם|יש בו|יש בה)\s/;

function kindOf(line: string): LocationKind | null {
  if (line.length > MAX_LINE || line.includes("•")) return null;
  if (line.endsWith(":")) return null; // a heading belongs with the text under it
  if (SKI_SHOP.test(line)) return "ski-shop";
  if (ABOUT_THE_FLAT.test(line)) return null;
  if (SERVICES.test(line)) return "services"; // also for lines that list shops and lifts together
  if (SLOPES.test(line)) return "slopes";
  if (PLACE.test(line)) return "place";
  return null;
}

/** the description without its location lines, and those lines in their original order */
export function splitLocation(description: string | null | undefined): { lines: LocationLine[]; rest: string } {
  const text = description ?? "";
  const lines: LocationLine[] = [];
  const kept: string[] = [];
  let prevMoved = false;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const kind = line ? kindOf(line) : null;
    // a line that only continues one we moved goes along, if it is about location too
    if (kind && (!CONTINUES.test(line) || prevMoved)) {
      lines.push({ kind, text: line });
      prevMoved = true;
      continue;
    }
    if (line) prevMoved = false;
    kept.push(raw);
  }
  // removing lines can leave blank runs; collapse them, keep every kept line
  const rest = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { lines, rest: lines.length ? rest : text };
}

/** a line without its leading emoji and closing full stop */
export const cleanLine = (t: string) => t.replace(/^[^\p{L}\p{N}"'(]+/u, "").replace(/[.\s]+$/, "");

// "נמצאות בגלריית פקלה" after the shops line is still about the shops
const ABOUT_PREV = /^(וכן|וגם|הוא|היא|שם|החנות|נמצאת|נמצאות)\s/;
const ABOUT_PREV_SHOP = /^ממוקמ(ת|ות) (ב|למרגלות |מול )/;
const ROW_ORDER: LocationKind[] = ["place", "slopes", "services", "ski-shop"];

export type LocationRow = { kind: LocationKind; texts: string[] };

/** one row per subject, in a fixed order; sentences keep their order inside a row */
export function locationRows(lines: LocationLine[]): LocationRow[] {
  const rows = new Map<LocationKind, string[]>();
  let prev: LocationKind | null = null;
  for (const l of lines) {
    const text = cleanLine(l.text);
    const follows: boolean = prev !== null && (ABOUT_PREV.test(text) || (prev === "ski-shop" && ABOUT_PREV_SHOP.test(text)));
    const kind: LocationKind = follows && prev ? prev : l.kind;
    const texts = rows.get(kind) ?? [];
    if (!texts.includes(text)) texts.push(text);
    rows.set(kind, texts);
    prev = kind;
  }
  return ROW_ORDER.flatMap(kind => (rows.has(kind) ? [{ kind, texts: rows.get(kind)! }] : []));
}

// what each quarter label on the page already says, as the descriptions write it
const QUARTER_WORDS: Record<string, string> = {
  Caron: "בלב קארון קרון caron העיירה הכפר",
  Péclet: "בחלק בחלקו העליון פקלה פקל péclet",
  Arolles: "בכניסה ארול ארולס arolles",
  Slalom: "סלאלום השקטה השקט",
  Balcons: "הבלקונים הבלקון balcons השקטה",
  Soleil: "בחלק התחתון סוליי soleil",
};
const PLACE_WORDS = "של אתר האתר הסקי הנופש ואל טורנס רובע ברובע שכונת בשכונת";

/** true when a line only says the building and quarter the page already shows */
export function repeatsPlace(text: string, quarter: string | null): boolean {
  const known = quarter && QUARTER_WORDS[quarter];
  if (!known || /\d/.test(text)) return false;
  const tail = text.match(/^(?:(?:ה?בניין|בניין המגורים|רזידנס|ה?מתחם|ה?מגורים|מגורי|שאלה)[\s:,].{0,50}?)?(?:ממוקמ?(?:ם|ים))\s+(.+)$/)?.[1];
  if (!tail) return false;
  const words = new Set(`${known} ${PLACE_WORDS}`.split(" "));
  return (tail.toLowerCase().match(/[\p{L}']+/gu) ?? []).every(w => words.has(w));
}

/** without the lines that only repeat the building and quarter; one that the next sentence leans on ("הוא מול המסלולים") stays */
export const withoutRepeats = (texts: string[], quarter: string | null) =>
  texts.filter((t, i) => !repeatsPlace(t, quarter) || ABOUT_PREV.test(texts[i + 1] ?? ""));
