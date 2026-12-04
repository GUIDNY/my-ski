import FIRST from "./thumbs.json";
import MORE from "./gallery-thumbs.json";
import type { PhotoThumbs } from "./photo-props";

/*
 * Smaller copies of an apartment's first three photos, for the apartment
 * page (scripts/thumbs.mjs makes them before every build). Only for the
 * server: the page hands the few entries it needs to the photo parts, so
 * the browser never downloads the whole list. The full-screen viewer keeps
 * the originals.
 */
const first = FIRST as Record<string, Record<string, string>>;
const more = MORE as Record<string, Record<string, string>>;


export function galleryThumbs(images: string[] | null | undefined): PhotoThumbs {
  const out: PhotoThumbs = {};
  for (const url of (images ?? []).slice(0, 3)) {
    const t = first[url] ?? more[url];
    if (t?.["480"] && t["960"]) out[url] = { src: t["960"], srcSet: `${t["480"]} 480w, ${t["960"]} 960w` };
  }
  return out;
}
