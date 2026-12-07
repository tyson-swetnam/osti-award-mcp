/**
 * MCP server factory for the OSTI Award tools and resources. Free of
 * process/transport concerns so the stdio entry, the HTTP entry and tests can
 * all build identical servers.
 */

import {
  McpServer,
  ResourceNotFoundError,
  ResourceTemplate,
  type CallToolResult,
  type ServerContext,
  type ToolAnnotations
} from '@modelcontextprotocol/server';
import type { z } from 'zod';
import { ostiAwardClient } from './client/osti-award-client.js';
import { ostiRecordsClient } from './client/osti-records-client.js';
import { allTools } from './tools/index.js';
import type { ToolDefinition } from './tools/shared.js';
import { VOCABULARIES, type Vocabulary } from './types/osti-api.types.js';
import { logger } from './utils/logger.js';
import { PACKAGE_NAME, VERSION } from './version.js';

export const SERVER_INFO = {
  name: PACKAGE_NAME,
  title: 'OSTI Awards',
  version: VERSION,
  description:
    'Search and read DOE awards in the OSTI Award DOI Service and DOE research outputs in OSTI.GOV',
  websiteUrl: 'https://www.osti.gov/api/docs/adsapi/introduction'
};

export const SERVER_INSTRUCTIONS = `Tools for two public U.S. Department of Energy OSTI APIs: the Award DOI Service (DOE awards with DOIs, mostly user-facility allocations and lab awards, about 18,000) and OSTI.GOV (DOE-funded articles, reports, datasets and software).

- search_osti_awards returns 25 compact awards per call by default (limit up to 100); page with offset (use nextOffset). Default order is relevance with keyword/title, newest start date otherwise.
- keyword matches any of its words; join words with uppercase AND to require all, or quote one phrase. Field syntax such as award_description:plasma works in keyword only. The API deletes hyphens from keyword text, so hyphens are sent as spaces.
- title, awardNumber, awardDoi, investigator (any part of the name, case-insensitive) and leadSite (exact, case-sensitive code such as EMSL, JGI, ANL-APS; list_osti_vocabularies "sites" lists them) are exact filters.
- Date ranges (startDateFrom/To or endDateFrom/To, YYYY-MM-DD) are applied by scanning on the client, up to 3,000 awards. dateScan.complete false means the result may be partial: add other criteria to narrow it.
- Search results have investigator names but no affiliations, ORCID iDs or related identifiers: call get_osti_award (by ostiId or doi) for the full record. Award status codes such as "V" are passed through as served.
- search_osti_records and get_osti_record cover OSTI.GOV publications. Their offset must be a multiple of limit. There is no reliable link from an award to its publications; get_osti_award with resolveRelated looks up the award's related DOIs when it lists any.
- Resources: osti://award/{ostiId}, osti://record/{ostiId}, osti://vocabulary/{name}.`;

export const KEYED_TOOLS_NOTE =
  '- lookup_award_by_number and lookup_organization use the configured OSTI API key.';

/** Wrap a tool's data as an MCP result: structured content plus a text copy */
export function toCallToolResult(data: Record<string, unknown>): CallToolResult {
  const content: CallToolResult['content'] = [{ type: 'text', text: JSON.stringify(data) }];
  // Search results carry their paging hint in the data too, because some
  // clients (Claude Code among them) forward only the first content block
  if (typeof data.hint === 'string') {
    content.push({ type: 'text', text: data.hint });
  }
  return { content, structuredContent: data };
}

/**
 * registerTool's overloads tie the callback's result type to the specific
 * output schema; this loosened signature lets one helper register every tool.
 */
type LooseRegisterTool = (
  name: string,
  config: {
    title: string;
    description: string;
    inputSchema: z.ZodType;
    outputSchema: z.ZodType;
    annotations: ToolAnnotations;
  },
  cb: (args: unknown, ctx: ServerContext) => Promise<CallToolResult>
) => unknown;

