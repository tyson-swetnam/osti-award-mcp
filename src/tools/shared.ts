/**
 * Shared pieces for tool implementations: the tool definition shape, record
 * shaping (summary / full) and the paging envelope.
 */

import type { z } from 'zod';

/** Per-call context handed to tool handlers */
export interface ToolContext {
  /** Aborted when the client cancels the request */
  signal?: AbortSignal;
}

/**
 * An MCP tool. Handlers receive arguments already validated (with defaults
 * applied) by the SDK, return data matching outputSchema, and throw to report
 * a tool error.
 */
export interface ToolDefinition<I extends z.ZodType = z.ZodType, O extends z.ZodType = z.ZodType> {
  name: string;
  title: string;
  description: string;
  inputSchema: I;
  outputSchema: O;
  /** Registered only when an OSTI_API_KEY is configured */
  requiresApiKey?: boolean;
  handler: (args: z.output<I>, ctx?: ToolContext) => Promise<z.output<O>>;
}

/** Thrown when the requested award or record does not exist */
export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export type Detail = 'summary' | 'full';

export interface Paging {
  totalResults: number;
  offset: number;
  limit: number;
  returned: number;
  hasMore: boolean;
  nextOffset?: number;
  hint: string;
}

/** Paging fields plus a one-line hint that tells text-only clients how to page */
export function buildPaging(params: {
  totalResults: number;
  offset: number;
  limit: number;
  returned: number;
  noun: string;
  /** Total is a lower bound (incomplete client-side scan) */
  partial?: boolean;
  /**
   * The upstream API pages by page number, so the next offset is always
   * offset + limit (a short page must not yield an offset the schema rejects)
   */
  pageBased?: boolean;
}): Paging {
  const { totalResults, offset, limit, returned, noun, partial, pageBased } = params;
  const next = offset + (pageBased ? limit : returned);
  const hasMore = returned > 0 && next < totalResults;
  const total = partial ? `at least ${totalResults}` : String(totalResults);
  const hint =
    `Showing ${returned} of ${total} matching ${noun} (offset ${offset}).` +
    (hasMore ? ` More results are available: call again with offset=${next}.` : '');
  return {
    totalResults,
    offset,
    limit,
    returned,
    hasMore,
    ...(hasMore ? { nextOffset: next } : {}),
    hint
  };
}
