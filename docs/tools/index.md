# Award DOI Service tools

* [search_osti_awards](search-osti-awards.md) - Search tool for DOE awards in the OSTI Award DOI Service by keyword, title words, award number, DOI, investigator, lead site and start or end date range, one page at a time.
* [get_osti_award](get-osti-award.md) - Lookup tool that returns the full normalized record of one OSTI award by OSTI ID or award DOI, with optional best-effort resolution of its related identifiers in OSTI.GOV.
* [list_osti_vocabularies](list-osti-vocabularies.md) - Tool that lists one controlled vocabulary of the Award DOI Service, such as the lead site codes that search_osti_awards accepts.

# OSTI.GOV tools

* [search_osti_records](search-osti-records.md) - Search tool for DOE-funded research outputs in OSTI.GOV (articles, reports, datasets, software) through the public v1 records API.
* [get_osti_record](get-osti-record.md) - Lookup tool that returns the full normalized OSTI.GOV record of one publication, report, dataset or software by OSTI ID.

# Tools that need an API key

* [lookup_award_by_number](lookup-award-by-number.md) - Keyed lookup tool that returns the award with a given site award number at a given lead site; registered only when OSTI_API_KEY is set.
* [lookup_organization](lookup-organization.md) - Keyed lookup tool that finds organizations (ROR ID, name, country) by name fragment or ROR ID fragment; registered only when OSTI_API_KEY is set.
