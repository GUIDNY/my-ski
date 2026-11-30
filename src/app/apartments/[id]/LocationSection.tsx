import type { ReactNode } from "react";
import type { Apartment } from "@/types";
import { IconExternal, IconMountain, IconPin, IconSignpost, IconStore } from "@/components/Icons";
import { btn, h2 } from "@/components/ui";
import { placeOf, QUARTER_HE } from "@/lib/residences";
import { locationRows, withoutRepeats, type LocationKind, type LocationLine } from "@/lib/apartment-location";
import { googleMapsPointUrl, googleMapsSearchUrl, osmEmbedUrl, spotOf } from "@/lib/residence-coords";

const KIND_ICON: Record<LocationKind, ReactNode> = {
  place: <IconPin size={22} />,
  slopes: <IconMountain size={22} />,
  services: <IconSignpost size={22} />,
  "ski-shop": <IconStore size={22} />,
};

/**
 * "מיקום": one panel with the building and quarter, the location lines moved
 * out of the description (see apartment-location.ts) and a tall map beside
 * them (under them on a phone). The pin is only for buildings with a confirmed
 * OpenStreetMap point (residence-coords.ts); the rest get a link that is
 * labelled as a search. For our own apartments only the building shows, never
 * a number or an entrance. `mapEmbed`/`mapLink` are the map the admin saved
 * for this apartment, which wins when there is one.
 */
export default function LocationSection({ apt, lines, mapEmbed, mapLink, title }: {
  apt: Apartment; lines: LocationLine[]; mapEmbed: string | null; mapLink: string | null; title: string;
}) {
  const { residence, quarter } = placeOf(apt);
  const spot = spotOf(residence);
  const rows = locationRows(lines)
    .map(r => (r.kind === "place" && residence ? { ...r, texts: withoutRepeats(r.texts, quarter) } : r))
    .filter(r => r.texts.length > 0);

  const quarterLabel = quarter ? QUARTER_HE[quarter].replace(" (", ", ").replace(")", "") : null;
  const hasMap = !!(mapEmbed || spot);
  const hasDetails = !!(residence || quarter || rows.length);
  const twoCols = hasMap && rows.length > 0; // with no rows the map takes the full width

  // an admin embed without its own link has no button: its map opens Google Maps itself
  const link = mapLink ? { href: mapLink, label: "לפתוח ב-Google Maps" }
    : mapEmbed ? null
    : spot ? { href: googleMapsPointUrl(spot), label: "לפתוח ב-Google Maps" }
    : residence ? { href: googleMapsSearchUrl(residence), label: "חיפוש הבניין ב-Google Maps" }
    : null;

  return (
    <section id="location" aria-labelledby="location-title"
      className="scroll-mt-[132px] md:scroll-mt-[150px] rounded-card border border-line bg-soft p-4 sm:p-6 md:p-7">
      <h2 id="location-title" className={h2}>מיקום</h2>
      <p className="mt-1.5 text-[15px] md:text-[16px] text-muted leading-relaxed">
        ואל טורנס, הכפר הגבוה באירופה (2,300 מ&apos;), עם יציאה ישירה ל-600 ק&quot;מ מסלולים של שלושת העמקים.
      </p>

      {(hasDetails || hasMap || link) && (
        <div className={`mt-5 grid gap-4 ${twoCols ? "md:grid-cols-2 md:grid-rows-[1fr_auto] md:gap-x-6" : ""}`}>
          {hasDetails && (
            <div className="min-w-0">
              {(residence || quarterLabel) && (
                <div className="flex items-center gap-3.5 rounded-2xl bg-accent-soft p-4">
                  <span aria-hidden="true" className="shrink-0 w-11 h-11 rounded-full bg-white text-accent flex items-center justify-center"><IconPin size={22} /></span>
                  <div className="min-w-0">
                    {residence && (
                      <div className="font-display font-bold text-[19px] md:text-[22px] text-ink leading-snug">
                        {apt.source === "la_cime" ? "מגורים" : "בניין"} <bdi>{residence}</bdi>
                      </div>
                    )}
                    {quarterLabel && <div className="text-[15px] md:text-[16px] text-body">{quarterLabel}</div>}
                  </div>
                </div>
              )}
              {rows.length > 0 && (
                <ul className="divide-y divide-line px-1 pt-1">
                  {rows.map(r => (
                    <li key={r.kind} className="flex items-start gap-4 py-3.5">
                      <span className="shrink-0 mt-0.5 text-accent" aria-hidden="true">{KIND_ICON[r.kind]}</span>
                      <div className="min-w-0 flex flex-col gap-1 text-[16px] leading-[1.55] text-body">
                        {r.texts.map(t => <p key={t}>{t}</p>)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {hasMap && (
            <div className={`relative h-[260px] overflow-hidden rounded-2xl border border-line bg-soft-2 ${twoCols ? "md:col-start-2 md:row-start-1 md:row-span-2 md:h-full md:min-h-[360px]" : "md:h-[360px]"}`}>
              <iframe src={mapEmbed ?? osmEmbedUrl(spot!)} loading="lazy" referrerPolicy="strict-origin-when-cross-origin"
                title={mapEmbed ? `המיקום של ${title} במפה` : `מפה: מיקום הבניין ${residence} בואל טורנס`}
                className="absolute inset-0 w-full h-full border-0" />
            </div>
          )}

          {link && (
            <a href={link.href} target="_blank" rel="noopener noreferrer"
              className={`${btn.primary} w-full ${twoCols ? "md:col-start-1 md:row-start-2" : "md:w-fit"}`}>
              {link.label}
              <span aria-hidden="true" className="inline-flex"><IconExternal size={18} /></span>
            </a>
          )}
        </div>
      )}

      {!mapEmbed && spot && (
        <p dir="ltr" className="mt-2 text-[12px] text-muted text-left">
          © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap</a> contributors
        </p>
      )}
    </section>
  );
}
