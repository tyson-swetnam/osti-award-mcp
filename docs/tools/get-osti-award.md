---
type: MCP Tool
title: "get_osti_award"
description: "Lookup tool that returns the full normalized record of one OSTI award by OSTI ID or award DOI, with optional best-effort resolution of its related identifiers in OSTI.GOV."
resource: "https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/get-award.ts"
tags: [tools, lookup, awards]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: get-award
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/get-award.ts
    title: "get_osti_award handler"
  - id: probe
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/scripts/probe-osti-api.sh
    title: "Live API probe script (run 2026-12-06)"
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
  - id: get-award-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/tools/get-award.test.ts
    title: "get_osti_award tests"
  - id: award-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-award-client.ts
    title: "OSTI Award DOI Service client"
  - id: fx-rich
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/award-60018216.json
    title: "Live GET /60018216 record (ORCID and ROR IDs)"
  - id: normalize-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/utils/normalize.test.ts
    title: "Normalization tests"
---

# get_osti_award

`get_osti_award` returns the full record of one award: investigators with roles, ORCID iDs and affiliations (with
ROR IDs), funders, funding type, dates, description, award URLs and related identifiers.[^get-award] It is the only
way to see affiliations, because search results do not carry them.[^probe]

The description that clients see in `tools/list` is:[^get-award]

> Full record of one OSTI award by OSTI ID or award DOI: investigators with roles, ORCID iDs and affiliations (with ROR IDs), funders, funding type, dates, description, award URLs and related identifiers. resolveRelated looks the award's related DOIs up in OSTI.GOV (best effort; most awards list none).

## Schema

| Parameter | Type | Required | Default | Constraints | Upstream mapping | Description |
|---|---|---|---|---|---|---|
| `ostiId` | integer | no |  | integer > 0 | path of `GET /{osti_id}` | OSTI ID of the award (e.g. 60012460) |
| `doi` | string | no |  | trimmed, at least 1 character | `GET /search?award_doi=`, then `GET /{osti_id}` | Award DOI (e.g. 10.46936/INCITE/60012460); give this or ostiId |
| `includeDescription` | boolean | no | `true` |  | none (applied by the server) | Include the award description |
| `resolveRelated` | boolean | no | `false` |  | OSTI.GOV `GET /records?doi=` | Best effort: look up related identifiers of type doi in OSTI.GOV (at most 10) |

Exactly one of `ostiId` and `doi` must be given; otherwise validation fails with
`Give exactly one of ostiId or doi`.[^schemas] [^get-award-tests]

## Output

```json
{ "award": { "...": "..." }, "relatedRecords": [], "notes": [] }
```

`award` is the normalized [award record](../reference/award-record.md), without `description` when
`includeDescription` is `false`.[^get-award] `relatedRecords` and `notes` appear only with `resolveRelated`.

## Related identifiers

With `resolveRelated: true` the tool looks up related identifiers whose type is `doi` (case-insensitive) in
OSTI.GOV, at most 10. The Award DOI Service's identifier-types vocabulary has no OSTI ID type, so other identifiers
are not looked up.[^get-award] Each entry of `relatedRecords` echoes
`identifier`, `type` and `relation` and adds either `record` (a normalized [OSTI.GOV record](../reference/osti-record.md))
or `error` (`Not found in OSTI.GOV`, or the failure message). One failed lookup never fails the call.
[^get-award-tests] `notes` explains when there was nothing to resolve or when identifiers were skipped.

This is best effort: most awards list no related identifiers, and no probe found a way to go from an award DOI or
award number to OSTI.GOV publications.[^probe]

## Errors

- A missing OSTI ID fails with `No OSTI award with OSTI ID <id>` (the API answers HTTP 404).[^get-award]
  [^award-client]
- An unknown DOI fails with `No OSTI award with DOI <doi>`.[^get-award]

## Example

```json
{ "ostiId": 60018216 }
```

Abridged result from the captured record:[^fx-rich] [^normalize-tests]

```json
{
  "award": {
    "ostiId": 60018216,
    "awardNumber": "62319",
    "leadSite": "EMSL",
    "doi": "10.46936/intm.proj.2026.62319/60018216",
    "doiUrl": "https://doi.org/10.46936/intm.proj.2026.62319/60018216",
    "landingUrl": "https://www.osti.gov/award-doi-service/biblio/10.46936/intm.proj.2026.62319/60018216",
    "title": "Encapsulation for Community Resolution and Engineering (ENCORE)",
    "startDate": "2026-11-01",
    "status": "V",
    "fundingType": "award",
    "investigators": [
      {
        "name": "William Chrisler",
        "firstName": "William",
        "lastName": "Chrisler",
        "role": "investigator",
        "orcid": "0000-0002-3829-2454",
        "affiliations": [
          { "name": "Pacific Northwest National Laboratory", "country": "US", "rorId": "05h992307" }
        ]
      },
      "..."
    ],
    "urls": ["https://sc-data.emsl.pnnl.gov/?projectId=62319"],
    "identifierNumbers": ["dc823fb6-8cfe-5c1e-b793-6f545ab74fe9"],
    "doiInfix": "intm.proj.2026.62319",
    "hidden": false
  }
}
```

[^get-award]: get_osti_award handler
[^probe]: Live API probe script (run 2026-12-06)
[^schemas]: Tool input and output schemas
[^get-award-tests]: get_osti_award tests
[^award-client]: OSTI Award DOI Service client
[^fx-rich]: Live GET /60018216 record (ORCID and ROR IDs)
[^normalize-tests]: Normalization tests
