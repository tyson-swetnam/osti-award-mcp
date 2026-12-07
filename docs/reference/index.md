# Reference

* [Search results](search-results.md) - The paging envelope that search_osti_awards and search_osti_records return: the record page, counts, paging fields, the paging hint and the dateScan report of client-side date filters.
* [Award record](award-record.md) - Fields of the normalized OSTI award record, how the two upstream shapes (search docs and full records) map onto it, and which fields summary records keep.
* [OSTI.GOV record](osti-record.md) - Fields of the normalized OSTI.GOV record, how they map from the v1 records API, and which fields summary records keep.
* [Errors](errors.md) - How tool calls, resource reads and HTTP requests fail, with the exact messages the server and its clients produce and which failures are retried.
* [Configuration](configuration.md) - Every environment variable and command-line flag the server reads, with defaults from the code and fallback rules.
* [MCP protocol](mcp-protocol.md) - The MCP protocol eras the server speaks, its server info and instructions, the tools and resource templates it registers, and the annotations and result format of every tool.
