---
type: MCP Tool
title: "lookup_award_by_number"
description: "Keyed lookup tool that returns the award with a given site award number at a given lead site; registered only when OSTI_API_KEY is set."
resource: "https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/lookup-award-by-number.ts"
tags: [tools, lookup, awards, api-key]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: lookup-number
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/lookup-award-by-number.ts
    title: "lookup_award_by_number handler"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: server
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/server.ts
    title: "MCP server factory, instructions and resources (src/server.ts)"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
  - id: adsapi-openapi
    resource: https://www.osti.gov/api/docs/api/openapi/adsapi.yaml
    title: "Award DOI Service OpenAPI specification"
  - id: http-base
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/http-base.ts
    title: "Shared HTTP plumbing: retries, errors, cache"
  - id: award-client-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/client/osti-award-client.test.ts
    title: "Award client tests"
  - id: live-api-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/live/api.live.test.ts
    title: "Live client tests"
---

# lookup_award_by_number

`lookup_award_by_number` calls the keyed [award number lookup](../osti-api/keyed-endpoints.md)
`GET /?site_award_id=&lead_site=` and returns the full award record.[^lookup-number] [^award-client] The server
registers it only when `OSTI_API_KEY` is set.[^server] Without a key, [search_osti_awards](search-osti-awards.md)
with `awardNumber` (and `leadSite`) usually finds the same award.[^probe]

The description that clients see in `tools/list` is:[^lookup-number]

> Full record of the award with this site award number at this lead site, through the keyed Award DOI Service lookup. search_osti_awards with awardNumber usually finds the same award without a key.

## Schema

| Parameter | Type | Required | Default | Constraints | Upstream mapping | Description |
|---|---|---|---|---|---|---|
| `awardNumber` | string | yes |  | trimmed, at least 1 character | `site_award_id` | Site award number, exact |
| `leadSite` | string | yes |  | trimmed, at least 1 character | `lead_site` | Lead site code (required: the API would otherwise use the API key owner's site) |

`leadSite` is required although the API treats it as optional: upstream it defaults to the API key owner's primary
site, which would make the same call answer differently for different keys.[^schemas] [^adsapi-openapi]

## Output and errors

`{ "award": { ... } }` with the normalized [award record](../reference/award-record.md).[^lookup-number]

- An unknown number fails with `No award <awardNumber> at lead site <leadSite>`.[^lookup-number]
- A missing key fails with `OSTI Award API award number lookup failed (HTTP 401: the API key is missing, invalid or
  lacks permission)`; an invalid key gets the same message with `HTTP 403` (observed live on 2026-12-06). The key
  never appears in messages or logs.[^http-base] [^award-client-tests]

This tool has been tested against mocked responses only: no API key was available when it was written.
[^award-client-tests] [^live-api-tests]

## Example

```json
{ "awardNumber": "FUS166.OLCF", "leadSite": "ASCRINCITE" }
```

[^lookup-number]: lookup_award_by_number handler
[^award-client]: OSTI Award DOI Service client
[^server]: MCP server factory, instructions and resources (src/server.ts)
[^probe]: Live API probe script (run 2026-12-06)
[^schemas]: Tool input and output schemas
[^adsapi-openapi]: Award DOI Service OpenAPI specification
[^http-base]: Shared HTTP plumbing: retries, errors, cache
[^award-client-tests]: Award client tests
[^live-api-tests]: Live client tests
