import { test } from "node:test";
import assert from "node:assert/strict";
import { locationRows, repeatsPlace, splitLocation, withoutRepeats } from "./apartment-location.ts";
import { RESIDENCE_SPOTS, VAL_THORENS_BOUNDS as B } from "./residence-coords.ts";

const DIAMANT = `דירה משופצת ברמה גבוהה.
3 חדרים יפים, 44 מ"ר, מתאימה ל-6 אנשים.
קומה ראשונה עם מעלית.
מרפסת הפונה למזרח.
שירותים נפרדים.
חיות מחמד אסורות.
המגורים: שאלה דיאמנט ממוקם בלב האתר, רובע קארון.
קרוב לכל השירותים: לשכת תיירות, בתי ספר ונקודת מפגש סקי, באולינג, חנויות ומסעדות.
מגורים ברמה גבוהה.
גישה ישירה למסלולים.
חנות השכרת סקי Skiset (GS2) נמצאת 50 מטר מהמגורים.`;

test("moves the location lines of the agency example, whole and in order", () => {
  const { lines, rest } = splitLocation(DIAMANT);
  assert.deepEqual(lines.map(l => l.kind), ["place", "services", "slopes", "ski-shop"]);
  assert.ok(lines[0].text.startsWith("המגורים: "));
  assert.ok(rest.includes("מגורים ברמה גבוהה.") && rest.includes("קומה ראשונה עם מעלית."));
  assert.ok(!rest.includes("רובע קארון") && !rest.includes("Skiset"));
});

test("never loses or changes a line", () => {
  const { lines, rest } = splitLocation(DIAMANT);
  const norm = (s: string[]) => s.map(x => x.trim()).filter(Boolean).sort();
  assert.deepEqual(norm([...lines.map(l => l.text), ...rest.split("\n")]), norm(DIAMANT.split("\n")));
});

test("lines about the flat that mention a place word stay", () => {
  const d = "ממוקמת בקומת קרקע.\nדירת 2 חדרים עם גלריה, 30 מ\"ר.\nהשירותים נפרדים.\nבבניין: חדר משחקים, מסעדה, בר, חנות ספורט.\nנוף פתוח ויפה למסלולים.";
  const r = splitLocation(d);
  assert.equal(r.lines.length, 0);
  assert.equal(r.rest, d);
});

test("a long paragraph is left alone, empty input is fine", () => {
  const p = "דירה מרווחת לעד 6 אנשים בלב ואל טורנס, בבניין Les Olympiades, אחד המיקומים הכי מרכזיים בכפר. יוצאים מהבניין ישר למסלול, וחוזרים בסקי עד הבית. המסעדות, הברים והסופרמרקטים נמצאים כמה דקות הליכה.";
  assert.equal(splitLocation(p).lines.length, 0);
  assert.deepEqual(splitLocation(null), { lines: [], rest: "" });
  assert.deepEqual(splitLocation(""), { lines: [], rest: "" });
});

test("every stored building point is inside Val Thorens", () => {
  for (const [name, s] of Object.entries(RESIDENCE_SPOTS)) {
    assert.ok(s.lat > B.south && s.lat < B.north && s.lon > B.west && s.lon < B.east, name);
    assert.match(s.osm, /^(way|node|relation)\/\d+$/);
  }
});

test("a heading line stays with the text under it", () => {
  const text = "📍 מיקום מרכזי במיוחד:\nשתי דקות מהכול";
  assert.deepEqual(splitLocation(text), { lines: [], rest: text });
});

test("rows group by subject, and a sentence about the shop stays with the shop", () => {
  const rows = locationRows([
    { kind: "ski-shop", text: "חנויות SKISET הקרובות ביותר: סנוברי ו-GS1." },
    { kind: "services", text: "נמצאות בגלריית פקלה." },
    { kind: "slopes", text: "✅ גישה ישירה למסלולים." },
  ]);
  assert.deepEqual(rows, [
    { kind: "slopes", texts: ["גישה ישירה למסלולים"] },
    { kind: "ski-shop", texts: ["חנויות SKISET הקרובות ביותר: סנוברי ו-GS1", "נמצאות בגלריית פקלה"] },
  ]);
});

test("only lines that add nothing to the building and quarter are repeats", () => {
  assert.ok(repeatsPlace("המגורים: שאלה דיאמנט ממוקם בלב האתר, רובע קארון", "Caron"));
  assert.ok(!repeatsPlace("ממוקם בלב האתר, רובע קארון", null));
  assert.ok(!repeatsPlace("ממוקם בלב אתר הסקי, בכיכר קארון", "Caron"));
  assert.ok(!repeatsPlace("ממוקם בחלק התחתון של האתר, רובע Soleil - MACHU", "Soleil"));
  assert.ok(!repeatsPlace("ממוקם בכניסה לאתר, רובע ארולס", "Péclet"));
  const leaned = ["הבניין Silveralp ממוקם בחלק התחתון של האתר, רובע Soleil", "הוא מול המסלולים"];
  assert.deepEqual(withoutRepeats(leaned, "Soleil"), leaned);
});
