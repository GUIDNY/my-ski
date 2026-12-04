import { NextResponse, type NextRequest } from "next/server";
import { aptIdOf, aptSegment } from "@/lib/apartment-url";

/*
 * Apartment addresses, before the page starts (once it streams, the status
 * can no longer change: the page could only say "not found" inside a 200).
 *
 * 1. Old addresses (/apartments/<id>, /en/apartments/<id>) move for good to
 *    the readable one (lib/apartment-url) with a real 308, dates and guests
 *    kept.
 * 2. An address of no apartment (no id in it, or an apartment that is gone)
 *    answers 404. The page itself still draws the "not found" screen.
 *
 * Apartments seen once are remembered, so a normal visit asks the database
 * nothing here. On any database problem the page decides, as before.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const known = new Set<string>();

type Row = { id: string; name: string; type: string; max_guests: number };

async function findApt(id: string): Promise<Row | null> {
  const r = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/apartments?id=eq.${id}&select=id,name,type,max_guests`,
    { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! }, signal: AbortSignal.timeout(3000) },
  );
  if (!r.ok) throw new Error(`database answered ${r.status}`);
  const [apt] = await r.json();
  return apt ?? null;
}

// the same address with a 404 status: the page shows its own "not found"
const missing = (req: NextRequest) => NextResponse.rewrite(req.nextUrl, { status: 404 });

export async function proxy(req: NextRequest) {
  const m = req.nextUrl.pathname.match(/^(\/(?:en|fr))?\/apartments\/([^/]+)$/);
  if (!m) return NextResponse.next();
  let segment = m[2];
  try { segment = decodeURIComponent(segment); } catch { /* as it came */ }
  const id = aptIdOf(segment);
  if (!id) return missing(req);
  const bare = UUID.test(segment);
  if (!bare && known.has(id)) return NextResponse.next();
  try {
    const apt = await findApt(id);
    if (!apt) return missing(req);
    known.add(id);
    if (!bare) return NextResponse.next();
    const url = req.nextUrl.clone();
    url.pathname = `${m[1] ?? ""}/apartments/${aptSegment(apt)}`;
    return NextResponse.redirect(url, 308);
  } catch {
    return NextResponse.next(); // the page still handles it (in the HTML)
  }
}

export const config = { matcher: ["/apartments/:id", "/en/apartments/:id", "/fr/apartments/:id"] };
