#!/usr/bin/env node
/**
 * Fast live smoke check of the built server. It completes a handshake on both
 * protocol eras, checks that tools/list has the public tools (plus the keyed
 * ones when OSTI_API_KEY is set) with output schemas, and makes one call per
 * public tool against the real OSTI APIs, checked through structuredContent.
 * It exits 1 on any failure.
 *
 * Usage: npm run validate:live   (builds first)
 * For the thorough suite, run npm run test:live.
 */
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const MODERN = '2026-07-28';
const PUBLIC_TOOLS = [
  'get_osti_award',
  'get_osti_record',
  'list_osti_vocabularies',
  'search_osti_awards',
  'search_osti_records'
];
const KEYED_TOOLS = ['lookup_award_by_number', 'lookup_organization'];
const TOOLS = (process.env.OSTI_API_KEY ? [...PUBLIC_TOOLS, ...KEYED_TOOLS] : PUBLIC_TOOLS).sort();

const serverParams = () => ({
  command: process.execPath,
  args: [new URL('../build/index.js', import.meta.url).pathname],
  env: { ...process.env, LOG_LEVEL: process.env.LOG_LEVEL || 'error' },
  stderr: 'inherit'
});

let failures = 0;
const check = (ok, label, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` - ${detail}` : ''}`);
  if (!ok) failures++;
};

const isPage = (d, key) =>
  Array.isArray(d?.[key]) && typeof d.totalResults === 'number' && typeof d.hasMore === 'boolean';

// Each case: tool, arguments, and a predicate on structuredContent
const cases = [
  [
    'search_osti_awards',
    { keyword: 'fusion', leadSite: 'ASCRINCITE', limit: 5 },
    (d) => isPage(d, 'awards') && d.returned > 0 && d.awards.every((a) => a.leadSite === 'ASCRINCITE')
  ],
  [
    'search_osti_awards',
    { leadSite: 'EMSL', startDateFrom: '2026-01-01', limit: 5 },
    (d) =>
      isPage(d, 'awards') &&
      d.returned > 0 &&
      d.dateScan?.complete === true &&
      d.awards.every((a) => a.leadSite === 'EMSL' && a.startDate >= '2026-01-01')
  ],
  [
    'get_osti_award',
    { ostiId: 60012460 },
    (d) =>
      d?.award?.ostiId === 60012460 &&
      d.award.investigators?.some((i) =>
        i.affiliations?.some((a) => a.name === 'Pennsylvania State University')
      )
  ],
  [
    'get_osti_award',
    { doi: '10.46936/INCITE/60012460' },
    (d) => d?.award?.ostiId === 60012460
  ],
  [
    'list_osti_vocabularies',
    { vocabulary: 'sites' },
    (d) => d?.count > 10 && d.entries.some((e) => e.code === 'EMSL')
  ],
  [
    'search_osti_records',
    { keyword: 'fusion', limit: 5 },
    (d) => isPage(d, 'records') && d.returned === 5 && d.records.every((r) => r.ostiId && r.title)
  ],
  [
    'get_osti_record',
    { ostiId: '17258222' },
    (d) => d?.record?.ostiId === '17258222' && d.record.authors?.length > 0
  ]
];

async function connect(era) {
  const client =
    era === 'modern'
      ? new Client(
          { name: 'osti-award-validate', version: '1.0.0' },
          { versionNegotiation: { mode: { pin: MODERN } } }
        )
      : new Client({ name: 'osti-award-validate-legacy', version: '1.0.0' });
  await client.connect(new StdioClientTransport(serverParams()));
  return client;
}

async function run() {
  for (const era of ['legacy', 'modern']) {
    const client = await connect(era);
    try {
      const version = client.getNegotiatedProtocolVersion();
      check(
        client.getProtocolEra() === era && (era === 'legacy' || version === MODERN),
        `${era} handshake`,
        `${version} era=${client.getProtocolEra()}`
      );
      const { tools } = await client.listTools();
      const names = tools.map((t) => t.name).sort();
      check(
        JSON.stringify(names) === JSON.stringify(TOOLS) &&
          tools.every((t) => t.outputSchema?.type === 'object'),
        `${era} tools/list`,
        names.join(', ')
      );
    } finally {
      await client.close();
    }
  }

  const client = await connect('modern');
  try {
    for (const [name, args, predicate] of cases) {
      const label = `${name} ${JSON.stringify(args)}`;
      try {
        const res = await client.callTool({ name, arguments: args });
        if (res.isError) {
          check(false, label, res.content?.[0]?.text?.slice(0, 200));
          continue;
        }
        const data = res.structuredContent;
        const list = data?.awards ?? data?.records;
        const summary = Array.isArray(list)
          ? `${data.returned} of ${data.totalResults}${data.dateScan ? ` (scanned ${data.dateScan.scanned}, complete ${data.dateScan.complete})` : ''}`
          : `keys: ${Object.keys(data ?? {})
              .slice(0, 6)
              .join(',')}`;
        check(Boolean(predicate(data)), label, summary);
      } catch (error) {
        check(false, label, error.message);
      }
    }
  } finally {
    await client.close();
  }
}

try {
  await run();
} catch (error) {
  check(false, 'run', error?.stack ?? String(error));
}
console.log(failures ? `\n${failures} failure(s)` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
