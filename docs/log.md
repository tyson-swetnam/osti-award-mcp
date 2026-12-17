# Bundle history

## 2026-12-15

* **Update**: [OSTI.GOV records API](osti-api/records-api.md) records that OSTI.GOV rate-limits with an HTTP 200 "Too Many Requests" HTML page (seen from GitHub Actions runners) and how the records client retries it. [Clients](architecture/clients.md) and [Errors](reference/errors.md) describe the retry, the rate-limit error and the new description of unexpected bodies.
* **Update**: The bundle is now rendered with Zensical instead of Jekyll. The Jekyll scaffolding (`_config.yml`, `_layouts/`, `_includes/`, `assets/site.css`) is gone; the site configuration is `zensical.toml` at the repository root, a template override in `overrides/` renders each concept's `type`, `generated` and `sources` as a provenance panel, and `stylesheets/extra.css` styles it. [Development setup](development/setup.md) describes the new `scripts/check-docs.sh --build` and `--serve` options and the Docs site workflow. Concept content is unchanged.

## 2026-12-06

* **Update**: [Keyed endpoints](osti-api/keyed-endpoints.md) records that an invalid key gets HTTP 403, observed live through the built server. [search_osti_awards](tools/search-osti-awards.md) documents that `oldest`, `endingSoon` and date scans keep only awards that have the date, because Solr sorts undated awards first. [get_osti_award](tools/get-osti-award.md) resolves related DOIs only. [Search results](reference/search-results.md) gives the page-based `nextOffset` rule for OSTI.GOV.
* **Creation**: Created the bundle for osti-award-mcp v0.1.0 as an OKF v0.3 bundle, modelled on the nsf-awards-mcp bundle, with sections for [guides](guides/index.md), [tools](tools/index.md), [resources](resources/index.md), [reference](reference/index.md), the [OSTI APIs](osti-api/index.md), [architecture](architecture/index.md) and [development](development/index.md). `claude-code/claude-opus-5-5` generated the concepts from the repository's source code, tests, fixtures and the live probes of 2026-12-06 (scripts/probe-osti-api.sh), and each concept lists those files in `sources`. No person has reviewed the concepts yet, so their trust tier is unverified.
