import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { buildGoogleFlightsUrl } from "@/lib/google-flights";
import { GROUP_FLIGHT_RULE, flightSell as sell } from "@/lib/flight-margin";
import { ignavOn, ignavSearch, ignavTripOk, readyWithin, IGNAV_HEAD_START_MS, IGNAV_SINCE, type IgnavDirect } from "@/lib/ignav";
import puppeteer, { type Page } from "puppeteer-core";
import chromium from "@sparticuz/chromium";

export const runtime = "nodejs";
export const maxDuration = 150; // Ignav (12s alone, then together with Google)

const CACHE_HOURS = 6;
// a direct flight seen in the last day is shown (its price may have moved a little)
// when the new check fails, instead of "we could not check"
const LAST_SEEN_HOURS = 24;
// Google answered with its "unusual traffic" page: we take the hint and stop asking for a
// while (per server instance) instead of adding more requests
const PAUSE_MS = 10 * 60_000;
let pausedUntil = 0;
class GoogleRefused extends Error {}
const checkRefused = (page: Page) => {
  if (!/google\.[a-z.]+\/sorry\//.test(page.url())) return;
  pausedUntil = Date.now() + PAUSE_MS;
  throw new GoogleRefused("Google refused the check (unusual traffic)");
};
// What the customer sees = the real scraped price + our handling margin
// (lib/flight-margin). The cache keeps the RAW price; the margin is added on
// every answer, so every surface shows the same number, exactly once.

function isValidAirport(code: string) {
  return /^[A-Z]{3}$/.test(code);
}
function isValidDate(s: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}

// Cheapest "€X\nround trip" pair in the rendered results — a bare price
// line is only a genuine result if the very next line is exactly "round
// trip"; that excludes both the "Cheapest from €X" tab label and the
// persistent "Track prices" toast ("Travel Dec 1 – 8 for €230"), which
// both also end in a €amount but aren't followed by "round trip". Returns
// the matched line's index too, so the caller can walk back from it to
// find which result row this price belongs to (for airline extraction).
// When economy is sold out Google can show only a business seat, with "Business Class" right
// under its price (TLV-GVA 28.2-7.3.2027: €1,865, the only result). That is not our price.
const PREMIUM_CABIN = /^(business|first|premium economy)( class)?$/i;
const premiumRow = (lines: string[], priceIdx: number) => lines.slice(priceIdx + 2, priceIdx + 5).some(l => PREMIUM_CABIN.test(l));

function cheapestRoundTripResult(lines: string[]): { price: number; idx: number } | null {
  let best: { price: number; idx: number } | null = null;
  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i + 1] !== "round trip" || premiumRow(lines, i)) continue;
    const priceMatch = lines[i].match(/^€\s?([\d,]+)$/);
    if (!priceMatch) continue;
    const price = parseInt(priceMatch[1].replace(/,/g, ""), 10);
    if (!Number.isFinite(price)) continue;
    if (!best || price < best.price) best = { price, idx: i };
  }
  return best;
}

// Puppeteer's default viewport (800×600, what the production scraper
// actually runs at — confirmed the hard way: a first version of this tuned
// against a wider local-browser capture mis-read "LYS" the *airport code*
// as the airline name in production) renders Google Flights' compact
// layout, where every result row is a fixed sequence with NO separator
// lines at all:
//   <depart time>
//   <origin code, 3 letters>
//   <arrive time>
//   <dest code, 3 letters>
//   €<price>
//   round trip
//   <"Nonstop"|"N stop(s)"><duration><airline(s), concatenated, no space>
//   [emissions line]
// Verified against real nonstop AND connecting results (13-result list,
// multi-leg codeshares like "ITA, Lufthansa") captured at this exact
// viewport — both the pre-price time/code block and the post-price
// stops+duration+airline line hold for every row, regardless of how many
// stops or whether an emissions line follows.
const TIME_RE = /^\d{1,2}:\d{2}\s?(AM|PM)(\+\d)?$/i;
const AIRPORT_RE = /^[A-Z]{3}$/;

