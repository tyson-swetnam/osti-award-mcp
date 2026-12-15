/**
 * Live end-to-end tests: the BUILT server (build/index.js) driven by the MCP
 * client SDK against the real OSTI APIs, over stdio on both protocol eras and
 * over Streamable HTTP.
 *
 * Skipped unless OSTI_LIVE=1. `npm run test:live` builds first.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { createServer as createNetServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const live = process.env.OSTI_LIVE === '1' ? describe : describe.skip;

const SERVER_ENTRY = path.resolve(process.cwd(), 'build', 'index.js');
const MODERN = '2026-07-28';
const PUBLIC_TOOLS = [
  'get_osti_award',
  'get_osti_record',
  'list_osti_vocabularies',
  'search_osti_awards',
  'search_osti_records'
];

function childEnv(extra: Record<string, string> = {}): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== 'OSTI_API_KEY') {
      env[key] = value;
    }
  }
  return { ...env, LOG_LEVEL: 'error', ...extra };
}

/** structuredContent of a tool result; a tool error fails with its message instead of a TypeError. */
function toolData<T>(result: {
  isError?: boolean;
  structuredContent?: unknown;
  content?: unknown;
}): T {
  if (result.isError || result.structuredContent === undefined) {
    throw new Error(`Tool call failed: ${JSON.stringify(result.content)}`);
  }
  return result.structuredContent as T;
}

async function freePort(): Promise<number> {
  const server = createNetServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  server.close();
  return port;
}

live.each<['legacy' | 'modern']>([['legacy'], ['modern']])(
  'built server over stdio (%s era)',
  (era) => {
    let client: Client;

    beforeAll(async () => {
      expect(existsSync(SERVER_ENTRY)).toBe(true);
      client =
        era === 'modern'
          ? new Client(
              { name: 'osti-live', version: '1.0.0' },
              { versionNegotiation: { mode: { pin: MODERN } } }
            )
          : new Client({ name: 'osti-live', version: '1.0.0' });
      await client.connect(
        new StdioClientTransport({
          command: process.execPath,
          args: [SERVER_ENTRY],
          env: childEnv()
        })
      );
    });

    afterAll(async () => {
      await client?.close();
    });

    it('lists the public tools (no key in the environment)', async () => {
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual(PUBLIC_TOOLS);
    });

    it('searches awards and pages to the next offset', async () => {
      const first = await client.callTool({
        name: 'search_osti_awards',
        arguments: { keyword: 'fusion', limit: 3 }
      });
      const data = first.structuredContent as { awards: { ostiId: number }[]; nextOffset?: number };
      expect(first.isError).toBeFalsy();
      expect(data.awards).toHaveLength(3);
      expect(data.nextOffset).toBe(3);

      const second = await client.callTool({
        name: 'search_osti_awards',
        arguments: { keyword: 'fusion', limit: 3, offset: 3 }
      });
      const next = second.structuredContent as { awards: { ostiId: number }[] };
      const firstIds = new Set(data.awards.map((a) => a.ostiId));
      expect(next.awards.every((a) => !firstIds.has(a.ostiId))).toBe(true);
    });

    it('gets an award and a record, and reports a missing award as a tool error', async () => {
      const award = await client.callTool({
        name: 'get_osti_award',
        arguments: { ostiId: 60012460 }
      });
      expect(toolData<{ award: { leadSite: string } }>(award).award.leadSite).toBe('ASCRINCITE');
      const rec = await client.callTool({
        name: 'get_osti_record',
        arguments: { ostiId: '17258222' }
      });
      expect(toolData<{ record: { doi: string } }>(rec).record.doi).toBe('10.1063/5.0353742');
      const missing = await client.callTool({
        name: 'get_osti_award',
        arguments: { ostiId: 99999999 }
      });
      expect(missing.isError).toBe(true);
    });

    it('reads an award resource', async () => {
      const { contents } = await client.readResource({ uri: 'osti://award/60012460' });
      expect((contents[0] as { text: string }).text).toContain('FUS166.OLCF');
    });
  }
);

live('built server over Streamable HTTP', () => {
  let child: ChildProcess;
  let client: Client;
  let port: number;

  beforeAll(async () => {
    port = await freePort();
    child = spawn(process.execPath, [SERVER_ENTRY, '--http'], {
      env: childEnv({ PORT: String(port) }),
      stdio: ['ignore', 'ignore', 'inherit']
    });
    for (let i = 0; i < 50; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/health`);
        if (res.ok) {
          break;
        }
      } catch {
        // not listening yet
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    client = new Client({ name: 'osti-live-http', version: '1.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`))
    );
  });

  afterAll(async () => {
    await client?.close();
    child?.kill();
  });

  it('serves a live vocabulary call', async () => {
    const result = await client.callTool({
      name: 'list_osti_vocabularies',
      arguments: { vocabulary: 'roles' }
    });
    expect((result.structuredContent as { count: number }).count).toBeGreaterThan(0);
  });
});
