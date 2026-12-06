---
type: MCP Tool
title: "get_osti_record"
description: "Lookup tool that returns the full normalized OSTI.GOV record of one publication, report, dataset or software by OSTI ID."
resource: "https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/get-record.ts"
tags: [tools, lookup, publications, osti-gov]
generated: { by: "claude-code/claude-opus-5-5", at: "2026-12-06T20:22:01Z" }
sources:
  - id: get-record
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/tools/get-record.ts
    title: "get_osti_record handler"
  - id: records-client
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/client/osti-records-client.ts
    title: "OSTI.GOV records client"
  - id: schemas
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/src/types/mcp-tools.types.ts
    title: "Tool input and output schemas"
  - id: records-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/tools/records.test.ts
    title: "OSTI.GOV records tool tests"
  - id: fx-record
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/fixtures/record-17258222.json
    title: "Live OSTI.GOV GET /records/17258222"
  - id: normalize-tests
    resource: https://github.com/tyson-swetnam/osti-award-mcp/blob/main/tests/utils/normalize.test.ts
    title: "Normalization tests"
---

# get_osti_record

`get_osti_record` returns one OSTI.GOV record from `GET /records/{osti_id}` of the
[v1 records API](../osti-api/records-api.md).[^get-record] [^records-client]

The description that clients see in `tools/list` is:[^get-record]

> Full OSTI.GOV record of one publication, report, dataset or software by OSTI ID: authors with affiliations and ORCID iDs, abstract, DOI, journal, sponsoring and research organizations, DOE contract numbers, subjects and links.

## Schema

| Parameter | Type | Required | Default | Constraints | Upstream mapping | Description |
|---|---|---|---|---|---|---|
| `ostiId` | integer or string | yes |  | integer > 0; matches `^\d+$` | path of `GET /records/{osti_id}` | OSTI ID of the publication, report or dataset (e.g. 17258222) |
| `includeDescription` | boolean | no | `true` |  | none (applied by the server) | Include the abstract |

`ostiId` accepts a number or a numeric string and is passed on as a string; a non-numeric string fails with
`OSTI IDs are numeric`.[^schemas] [^records-tests]

## Output

`{ "record": { ... } }`, where `record` is the normalized [OSTI.GOV record](../reference/osti-record.md), without
`description` when `includeDescription` is `false`.[^get-record] A missing ID (HTTP 404 upstream) fails with
`No OSTI.GOV record with OSTI ID <id>`.[^get-record] [^records-client]

## Example

```json
{ "ostiId": "17258222" }
```

Abridged result:[^fx-record] [^normalize-tests]

```json
{
  "record": {
    "ostiId": "17258222",
    "title": "A multi-pulse, multi-species laser blow-off system on DIII-D for impurity transport studies",
    "productType": "Journal Article",
    "authors": [
      {
        "name": "Howard, N. T.",
        "affiliation": "MIT Plasma Science and Fusion Center, Cambridge, MA (United States)",
        "orcid": "0000-0002-8787-6309"
      },
      "..."
    ],
    "publicationDate": "2026-10-01",
    "doi": "10.1063/5.0353742",
    "journal": "Review of Scientific Instruments",
    "journalVolume": "97",
    "journalIssue": "10",
    "publisher": "AIP Publishing",
    "subjects": ["Injection seeder", "Laser ablation", "..."],
    "citationUrl": "https://www.osti.gov/biblio/17258222",
    "fulltextUrl": "https://www.osti.gov/servlets/purl/17258222",
    "description": "A Laser Blow-Off (LBO) impurity injection system was developed ..."
  }
}
```

[^get-record]: get_osti_record handler
[^records-client]: OSTI.GOV records client
[^schemas]: Tool input and output schemas
[^records-tests]: OSTI.GOV records tool tests
[^fx-record]: Live OSTI.GOV GET /records/17258222
[^normalize-tests]: Normalization tests
