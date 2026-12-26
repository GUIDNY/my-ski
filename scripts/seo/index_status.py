#!/usr/bin/env python3
"""Index status of every sitemap URL, from Search Console's URL Inspection API (read only).

    "$HOME/Library/Application Support/claude-seo/.venv/bin/python3" scripts/seo/index_status.py out.tsv [url ...]

With no URLs it reads https://skisharebook.com/sitemap.xml. Quota: 2,000 inspections a day.
Columns: verdict, coverage, last crawl, canonical differs (Y/-), url.
"""
import json, os, re, sys, time, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gsc_mcp

API = "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect"


def inspect(url, tok):
    body = json.dumps({"inspectionUrl": url, "siteUrl": gsc_mcp.SITE, "languageCode": "en"}).encode()
    req = urllib.request.Request(API, body, {"content-type": "application/json", "authorization": "Bearer " + tok})
    try:
        return json.load(urllib.request.urlopen(req, timeout=60))["inspectionResult"]["indexStatusResult"]
    except Exception as e:  # noqa: BLE001
        return {"verdict": "ERROR", "coverageState": str(e)[:80]}


def main():
    out = sys.argv[1]
    urls = sys.argv[2:]
    if not urls:
        sm = urllib.request.urlopen("https://skisharebook.com/sitemap.xml", timeout=40).read().decode()
        urls = re.findall(r"<loc>(.*?)</loc>", sm)
    tok = gsc_mcp.token()
    with open(out, "w", encoding="utf8") as f:
        for u in urls:
            r = inspect(u, tok)
            g, c = r.get("googleCanonical"), r.get("userCanonical")
            diff = "Y" if g and c and urllib.parse.unquote(g) != urllib.parse.unquote(c) else "-"
            f.write("\t".join([r.get("verdict", ""), r.get("coverageState", ""), r.get("lastCrawlTime", ""), diff, urllib.parse.unquote(u)]) + "\n")
            f.flush()
            time.sleep(0.3)


if __name__ == "__main__":
    main()
