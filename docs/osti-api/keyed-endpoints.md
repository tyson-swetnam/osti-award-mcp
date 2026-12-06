---
type: API Endpoint
title: "Keyed endpoints"
description: "The Award DOI Service endpoints that need a bearer API key, which of them this server uses, and the write endpoints it never calls."
resource: "https://www.osti.gov/award-doi-service/api/v1"
tags: [osti-api, authentication, api-key, upstream]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: adsapi-docs
    resource: https://www.osti.gov/api/docs/adsapi/introduction
    title: "OSTI Award DOI Service API documentation"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: adsapi-openapi
    resource: https://www.osti.gov/api/docs/api/openapi/adsapi.yaml
    title: "Award DOI Service OpenAPI specification"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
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

# Keyed endpoints

Keyed endpoints take `Authorization: Bearer <key>`. Keys come from an active service account's profile at
`https://www.osti.gov/award-doi-service`.[^adsapi-docs] Without a key they answer HTTP 401 with an empty body; with an invalid key they answer HTTP 403 (both observed live on 2026-12-06).
[^probe]

| Endpoint | Used by |
|---|---|
| `GET /?site_award_id=<number>&lead_site=<site>` | [lookup_award_by_number](../tools/lookup-award-by-number.md) |
| `GET /tools/ror-lookup/{frag}` | [lookup_organization](../tools/lookup-organization.md) with `by: "ror"` |
| `GET /tools/affil-lookup/{frag}` | [lookup_organization](../tools/lookup-organization.md) with `by: "name"` |
| `GET /tools/award-number/{lead-site}/{award-number}` | not used |
| `GET /tools/orcid/{id}` | not used (format check only) |
| `POST /`, `PUT /{id}`, `PATCH /{id}` | **never used**: they create or change records and mint DOIs |

[^adsapi-openapi] [^award-client]

`lead_site` on the award-number lookup is optional upstream and defaults to the key owner's primary site, so the
tool requires it.[^adsapi-openapi] [^schemas] The ROR lookups answer `{ror_obj: [...]}` and `{affil_obj: [...]}` of
`{ror_id, ror_name, country_code}`; the specification misspells `success` as `succuss` in one schema.
[^adsapi-openapi]

The client sends the key only on these calls and never on public or OSTI.GOV calls, and redacts it from errors and
logs.[^award-client] [^http-base] [^award-client-tests] The keyed endpoints have not been exercised live by this
project, because no key was available; they are covered by mocked tests only.[^live-api-tests]

[^adsapi-docs]: OSTI Award DOI Service API documentation
[^probe]: Live API probe script (run 2026-12-06)
[^adsapi-openapi]: Award DOI Service OpenAPI specification
[^award-client]: OSTI Award DOI Service client
[^schemas]: Tool input and output schemas
[^http-base]: Shared HTTP plumbing: retries, errors, cache
[^award-client-tests]: Award client tests
[^live-api-tests]: Live client tests
