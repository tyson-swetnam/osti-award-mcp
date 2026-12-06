# Architecture

* [Request flow](request-flow.md) - How a tool call travels through the server: transport, SDK validation, the tool handler, the API clients, normalization and the result, with where each kind of failure is caught.
* [API clients](clients.md) - The two upstream clients and their shared HTTP plumbing: base URLs, headers, retries with backoff, timeouts, cancellation, the TTL cache, the bounded date scan and API key handling.
* [Normalization](normalization.md) - Why and how upstream records are reshaped into stable camelCase records, the text cleaning rules, and how summary records are derived.
