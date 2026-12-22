import type { GuideFaq, GuideSection, GuideSource } from "@/lib/guides";
import { GUIDE_PAIRS, guidePair, type GuidePair, type Lang } from "./config";
import whenToGoEn from "./guides/when-to-go.en.json";
import whenToGoFr from "./guides/when-to-go.fr.json";
import apartmentPricesEn from "./guides/apartment-prices.en.json";
import apartmentPricesFr from "./guides/apartment-prices.fr.json";
import shortBreakEn from "./guides/short-break.en.json";
import shortBreakFr from "./guides/short-break.fr.json";
import skiPassEn from "./guides/ski-pass.en.json";
import skiPassFr from "./guides/ski-pass.fr.json";
import whereToStayEn from "./guides/where-to-stay.en.json";
import whereToStayFr from "./guides/where-to-stay.fr.json";
import gettingThereEn from "./guides/getting-there.en.json";
import gettingThereFr from "./guides/getting-there.fr.json";
import weatherEn from "./guides/weather.en.json";
import weatherFr from "./guides/weather.fr.json";
import pistesEn from "./guides/pistes.en.json";
import pistesFr from "./guides/pistes.fr.json";
import apresSkiEn from "./guides/apres-ski.en.json";
import apresSkiFr from "./guides/apres-ski.fr.json";
import familiesEn from "./guides/families.en.json";
import familiesFr from "./guides/families.fr.json";
import beginnersEn from "./guides/beginners.en.json";
import beginnersFr from "./guides/beginners.fr.json";
import packingEn from "./guides/packing.en.json";
import packingFr from "./guides/packing.fr.json";
import compareEn from "./guides/compare.en.json";
import compareFr from "./guides/compare.fr.json";
import groupsEn from "./guides/groups.en.json";
import groupsFr from "./guides/groups.fr.json";
import equipmentRentalEn from "./guides/equipment-rental.en.json";
import equipmentRentalFr from "./guides/equipment-rental.fr.json";
import skiLessonsEn from "./guides/ski-lessons.en.json";
import skiLessonsFr from "./guides/ski-lessons.fr.json";
import kosherEn from "./guides/kosher.en.json";
import kosherFr from "./guides/kosher.fr.json";
import fromIsraelEn from "./guides/from-israel.en.json";
import fromIsraelFr from "./guides/from-israel.fr.json";

/*
 * The guides of /en/guide and /fr/guide: one JSON file per guide and
 * language (lib/intl/guides/<key>.<lang>.json), with the same fields and the
 * same small markup as the Hebrew guides (lib/guides.ts): [text](/path) a
 * link, **text** bold. Each guide's address in each language, and its Hebrew
 * twin, are in GUIDE_PAIRS (lib/intl/config.ts). Server only.
 */

export type IntlGuide = {
  key: string;
  lang: Lang;
  title: string;
  metaTitle: string;
  description: string;
  keywords: string[];
  emoji: string;
  published: string;
  updated: string;
  intro: string;
  sections: GuideSection[];
  faqs: GuideFaq[];
  sources: GuideSource[];
};

export type IntlGuidePage = IntlGuide & { slug: string; pair: GuidePair };

const ALL: IntlGuide[] = [
  whenToGoEn, whenToGoFr, apartmentPricesEn, apartmentPricesFr, shortBreakEn, shortBreakFr, skiPassEn, skiPassFr,
  whereToStayEn, whereToStayFr, gettingThereEn, gettingThereFr, weatherEn, weatherFr,
  pistesEn, pistesFr, apresSkiEn, apresSkiFr, familiesEn, familiesFr, beginnersEn, beginnersFr, packingEn, packingFr, compareEn, compareFr, groupsEn, groupsFr, equipmentRentalEn, equipmentRentalFr, skiLessonsEn, skiLessonsFr, kosherEn, kosherFr, fromIsraelEn, fromIsraelFr,
] as IntlGuide[];

/** The guides in this language, in the order of GUIDE_PAIRS. */
export function intlGuides(lang: Lang): IntlGuidePage[] {
  return GUIDE_PAIRS.flatMap(pair => {
    const g = ALL.find(x => x.key === pair.key && x.lang === lang);
    return g ? [{ ...g, slug: pair[lang], pair }] : [];
  });
}

export function intlGuideBySlug(lang: Lang, slug: string): IntlGuidePage | undefined {
  const pair = guidePair(lang, slug);
  return pair ? intlGuides(lang).find(g => g.key === pair.key) : undefined;
}

/** The three guides under each guide: the closest topics. */
const RELATED: Record<string, string[]> = {
  "when-to-go": ["apartment-prices", "short-break", "ski-pass"],
  "apartment-prices": ["short-break", "when-to-go", "where-to-stay"],
  "short-break": ["apartment-prices", "ski-pass", "getting-there"],
  "ski-pass": ["apartment-prices", "pistes", "when-to-go"],
  "where-to-stay": ["apartment-prices", "getting-there", "apres-ski"],
  "getting-there": ["where-to-stay", "when-to-go", "apartment-prices"],
  weather: ["when-to-go", "apartment-prices", "getting-there"],
  pistes: ["ski-pass", "where-to-stay", "weather"],
  "apres-ski": ["where-to-stay", "apartment-prices", "pistes"],
  families: ["where-to-stay", "ski-pass", "when-to-go"],
  beginners: ["ski-pass", "pistes", "when-to-go"],
  packing: ["weather", "beginners", "families"],
  compare: ["ski-pass", "pistes", "where-to-stay"],
  groups: ["apres-ski", "ski-pass", "when-to-go"],
  "equipment-rental": ["beginners", "packing", "ski-pass"],
  "ski-lessons": ["beginners", "equipment-rental", "families"],
  kosher: ["from-israel", "where-to-stay", "apartment-prices"],
  "from-israel": ["kosher", "groups", "ski-pass"],
};

export function relatedIntlGuides(lang: Lang, key: string, n = 6): IntlGuidePage[] {
  const all = intlGuides(lang);
  const picked = (RELATED[key] ?? []).map(k => all.find(g => g.key === k)).filter((g): g is IntlGuidePage => !!g);
  for (const g of all) if (picked.length < n && g.key !== key && !picked.includes(g)) picked.push(g);
  return picked.slice(0, n);
}
