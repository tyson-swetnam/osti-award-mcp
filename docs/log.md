# Bundle history

## 2026-12-06

* **Update**: [Keyed endpoints](osti-api/keyed-endpoints.md) records that an invalid key gets HTTP 403, observed live through the built server. [search_osti_awards](tools/search-osti-awards.md) documents that `oldest`, `endingSoon` and date scans keep only awards that have the date, because Solr sorts undated awards first. [get_osti_award](tools/get-osti-award.md) resolves related DOIs only. [Search results](reference/search-results.md) gives the page-based `nextOffset` rule for OSTI.GOV.
* **Creation**: Created the bundle for osti-award-mcp v0.1.0 as an OKF v0.3 bundle, modelled on the nsf-awards-mcp bundle, with sections for [guides](guides/index.md), [tools](tools/index.md), [resources](resources/index.md), [reference](reference/index.md), the [OSTI APIs](osti-api/index.md), [architecture](architecture/index.md) and [development](development/index.md). `claude-code/claude-opus-5-5` generated the concepts from the repository's source code, tests, fixtures and the live probes of 2026-12-06 (scripts/probe-osti-api.sh), and each concept lists those files in `sources`. No person has reviewed the concepts yet, so their trust tier is unverified.