function registerTool<I extends z.ZodType, O extends z.ZodType>(
  server: McpServer,
  tool: ToolDefinition<I, O>
): void {
  const register = server.registerTool.bind(server) as unknown as LooseRegisterTool;
  register(
    tool.name,
    {
      title: tool.title,
      description: tool.description,
      inputSchema: tool.inputSchema,
      outputSchema: tool.outputSchema,
      annotations: {
        title: tool.title,
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true
      }
    },
    async (args, ctx): Promise<CallToolResult> => {
      const started = Date.now();
      try {
        const data = await tool.handler(args as z.output<I>, { signal: ctx.mcpReq.signal });
        logger.info('Tool call completed', { tool: tool.name, ms: Date.now() - started });
        return toCallToolResult(data as Record<string, unknown>);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn('Tool call failed', { tool: tool.name, message, ms: Date.now() - started });
        return { content: [{ type: 'text', text: message }], isError: true };
      }
    }
  );
}

function variable(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

function json(uri: URL, data: unknown) {
  return {
    contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(data) }]
  };
}

function registerResources(server: McpServer): void {
  server.registerResource(
    'osti-award',
    new ResourceTemplate('osti://award/{ostiId}', { list: undefined }),
    {
      title: 'OSTI award record',
      description: 'Full record of one award in the OSTI Award DOI Service, by OSTI ID',
      mimeType: 'application/json'
    },
    async (uri, variables, ctx) => {
      const id = variable(variables.ostiId);
      const award = /^\d{1,12}$/.test(id)
        ? await ostiAwardClient.getAward(Number(id), { signal: ctx.mcpReq.signal })
        : null;
      if (!award) {
        throw new ResourceNotFoundError(uri.href, `No OSTI award with OSTI ID ${id}`);
      }
      return json(uri, award);
    }
  );

  server.registerResource(
    'osti-record',
    new ResourceTemplate('osti://record/{ostiId}', { list: undefined }),
    {
      title: 'OSTI.GOV record',
      description:
        'Full OSTI.GOV record of one publication, report, dataset or software, by OSTI ID',
      mimeType: 'application/json'
    },
    async (uri, variables, ctx) => {
      const id = variable(variables.ostiId);
      const record = /^\d{1,12}$/.test(id)
        ? await ostiRecordsClient.getRecord(id, { signal: ctx.mcpReq.signal })
        : null;
      if (!record) {
        throw new ResourceNotFoundError(uri.href, `No OSTI.GOV record with OSTI ID ${id}`);
      }
      return json(uri, record);
    }
  );

  server.registerResource(
    'osti-vocabulary',
    new ResourceTemplate('osti://vocabulary/{name}', { list: undefined }),
    {
      title: 'OSTI Award DOI Service vocabulary',
      description: `One controlled vocabulary: ${VOCABULARIES.join(', ')}`,
      mimeType: 'application/json'
    },
    async (uri, variables, ctx) => {
      const name = variable(variables.name);
      if (!(VOCABULARIES as readonly string[]).includes(name)) {
        throw new ResourceNotFoundError(
          uri.href,
          `Unknown vocabulary ${name}; one of ${VOCABULARIES.join(', ')}`
        );
      }
      const entries = await ostiAwardClient.getVocabulary(name as Vocabulary, {
        signal: ctx.mcpReq.signal
      });
      return json(uri, entries);
    }
  );
}

export interface CreateServerOptions {
  /** Register the tools that need OSTI_API_KEY (default: whether a key is configured) */
  keyedTools?: boolean;
}

/** Create a fully configured MCP server instance */
export function createServer(options: CreateServerOptions = {}): McpServer {
  const keyedTools = options.keyedTools ?? ostiAwardClient.hasApiKey;
  const instructions = keyedTools
    ? `${SERVER_INSTRUCTIONS}\n${KEYED_TOOLS_NOTE}`
    : SERVER_INSTRUCTIONS;
  const server = new McpServer(SERVER_INFO, { instructions });

  for (const tool of allTools) {
    if (!tool.requiresApiKey || keyedTools) {
      registerTool(server, tool as ToolDefinition);
    }
  }
  registerResources(server);

  return server;
}
