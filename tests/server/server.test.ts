/**
 * In-process MCP protocol tests: a real Client talks to createServer() over an
 * in-memory transport, on both protocol eras. The OSTI clients are stubbed
 * with jest.spyOn using normalized real fixtures.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import {
  createServer,
  KEYED_TOOLS_NOTE,
  SERVER_INSTRUCTIONS,
  toCallToolResult,
  type CreateServerOptions
} from '../../src/server.js';
import { ostiAwardClient } from '../../src/client/osti-award-client.js';
import { ostiRecordsClient } from '../../src/client/osti-records-client.js';
import { OstiApiError } from '../../src/client/http-base.js';
import type { OstiAward } from '../../src/types/osti-api.types.js';
import { fixture, fullAward, record, records, searchAwards } from '../support/fixtures.js';

const PACKAGE = JSON.parse(readFileSync(path.resolve(__dirname, '../../package.json'), 'utf8')) as {
  name: string;
  version: string;
};

const PUBLIC_TOOLS = [
  'get_osti_award',
  'get_osti_record',
  'list_osti_vocabularies',
  'search_osti_awards',
  'search_osti_records'
];
const KEYED_TOOLS = ['lookup_award_by_number', 'lookup_organization'];

type Era = 'legacy' | 'modern';

interface Connection {
  client: Client;
  close: () => Promise<void>;
}

const CLIENT_INFO = { name: 'osti-award-test', version: '1.0.0' };

async function connect(era: Era, options: CreateServerOptions = {}): Promise<Connection> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  if (era === 'legacy') {
    const server = createServer(options);
    await server.connect(serverSide);
    const client = new Client(CLIENT_INFO);
    await client.connect(clientSide);
    return {
      client,
      close: async () => {
        await client.close();
        await server.close();
      }
    };
  }
  const handle = serveStdio(() => createServer(options), { transport: serverSide });
  const client = new Client(CLIENT_INFO, { versionNegotiation: { mode: { pin: '2026-07-28' } } });
  await client.connect(clientSide);
  return {
    client,
    close: async () => {
      await client.close();
      await handle.close();
    }
  };
}

interface TextBlock {
  type: string;
  text: string;
}

const textBlocks = (result: { content?: unknown }) => (result.content ?? []) as TextBlock[];

function expectSuccess(result: {
  content?: unknown;
  structuredContent?: unknown;
  isError?: boolean;
}): Record<string, unknown> {
  expect(result.isError).toBeFalsy();
  expect(result.structuredContent).toBeDefined();
  const blocks = textBlocks(result);
  expect(blocks[0].type).toBe('text');
  expect(JSON.parse(blocks[0].text)).toEqual(result.structuredContent);
  return result.structuredContent as Record<string, unknown>;
}

function expectToolError(result: { content?: unknown; isError?: boolean }): string {
  expect(result.isError).toBe(true);
  const blocks = textBlocks(result);
  expect(blocks).toHaveLength(1);
  return blocks[0].text;
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('toCallToolResult', () => {
  it('returns structured content plus a JSON text copy', () => {
    const result = toCallToolResult({ award: { ostiId: 1 } });
    expect(result.structuredContent).toEqual({ award: { ostiId: 1 } });
    expect(result.content).toEqual([{ type: 'text', text: '{"award":{"ostiId":1}}' }]);
  });

  it("repeats the result's paging hint as a second text block", () => {
    const result = toCallToolResult({ awards: [], hint: 'Showing 0 of 0' });
    expect(result.content?.[1]).toEqual({ type: 'text', text: 'Showing 0 of 0' });
  });
});

describe.each<[Era, string]>([
  ['legacy', '2025-11-25'],
  ['modern', '2026-07-28']
])('MCP protocol (%s era)', (era, protocolVersion) => {
  let conn: Connection;
  let client: Client;

  beforeEach(async () => {
    conn = await connect(era, { keyedTools: false });
    client = conn.client;
  });

  afterEach(async () => {
    await conn.close();
  });

  describe('handshake', () => {
    it(`negotiates protocol ${protocolVersion}`, () => {
      expect(client.getNegotiatedProtocolVersion()).toBe(protocolVersion);
    });

    it('reports server info from package.json and the instructions', () => {
      const info = client.getServerVersion();
      expect(info).toMatchObject({
        name: PACKAGE.name,
        version: PACKAGE.version,
        title: 'OSTI Awards'
      });
      const instructions = client.getInstructions();
      expect(instructions).toBe(SERVER_INSTRUCTIONS);
      for (const tool of PUBLIC_TOOLS) {
        expect(instructions).toContain(tool);
      }
      for (const uri of [
        'osti://award/{ostiId}',
        'osti://record/{ostiId}',
        'osti://vocabulary/{name}'
      ]) {
        expect(instructions).toContain(uri);
      }
    });
  });

  describe('tools/list', () => {
    it('lists exactly the public tools with schemas and read-only annotations', async () => {
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual(PUBLIC_TOOLS);
      for (const tool of tools) {
        expect(tool.title?.length).toBeGreaterThan(0);
        expect(tool.description?.length).toBeGreaterThan(20);
        expect(tool.inputSchema.type).toBe('object');
        expect(tool.outputSchema?.type).toBe('object');
        expect(tool.annotations).toMatchObject({
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: true
        });
      }
    });

    it('describes the search filters the API honours', async () => {
      const { tools } = await client.listTools();
      const search = tools.find((t) => t.name === 'search_osti_awards');
      expect(Object.keys(search?.inputSchema.properties ?? {}).sort()).toEqual(
        [
          'awardDoi',
          'awardNumber',
          'detail',
          'endDateFrom',
          'endDateTo',
          'investigator',
          'keyword',
          'leadSite',
          'limit',
          'offset',
          'sort',
          'startDateFrom',
          'startDateTo',
          'title'
        ].sort()
      );
    });
  });

  describe('tools/call success', () => {
    it('search_osti_awards returns summaries, structuredContent and a paging hint', async () => {
      const spy = jest
        .spyOn(ostiAwardClient, 'search')
        .mockResolvedValue({ awards: searchAwards(), totalResults: 195 });

      const result = await client.callTool({
        name: 'search_osti_awards',
        arguments: { keyword: 'fusion', limit: 3 }
      });

      const data = expectSuccess(result);
      expect(spy.mock.calls[0][0]).toMatchObject({ q: 'fusion', rows: 3, start: 0 });
      expect(data).toMatchObject({ totalResults: 195, returned: 3, nextOffset: 3 });
      expect(textBlocks(result)[1].text).toBe(
        'Showing 3 of 195 matching awards (offset 0). More results are available: call again with offset=3.'
      );
    });

    it('get_osti_award returns the full record', async () => {
      jest.spyOn(ostiAwardClient, 'getAward').mockResolvedValue(fullAward());
      const data = expectSuccess(
        await client.callTool({ name: 'get_osti_award', arguments: { ostiId: 60012460 } })
      );
      expect((data.award as OstiAward).investigators?.[0].affiliations?.[0].name).toBe(
        'Pennsylvania State University'
      );
    });

    it('list_osti_vocabularies lists entries', async () => {
      jest
        .spyOn(ostiAwardClient, 'getVocabulary')
        .mockResolvedValue(
          fixture<{ code: string; description: string }[]>('vocab-funding-types.json')
        );
      const data = expectSuccess(
        await client.callTool({
          name: 'list_osti_vocabularies',
          arguments: { vocabulary: 'funding-types' }
        })
      );
      expect(data).toMatchObject({ vocabulary: 'funding-types', count: 15 });
    });

    it('search_osti_records and get_osti_record return records', async () => {
      jest
        .spyOn(ostiRecordsClient, 'searchRecords')
        .mockResolvedValue({ records: records(), totalResults: 153651 });
      jest.spyOn(ostiRecordsClient, 'getRecord').mockResolvedValue(record());

      const search = expectSuccess(
        await client.callTool({
          name: 'search_osti_records',
          arguments: { keyword: 'fusion', limit: 2 }
        })
      );
      expect(search).toMatchObject({ returned: 2, nextOffset: 2 });
      const one = expectSuccess(
        await client.callTool({ name: 'get_osti_record', arguments: { ostiId: '17258222' } })
      );
      expect((one.record as { ostiId: string }).ostiId).toBe('17258222');
    });
  });

  describe('output schema enforcement', () => {
    it('turns structuredContent that violates outputSchema into a tool error', async () => {
      jest
        .spyOn(ostiAwardClient, 'getAward')
        .mockResolvedValue({ ...fullAward(), ostiId: '60012460' } as unknown as OstiAward);
      const text = expectToolError(
        await client.callTool({ name: 'get_osti_award', arguments: { ostiId: 60012460 } })
      );
      expect(text).toContain('Output validation error');
    });
  });

  describe('tools/call invalid input', () => {
    let search: jest.SpyInstance;
    let scan: jest.SpyInstance;

    beforeEach(() => {
      search = jest.spyOn(ostiAwardClient, 'search');
      scan = jest.spyOn(ostiAwardClient, 'scanByDate');
    });

    afterEach(() => {
      expect(search).not.toHaveBeenCalled();
      expect(scan).not.toHaveBeenCalled();
    });

    it('rejects a search without criteria', async () => {
      const text = expectToolError(
        await client.callTool({ name: 'search_osti_awards', arguments: {} })
      );
      expect(text).toContain('Input validation error');
      expect(text).toContain('at least one search criterion');
    });

    it('rejects an invalid date and a reversed range', async () => {
      expect(
        expectToolError(
          await client.callTool({
            name: 'search_osti_awards',
            arguments: { startDateFrom: '01/02/2025' }
          })
        )
      ).toContain('YYYY-MM-DD');
      expect(
        expectToolError(
          await client.callTool({
            name: 'search_osti_awards',
            arguments: { endDateFrom: '2026-01-01', endDateTo: '2025-01-01' }
          })
        )
      ).toContain('is after');
    });

    it('rejects a records offset that is not a multiple of limit', async () => {
      const spy = jest.spyOn(ostiRecordsClient, 'searchRecords');
      expect(
        expectToolError(
          await client.callTool({
            name: 'search_osti_records',
            arguments: { keyword: 'x', offset: 3, limit: 20 }
          })
        )
      ).toContain('multiple of limit');
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('tools/call errors', () => {
    it('surfaces an upstream failure as a tool error', async () => {
      jest
        .spyOn(ostiAwardClient, 'search')
        .mockRejectedValue(new OstiApiError('OSTI Award API search failed (HTTP 503)', 503));
      expect(
        expectToolError(
          await client.callTool({ name: 'search_osti_awards', arguments: { keyword: 'x' } })
        )
      ).toBe('OSTI Award API search failed (HTTP 503)');
    });

    it('reports a missing award as a tool error', async () => {
      jest.spyOn(ostiAwardClient, 'getAward').mockResolvedValue(null);
      expect(
        expectToolError(await client.callTool({ name: 'get_osti_award', arguments: { ostiId: 9 } }))
      ).toBe('No OSTI award with OSTI ID 9');
    });
  });

  describe('resources', () => {
    it('lists the three resource templates', async () => {
      const { resourceTemplates } = await client.listResourceTemplates();
      expect(resourceTemplates.map((t) => t.uriTemplate).sort()).toEqual([
        'osti://award/{ostiId}',
        'osti://record/{ostiId}',
        'osti://vocabulary/{name}'
      ]);
      expect(resourceTemplates.every((t) => t.mimeType === 'application/json')).toBe(true);
    });

    it('reads an award, a record and a vocabulary', async () => {
      const getAward = jest.spyOn(ostiAwardClient, 'getAward').mockResolvedValue(fullAward());
      jest.spyOn(ostiRecordsClient, 'getRecord').mockResolvedValue(record());
      jest.spyOn(ostiAwardClient, 'getVocabulary').mockResolvedValue([{ code: 'EMSL' }]);

      const award = await client.readResource({ uri: 'osti://award/60012460' });
      expect(getAward).toHaveBeenCalledWith(60012460, expect.anything());
      const [content] = award.contents as { uri: string; mimeType?: string; text: string }[];
      expect(content).toMatchObject({ uri: 'osti://award/60012460', mimeType: 'application/json' });
      expect((JSON.parse(content.text) as OstiAward).ostiId).toBe(60012460);

      const rec = await client.readResource({ uri: 'osti://record/17258222' });
      expect((rec.contents[0] as { text: string }).text).toContain('17258222');

      const vocab = await client.readResource({ uri: 'osti://vocabulary/sites' });
      expect(JSON.parse((vocab.contents[0] as { text: string }).text)).toEqual([{ code: 'EMSL' }]);
    });

    it('rejects missing or malformed resources without bad API calls', async () => {
      jest.spyOn(ostiAwardClient, 'getAward').mockResolvedValue(null);
      const vocab = jest.spyOn(ostiAwardClient, 'getVocabulary');
      await expect(client.readResource({ uri: 'osti://award/1' })).rejects.toMatchObject({
        code: -32602,
        message: expect.stringContaining('No OSTI award with OSTI ID 1') as string
      });
      await expect(client.readResource({ uri: 'osti://award/abc' })).rejects.toThrow(
        'No OSTI award with OSTI ID abc'
      );
      await expect(client.readResource({ uri: 'osti://vocabulary/bogus' })).rejects.toThrow(
        'Unknown vocabulary bogus'
      );
      expect(vocab).not.toHaveBeenCalled();
    });
  });
});

describe.each<Era>(['legacy', 'modern'])('with an API key (%s era)', (era) => {
  let conn: Connection;

  beforeEach(async () => {
    conn = await connect(era, { keyedTools: true });
  });

  afterEach(async () => {
    await conn.close();
  });

  it('also lists the keyed lookup tools and mentions them in the instructions', async () => {
    const { tools } = await conn.client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...PUBLIC_TOOLS, ...KEYED_TOOLS].sort());
    expect(conn.client.getInstructions()).toBe(`${SERVER_INSTRUCTIONS}\n${KEYED_TOOLS_NOTE}`);
  });

  it('calls lookup_award_by_number with a required leadSite', async () => {
    const spy = jest.spyOn(ostiAwardClient, 'lookupByAwardNumber').mockResolvedValue(fullAward());
    const data = expectSuccess(
      await conn.client.callTool({
        name: 'lookup_award_by_number',
        arguments: { awardNumber: 'FUS166.OLCF', leadSite: 'ASCRINCITE' }
      })
    );
    expect(spy).toHaveBeenCalledWith('FUS166.OLCF', 'ASCRINCITE', expect.anything());
    expect((data.award as OstiAward).ostiId).toBe(60012460);

    expect(
      expectToolError(
        await conn.client.callTool({
          name: 'lookup_award_by_number',
          arguments: { awardNumber: 'FUS166.OLCF' }
        })
      )
    ).toContain('Input validation error');
  });

  it('calls lookup_organization', async () => {
    jest
      .spyOn(ostiAwardClient, 'lookupOrganization')
      .mockResolvedValue([
        { rorId: '05h992307', name: 'Pacific Northwest National Laboratory', countryCode: 'US' }
      ]);
    const data = expectSuccess(
      await conn.client.callTool({
        name: 'lookup_organization',
        arguments: { query: 'Pacific Northwest' }
      })
    );
    expect(data).toMatchObject({ query: 'Pacific Northwest', by: 'name', count: 1 });
  });
});