function flightDetailsForResult(lines: string[], priceIdx: number): { departTime: string | null; arriveTime: string | null; airline: string | null } {
  const departTime = TIME_RE.test(lines[priceIdx - 4] ?? "") ? lines[priceIdx - 4] : null;
  const arriveTime = TIME_RE.test(lines[priceIdx - 2] ?? "") ? lines[priceIdx - 2] : null;
  const originOk = AIRPORT_RE.test(lines[priceIdx - 3] ?? "");
  const destOk = AIRPORT_RE.test(lines[priceIdx - 1] ?? "");

  const infoLine = lines[priceIdx + 2] ?? "";
  const airline = infoLine
    .replace(/^(?:Nonstop|\d+\s*stops?)/i, "")
    .replace(/^\s*\d+\s*hr(?:\s*\d+\s*min)?/i, "")
    .trim() || null;

  return {
    departTime: originOk && departTime ? departTime : null,
    arriveTime: destOk && arriveTime ? arriveTime : null,
    airline,
  };
}

// Previously tried to infer "is this result nonstop?" by checking nearby
// text for the word "Nonstop" — that heuristic proved unreliable (verified
// wrong on a real case: a genuine cheapest-nonstop flight got tagged as a
// connecting one). Far more robust: ask Google Flights to filter to
// nonstop-only directly (the same `28 00`-per-leg URL bytes the real
// "Nonstop" filter button produces) and read whatever's cheapest THERE —
// no adjacency guessing, since every result on that page is nonstop by
// definition. Only fall back to an unfiltered scrape when the nonstop
// query itself returns nothing.
// sure: false when the nonstop search never finished, so "no direct flight" is a guess, not a fact
type ScrapeResult = { price: number | null; nonstop: boolean; sure?: boolean; url: string; airline: string | null; departTime: string | null; arriveTime: string | null };

// A fixed 4.5s wait proved unreliable in production: caught live with real
// data (TLV-LYS, 2027-02-13) — a genuine nonstop existed (confirmed by
// reloading the exact same nonstop-filtered URL moments later: "1 result
// returned", Transavia, €214) but the first read landed while the page
// still said "Loading results", found no price line, and silently fell
// through to the any-stops search, wrongly reporting nonstop:false. Poll
// instead for the actual "N result(s) returned" / "No results returned"
// marker Google Flights renders once search finishes, and reload once if a
// transient "Oops, something went wrong" interstitial shows up (also seen
// live, unrelated to this date actually having no nonstop option).
// (Oct 2026: Google no longer always renders the "N results returned"
// marker, so a priced "round trip" row seen on two polls in a row counts as
// loaded too.)
// (Nov 2026: caught live again, TLV-LYS 19.12–26.12: Transavia nonstop €257 existed, but
// Google was still "Fetching results" after 15s, so the site said "no direct flight".
// Now up to ~30s while the page says it is still loading.)
// (22.11.2026: caught live, TLV-LYS and TLV-GVA 16–23.3.2027 — Google's "Oops, something went
// wrong" page ALSO carries the line "No results returned", so it was read as "no direct flight" and
// cached, while a real Chrome showed 2 nonstops to Lyon from €343. "Oops" is now checked first:
// reload, and a page that still says Oops is never read as "no results".)
// (30.11.2026: the same link showed the flight in a regular Chrome while the server got no
// results. One failed visit could load Google 24 times: 6 loads per airport, asked again by
// the site. Now 1 reload here, none in the second search, and a failure is not asked again
// for a few minutes: 6 loads per visit at most.)
async function waitForResults(page: Page, maxReloads: number): Promise<string> {
  let reloads = 0;
  let sawRow = false;
  for (let i = 0; i < 20; i++) {
    checkRefused(page);
    const bodyText = await page.evaluate(() => document.body.innerText);
    if (/Oops, something went wrong/i.test(bodyText)) {
      if (reloads >= maxReloads) return bodyText;
      reloads++;
      await page.reload({ waitUntil: "domcontentloaded", timeout: 45000 });
      await new Promise(r => setTimeout(r, 1500));
      continue;
    }
    if (/\d+\s+results?\s+returned|No results returned/i.test(bodyText)) return bodyText;
    if (/\nround trip\n/.test(bodyText)) { if (sawRow) return bodyText; sawRow = true; }
    else if (i >= 9 && !/Fetching results|Loading results/i.test(bodyText)) return bodyText;
    await new Promise(r => setTimeout(r, 1500));
  }
  return await page.evaluate(() => document.body.innerText);
}

