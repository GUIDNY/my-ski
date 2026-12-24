"""Search Console through Google's own MCP endpoint (read only).

Adds what the older API client here did not: scope GENERATIVE_AI, the numbers from
Google's AI features only (no grouping by QUERY, no position).
Uses the sign-in that the claude-seo plugin keeps on this Mac; no key is stored here.
The endpoint is live but not in Google's documentation (24.12.2026), so it may change.

Run with the plugin's own Python:
  "$HOME/Library/Application Support/claude-seo/.venv/bin/python3" scripts/seo/gsc_mcp.py \
      2026-12-01 2026-12-22 --dims PAGE --ai
"""
import argparse, glob, json, os, sys, urllib.error, urllib.request

SITE = "sc-domain:skisharebook.com"
URL = "https://searchconsole.googleapis.com/mcp"


def token():
    found = glob.glob(os.path.expanduser("~/.claude/plugins/cache/*/claude-seo/*/scripts/google_auth.py"))
    if not found:
        sys.exit("claude-seo plugin not found")
    sys.path.insert(0, os.path.dirname(max(found, key=os.path.getmtime)))
    import google_auth
    creds = google_auth.get_oauth_credentials([google_auth.SCOPES["gsc_readonly"]])
    if not creds:
        sys.exit("no Google sign-in found")
    return creds.token


def query(start, end, dims=(), ai=False, rows=25, tok=None):
    args = dict(siteUrl=SITE, startDate=start, endDate=end, dimensions=list(dims),
                scope="GENERATIVE_AI" if ai else "OVERALL", rowLimit=rows)
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                       "params": {"name": "query", "arguments": args}}).encode()
    req = urllib.request.Request(URL, body, {
        "content-type": "application/json",
        "accept": "application/json, text/event-stream",
        "authorization": "Bearer " + (tok or token())})
    try:
        res = json.load(urllib.request.urlopen(req, timeout=40))
    except urllib.error.HTTPError as e:
        sys.exit(f"HTTP {e.code}: {e.read()[:300]!r}")
    result = res.get("result", {})
    if "error" in res or result.get("isError"):
        sys.exit(json.dumps(res, ensure_ascii=False)[:500])
    return result.get("structuredContent", {}).get("rows", [])


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("start")
    p.add_argument("end")
    p.add_argument("--dims", nargs="*", default=[], help="DATE QUERY PAGE COUNTRY DEVICE")
    p.add_argument("--ai", action="store_true", help="Google AI features only")
    p.add_argument("--rows", type=int, default=25)
    a = p.parse_args()
    for r in query(a.start, a.end, a.dims, a.ai, a.rows):
        pos = f"{r['position']:.1f}" if "position" in r else "-"
        print(r["clicks"], r["impressions"], pos, *r.get("keys", []), sep="\t")
