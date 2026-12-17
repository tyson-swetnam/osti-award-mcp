---
type: API Endpoint
title: "OSTI.GOV records API"
description: "The public OSTI.GOV v1 records API: JSON negotiation, page-based paging with X-Total-Count, the sort and date formats it honours, its error shape, and the missing link from awards to publications."
resource: "https://www.osti.gov/api/v1/records"
tags: [osti-api, osti-gov, publications, upstream]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-15T17:38:26Z" }
sources:
  - id: v1-docs
    resource: https://www.osti.gov/api/v1/docs
    title: "OSTI.GOV API v1 documentation"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: records-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-records-client.ts
    title: "OSTI.GOV records client"
  - id: fx-record
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/record-17258222.json
    title: "Live OSTI.GOV GET /records/17258222"
  - id: fx-record-missing
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/record-missing.json
    title: "Live OSTI.GOV 404 body"
  - id: fx-records
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/records-search.json
    title: "Live OSTI.GOV GET /records?q=fusion page"
  - id: get-award
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/get-award.ts
    title: "get_osti_award handler"
  - id: records-client-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/osti-records-client.test.ts
    title: "Records client tests"
  - id: live-mcp-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/live/mcp.live.test.ts
    title: "Live end-to-end tests of the built server"
---

# OSTI.GOV records API

`https://www.osti.gov/api/v1` is OSTI.GOV's public, read-only search API; `GET /records` searches and
`GET /records/{osti_id}` returns one record.[^v1-docs] It is a separate service from the Award DOI Service.

## Verified behaviour (2026-12-06)

- **Format.** Without an `Accept: application/json` header the API has answered XML, so the client always sends
  it.[^probe] [^records-client]
- **Paging.** `rows` (default 20) and a 1-based `page`. The total is only in the `X-Total-Count` header, and a
  `Link` header gives `next` and `last` pages.[^probe] [^v1-docs]
- **Sort.** Only `sort=publication_date desc|asc` and `sort=entry_date desc|asc` change the order. The documented
  `order` parameter, `sort=title`, and unknown values are silently ignored, leaving relevance order.[^probe]
- **Dates.** `publication_date_start` and `publication_date_end` must be `MM/DD/YYYY`; an ISO date makes the API
  answer HTTP 500.[^probe]
- **Filters.** `author`, `sponsor_org`, `has_fulltext` and the others narrowed results as documented.[^probe]
- **One record.** `GET /records/{osti_id}` returns a one-element list; a missing ID is HTTP 404 with
  `{"errorDescription": "No data found for record 0", "statusMessage": "Not Found", "statusCode": 404}`.
  [^fx-record] [^fx-record-missing]
- `osti_id` is served as a string, and `authors` are strings with the affiliation in brackets and the ORCID in
  parentheses.[^fx-records]

## Rate limiting (observed 2026-12-15)

OSTI.GOV does not rate-limit with HTTP 429. From GitHub Actions runners, during a burst of live-test requests, it
answered `GET /records/17258222` with **HTTP 200**, `Content-Type: text/html; charset=utf-8` and a 12 KB HTML page
titled "Too Many Requests"; the same lookup succeeded a few seconds later. It happened in 4 of 6 weekly and
manual live runs.[^live-mcp-tests] Because the status is 200, the shared axios retry policy never sees it, so the
records client recognises the page by its title and retries it itself: it waits 2 s, then 4 s (twice the retry
delay, doubling), up to `OSTI_API_MAX_RETRIES` times, and stops waiting if the call is cancelled. If the page
persists, the call fails with `OSTI.GOV records API <operation> was rate limited: OSTI.GOV answered with a "Too
Many Requests" page <n> times. Wait a minute and try again.` (status 429). Any other body that is not a JSON list
fails at once, with its HTTP status, content type, length and first 200 characters.[^records-client]
[^records-client-tests] The Award DOI Service has not been seen to do this.

## No link from awards to publications

Searching OSTI.GOV for an award DOI (`identifier=`, a quoted `q`) or an award number (`doe_contract_number=`)
found nothing in every probe. The only link is an award's own `related_idents`, which most awards leave empty, so
[get_osti_award](../tools/get-osti-award.md) resolves those best effort and the server promises nothing more.
[^probe] [^get-award]

[^v1-docs]: OSTI.GOV API v1 documentation
[^probe]: Live API probe script (run 2026-12-06)
[^records-client]: OSTI.GOV records client
[^fx-record]: Live OSTI.GOV GET /records/17258222
[^fx-record-missing]: Live OSTI.GOV 404 body
[^fx-records]: Live OSTI.GOV GET /records?q=fusion page
[^get-award]: get_osti_award handler
[^records-client-tests]: Records client tests
[^live-mcp-tests]: Live end-to-end tests of the built server