/** if Google still shows its consent page, press "Reject all" (or "Accept all") and go back to the search */
async function passConsent(page: Page, url: string) {
  if (!/consent\.google/.test(page.url())) return;
  await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find(x => /reject all|accept all/i.test(x.textContent ?? ""));
    b?.click();
  });
  await new Promise(r => setTimeout(r, 2000));
  if (!page.url().includes("/travel/flights")) await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
}

async function scrapePrice(outDate: string, retDate: string, origin: string, dest: string): Promise<ScrapeResult> {
  let browser: Awaited<ReturnType<typeof puppeteer.launch>> | undefined;
  try {
    browser = await puppeteer.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: "shell",
    });
    const page = await browser.newPage();
    // The server runs in Europe, where Google first shows a cookie-consent
    // page instead of the flights: caught live (TLV-LYS 27.2.2027, a direct
    // Transavia flight read as "no flight"). The consent cookie skips it.
    await page.setCookie(
      { name: "SOCS", value: "CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg", domain: ".google.com", path: "/" },
      { name: "CONSENT", value: "YES+cb", domain: ".google.com", path: "/" },
    );
    await page.setExtraHTTPHeaders({ "Accept-Language": "en-US,en;q=0.9" });

    const nonstopUrl = buildGoogleFlightsUrl(outDate, retDate, origin, dest, true);
    await page.goto(nonstopUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
    await passConsent(page, nonstopUrl);
    let bodyText = await waitForResults(page, 1);

    // "No results returned" is a fact only on a page that loaded (not on Google's "Oops" page)
    const noNonstop = /No results returned/i.test(bodyText) && !/Oops, something went wrong/i.test(bodyText);
    if (!noNonstop) {
      const lines = bodyText.split("\n").map(l => l.trim());
      const result = cheapestRoundTripResult(lines);
      if (result) return { price: result.price, nonstop: true, url: nonstopUrl, ...flightDetailsForResult(lines, result.idx) };
    }

    // No nonstop option this date — fall back to the plain (any-stops) search.
    const anyUrl = buildGoogleFlightsUrl(outDate, retDate, origin, dest, false);
    await page.goto(anyUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
    await passConsent(page, anyUrl);
    bodyText = await waitForResults(page, 0);
    if (!/\nround trip\n/.test(bodyText)) console.warn("flight-price: no results read", /Oops, something went wrong/i.test(bodyText) ? "(Google error page)" : /Loading results|Fetching results/i.test(bodyText) ? "(still loading)" : "(other)", page.url().slice(0, 80), bodyText.slice(0, 200).replace(/\n/g, " | "));
    const lines = bodyText.split("\n").map(l => l.trim());
    // the nonstop search didn't load: a direct flight may still be in these results, read from
    // its row (the line right after "round trip" starts with "Nonstop" in the compact layout)
    if (!noNonstop) {
      let direct: { price: number; idx: number } | null = null;
      for (let i = 0; i < lines.length - 2; i++) {
        if (lines[i + 1] !== "round trip" || !/^Nonstop/i.test(lines[i + 2]) || premiumRow(lines, i)) continue;
        const m = lines[i].match(/^€\s?([\d,]+)$/);
        const price = m ? parseInt(m[1].replace(/,/g, ""), 10) : NaN;
        if (Number.isFinite(price) && (!direct || price < direct.price)) direct = { price, idx: i };
      }
      if (direct) return { price: direct.price, nonstop: true, url: nonstopUrl, ...flightDetailsForResult(lines, direct.idx) };
    }
    const result = cheapestRoundTripResult(lines);
    const details = result ? flightDetailsForResult(lines, result.idx) : { airline: null, departTime: null, arriveTime: null };
    return { price: result?.price ?? null, nonstop: false, sure: noNonstop, url: anyUrl, ...details };
  } finally {
    await browser?.close();
  }
}

