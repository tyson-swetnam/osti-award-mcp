# Award DOI Service API

* [GET /search](award-search.md) - The Award DOI Service search endpoint, a Solr query over award metadata, and the parameter behaviour this project verified live: hyphen stripping, ignored parameters, exact-match dates, sort fields and page sizes.
* [GET /{osti_id}](award-record-endpoint.md) - The Award DOI Service record endpoint, which returns the full metadata of one award by OSTI ID, including investigator affiliations, or HTTP 404.
* [GET /tools vocabularies](vocabularies.md) - The six public vocabulary endpoints of the Award DOI Service: sites, funding types, roles, relation types, identifier types and countries.
* [Keyed endpoints](keyed-endpoints.md) - The Award DOI Service endpoints that need a bearer API key, which of them this server uses, and the write endpoints it never calls.

# OSTI.GOV

* [OSTI.GOV records API](records-api.md) - The public OSTI.GOV v1 records API: JSON negotiation, page-based paging with X-Total-Count, the sort and date formats it honours, its error shape, and the missing link from awards to publications.
