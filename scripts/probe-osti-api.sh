#!/usr/bin/env bash
# Probe the live OSTI Award DOI Service and OSTI.GOV v1 APIs and record what
# each documented parameter actually does. Output goes to live-probe/ (git
# ignored). The findings are summarized in CLAUDE.md ("Live API behaviour")
# and docs/osti-api/.
#
# Usage: scripts/probe-osti-api.sh [outdir]
set -euo pipefail

OUT="${1:-live-probe}"
AWARDS="${OSTI_AWARD_API_BASE_URL:-https://www.osti.gov/award-doi-service/api/v1}"
RECORDS="${OSTI_RECORDS_API_BASE_URL:-https://www.osti.gov/api/v1}"
UA="osti-award-mcp-probe"
mkdir -p "$OUT"

# Print "<label> -> HTTP <code> numFound=<n> q=<q as received> fq=<fq>"
search() {
  local label="$1"; shift
  local file="$OUT/search-${label}.json"
  local args=()
  for kv in "$@"; do args+=(--data-urlencode "$kv"); done
  local code
  code=$(curl -s -G -A "$UA" -o "$file" -w '%{http_code}' "$AWARDS/search" "${args[@]}")
  python3 -I - "$file" "$label" "$code" <<'PY'
import json, sys
path, label, code = sys.argv[1:4]
try:
    d = json.load(open(path))
except Exception:
    print(f"{label:28} -> HTTP {code} (non-JSON body)"); sys.exit()
p = d.get("responseHeader", {}).get("params", {})
n = d.get("response", {}).get("numFound")
err = (d.get("errors") or [{}])[0].get("detail", "")[:60].replace("\n", " ")
print(f"{label:28} -> HTTP {code} numFound={n} q={p.get('q')!r} fq={p.get('fq')!r} {err}")
PY
}

echo "== Award DOI Service: $AWARDS"
search baseline             q='*' rows=0
search keyword              q=fusion rows=0
search field-title          q='award_title:fusion' rows=0
search title-param          title=fusion rows=0                        # ignored: returns everything
search hyphen-keyword       q='self-assembly' rows=0                   # hyphen stripped
search date-range-in-q      q='date_start:[2025-01-01T00:00:00Z TO *]' rows=0
search date-math-in-q       q='date_start:[NOW-1YEAR TO *]' rows=0
search award-num            award_num=FUS166.OLCF rows=0
search award-num-hyphen     award_num=2024-21-04 rows=0
search award-doi            award_doi=10.46936/INCITE/60012460 rows=0
search osti-id              osti_id=60012460 rows=0
search investigator         investigator=Merzari rows=0
search lead-site            lead_site=ASCRINCITE rows=0
search date-start-exact     award_date_start=2025-01-01T00:00:00Z rows=0
search date-start-bare      award_date_start=2025-01-01 rows=0         # 400
search funder-in-q          q='funder_name:"Office of Science"' rows=0 # child doc: 0
search fq-param             q=fusion fq=lead_site:EMSL rows=0           # ignored
for s in 'score desc' 'date_start desc, osti_id desc' 'date_end asc' 'date_award_submitted_last desc' 'award_title asc' 'osti_id asc' 'bogus'; do
  search "sort-${s%% *}" q=fusion rows=0 "sort=$s"
done
search rows-1000            q='*' rows=1000
search deep-start           q='*' rows=1 start=10000

for path in 60012460 99999999 tools/sites tools/funding-types tools/roles tools/relation-types tools/identifier-types tools/countries \
            '?site_award_id=FUS166.OLCF&lead_site=ASCRINCITE' tools/ror-lookup/stanford tools/affil-lookup/stanford; do
  code=$(curl -s -A "$UA" -o "$OUT/get-$(echo "$path" | tr '/?&=' '____').json" -w '%{http_code}' "$AWARDS/$path")
  printf '%-48s -> HTTP %s\n' "GET /$path" "$code"
done

echo "== OSTI.GOV records: $RECORDS"
curl -s -A "$UA" -D - -o /dev/null "$RECORDS/records?q=fusion&rows=2" | grep -iE '^(content-type|x-total-count)' | sed 's/^/default Accept: /'
curl -s -A "$UA" -H 'Accept: application/json' -D "$OUT/records-headers.txt" -o "$OUT/records-search.json" "$RECORDS/records?q=fusion&rows=2"
grep -iE '^(content-type|x-total-count|link)' "$OUT/records-headers.txt"
curl -s -A "$UA" -H 'Accept: application/json' -o /dev/null -w 'GET /records/0 -> HTTP %{http_code}\n' "$RECORDS/records/0"