// visitors who ask for the same flight at the same moment share one check
const running = new Map<string, Promise<ScrapeResult>>();
function checkOnce(checkin: string, checkout: string, origin: string, dest: string) {
  const key = [origin, dest, checkin, checkout].join("|");
  let job = running.get(key);
  if (!job) {
    job = scrapePrice(checkin, checkout, origin, dest).finally(() => running.delete(key));
    running.set(key, job);
  }
  return job;
}

// a failed check is kept at the CDN for a few minutes, so reloading the page doesn't ask Google again
const FAILED_CACHE = { headers: { "Cache-Control": "public, s-maxage=300" } };

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const origin = (sp.get("origin") || "TLV").toUpperCase();
  const dest = (sp.get("dest") || "LYS").toUpperCase();
  const checkin = sp.get("checkin") || "";
  const checkout = sp.get("checkout") || "";

  if (!isValidAirport(origin) || !isValidAirport(dest) || !isValidDate(checkin) || !isValidDate(checkout)) {
    return NextResponse.json({ error: "invalid params" }, { status: 400 });
  }

  // Ignav first (Idan, 1.12.2026); Google only when Ignav has no flight we can rely on
  const trip = { origin, dest, checkin, checkout };
  const ignav = ignavOn() && ignavTripOk(trip);

  const db = createServerClient();
  const { data: cached } = await db.from("flight_price_cache")
    .select("*").eq("origin", origin).eq("dest", dest).eq("checkin", checkin).eq("checkout", checkout).maybeSingle();

  // a direct flight is shown with its times: a cached row without them (the
  // table in production has no detail columns yet) is checked again
  // and an empty answer (no price at all) means the read failed, not "no flights"
  const complete = cached && cached.price_eur !== null && (!cached.nonstop || cached.depart_time);
  // a "no direct flight" answer is checked again after an hour (the search can miss one)
  const ttlHours = cached?.nonstop ? CACHE_HOURS : 1;
  // "no direct flight" answers saved before the longer wait (12.11.2026) are not trusted at all
  // (nor, with Ignav on, the ones from before it: only Google was asked)
  const oldGuess = cached && !cached.nonstop && cached.checked_at < (ignav ? IGNAV_SINCE : "2026-11-11T23:50:00Z");
  if (cached && complete && !oldGuess && Date.now() - new Date(cached.checked_at).getTime() < ttlHours * 3600_000) {
    return NextResponse.json({
      price: sell(cached.price_eur), nonstop: cached.nonstop, url: cached.url,
      airline: cached.airline ?? null, departTime: cached.depart_time ?? null, arriveTime: cached.arrive_time ?? null,
      checkedAt: cached.checked_at, cached: true, ...GROUP_FLIGHT_RULE,
    });
  }

  const failText = "לא הצלחנו לבדוק מחיר טיסה כרגע";
  const answerLastSeen = () => {
    if (!cached || !cached.nonstop || cached.price_eur === null) return null;
    if (Date.now() - new Date(cached.checked_at).getTime() > LAST_SEEN_HOURS * 3600_000) return null;
    return NextResponse.json({
      price: sell(cached.price_eur), nonstop: true, url: cached.url ?? null,
      airline: cached.airline ?? null, departTime: cached.depart_time ?? null, arriveTime: cached.arrive_time ?? null,
      checkedAt: cached.checked_at, cached: true, stale: true, ...GROUP_FLIGHT_RULE,
    }, FAILED_CACHE);
  };

  const answerIgnav = async (best: IgnavDirect) => {
    const checkedAt = new Date().toISOString();
    const url = buildGoogleFlightsUrl(checkin, checkout, origin, dest, true);
    const { airline, departTime, arriveTime } = best.outbound;
    const { error: saveErr } = await db.from("flight_price_cache").upsert(
      { ...trip, price_eur: best.price, nonstop: true, checked_at: checkedAt, url, airline, depart_time: departTime, arrive_time: arriveTime },
      { onConflict: "origin,dest,checkin,checkout" });
    if (saveErr) console.error("flight-price cache write failed:", saveErr.message);
    return NextResponse.json({ price: sell(best.price), nonstop: true, url, airline, departTime, arriveTime, checkedAt, cached: false, ...GROUP_FLIGHT_RULE },
      { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=3600" } });
  };

  // still running after its head start: Google is asked too, and the first direct flight wins
  let late: Promise<IgnavDirect | null> | null = null;
  if (ignav) {
    const job = ignavSearch(trip).then(f => f[0]);
    try {
      const best = await readyWithin(job, IGNAV_HEAD_START_MS);
      if (best) return answerIgnav(best);
      late = job.catch(e => { console.warn("flight-price: no late Ignav flight either:", e instanceof Error ? e.message : e); return null; });
    } catch (e) {
      // not "no direct flight": Google is asked too, and only its sure answer says that
      console.warn("flight-price: no Ignav flight, asking Google:", e instanceof Error ? e.message : e);
    }
  }
  // what is said when Google has no answer: a late Ignav flight, the last flight seen, or "could not check"
  const noGoogle = async (extra: object = {}) => {
    const best = await late;
    if (best) return answerIgnav(best);
    return answerLastSeen() ?? NextResponse.json({ price: null, error: failText, ...extra }, FAILED_CACHE);
  };

  // Google said "unusual traffic" a moment ago: it isn't asked, and the answer is "we could not check"
  if (Date.now() < pausedUntil) return noGoogle({ paused: true });

  try {
    const google = checkOnce(checkin, checkout, origin, dest);
    if (late) {
      google.catch(() => {}); // handled below, or not needed when Ignav answers first
      const first = await Promise.race([late.then(f => f ?? google.then(() => null)), google.then(() => null)]);
      if (first) return answerIgnav(first);
    }
    const { price, nonstop, sure, url, airline, departTime, arriveTime } = await google;
    const checkedAt = new Date().toISOString();
    // Caching is best-effort — a schema mismatch (e.g. a new column not
    // existing yet) must never take down the live price response below.
    // (supabase returns the error instead of throwing: a table without the
    // newer columns used to fail silently, so nothing was ever cached; then
    // the base columns are written, which the quote PDF reads)
    // "no direct flight" when the nonstop search never finished loading: not saved, the next visitor asks again
    if (price !== null && (nonstop || sure)) try {
      const row = { origin, dest, checkin, checkout, price_eur: price, nonstop, checked_at: checkedAt };
      const { error: fullErr } = await db.from("flight_price_cache")
        .upsert({ ...row, url, airline, depart_time: departTime, arrive_time: arriveTime }, { onConflict: "origin,dest,checkin,checkout" });
      if (fullErr) {
        // the table needs the columns url, airline, depart_time, arrive_time (added 30.11.2026)
        console.warn("flight-price cache: writing the base columns only:", fullErr.message);
        const { error: baseErr } = await db.from("flight_price_cache").upsert(row, { onConflict: "origin,dest,checkin,checkout" });
        if (baseErr) console.error("flight-price cache write failed:", baseErr.message);
      }
    } catch (cacheErr) {
      console.error("flight-price cache write failed", cacheErr);
    }
    // Google answered nothing readable (its "Oops" page): say the check failed, not "no direct flight"
    // the same when only a flight with a stop was read and the direct search never loaded
    if (price === null || (!nonstop && !sure)) return noGoogle();
    // a direct flight found: the CDN keeps this answer for 6 hours (per dates and airport),
    // so the next visitor gets it at once; a "no direct flight" isn't kept (the search can miss one)
    return NextResponse.json({ price: sell(price), nonstop, url, airline, departTime, arriveTime, checkedAt, cached: false, ...GROUP_FLIGHT_RULE },
      nonstop ? { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=3600" } } : undefined);
  } catch (e) {
    console.error("flight-price scrape failed", e);
    return noGoogle(e instanceof GoogleRefused ? { paused: true } : {});
  }
}
