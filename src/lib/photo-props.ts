/*
 * The apartment page's photos in the browser. The list of small copies stays
 * on the server (lib/gallery-thumbs.ts); the page passes only its own few.
 */
export type PhotoThumbs = Record<string, { src: string; srcSet: string }>;

/** <img> props for a photo on the apartment page: the small copy when there is one */
export function photoProps(thumbs: PhotoThumbs | undefined, url: string, sizes: string) {
  const t = thumbs?.[url];
  return t ? { ...t, sizes } : { src: url };
}
