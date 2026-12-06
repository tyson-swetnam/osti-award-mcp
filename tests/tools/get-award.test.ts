import { ostiAwardClient } from '../../src/client/osti-award-client.js';
import { ostiRecordsClient } from '../../src/client/osti-records-client.js';
import { getOstiAwardTool, MAX_RELATED } from '../../src/tools/get-award.js';
import { AwardDetailsOutputSchema, GetOstiAwardSchema } from '../../src/types/mcp-tools.types.js';
import { fullAward, record, richAward } from '../support/fixtures.js';

const parse = (input: Record<string, unknown>) => GetOstiAwardSchema.parse(input);

afterEach(() => jest.restoreAllMocks());

describe('GetOstiAwardSchema', () => {
  it('needs exactly one of ostiId and doi', () => {
    expect(() => parse({})).toThrow('exactly one');
    expect(() => parse({ ostiId: 1, doi: '10.1/x' })).toThrow('exactly one');
    expect(parse({ doi: 'doi:10.46936/X/1' }).doi).toBe('10.46936/X/1');
  });
});

describe('get_osti_award', () => {
  it('returns the full record by OSTI ID', async () => {
    const spy = jest.spyOn(ostiAwardClient, 'getAward').mockResolvedValue(richAward());
    const out = await getOstiAwardTool.handler(parse({ ostiId: 60018216 }));
    expect(spy).toHaveBeenCalledWith(60018216, expect.anything());
    expect(AwardDetailsOutputSchema.parse(out)).toEqual(out);
    expect(out.award.investigators).toHaveLength(5);
    expect(out).not.toHaveProperty('relatedRecords');
  });

  it('looks up by DOI and can drop the description', async () => {
    const spy = jest.spyOn(ostiAwardClient, 'getAwardByDoi').mockResolvedValue(fullAward());
    const out = await getOstiAwardTool.handler(
      parse({ doi: 'https://doi.org/10.46936/INCITE/60012460', includeDescription: false })
    );
    expect(spy).toHaveBeenCalledWith('10.46936/INCITE/60012460', expect.anything());
    expect(out.award).not.toHaveProperty('description');
  });

  it('throws NotFoundError for a missing award', async () => {
    jest.spyOn(ostiAwardClient, 'getAward').mockResolvedValue(null);
    await expect(getOstiAwardTool.handler(parse({ ostiId: 1 }))).rejects.toThrow(
      'No OSTI award with OSTI ID 1'
    );
  });

  it('explains when there is nothing to resolve', async () => {
    jest.spyOn(ostiAwardClient, 'getAward').mockResolvedValue(fullAward());
    const out = await getOstiAwardTool.handler(parse({ ostiId: 60012460, resolveRelated: true }));
    expect(out.relatedRecords).toBeUndefined();
    expect(out.notes?.[0]).toContain('no related identifiers');
  });

  it('resolves related DOIs only, best effort', async () => {
    jest.spyOn(ostiAwardClient, 'getAward').mockResolvedValue({
      ...fullAward(),
      relatedIdentifiers: [
        { identifier: 'https://doi.org/10.1063/5.0353742', type: 'doi', relation: 'Finances' },
        { identifier: '17258222', type: 'other', relation: 'Finances' },
        { identifier: '10.9/missing', type: 'doi' },
        { identifier: 'https://example.org', type: 'uri' },
        { identifier: '10.9/boom', type: 'DOI' }
      ]
    });
    const byDoi = jest
      .spyOn(ostiRecordsClient, 'getRecordByDoi')
      .mockImplementation(async (doi) => {
        if (doi === '10.9/boom') {
          throw new Error('OSTI.GOV records API search failed (HTTP 503)');
        }
        return doi === '10.1063/5.0353742' ? record() : null;
      });
    const byId = jest.spyOn(ostiRecordsClient, 'getRecord');

    const out = await getOstiAwardTool.handler(parse({ ostiId: 60012460, resolveRelated: true }));

    expect(AwardDetailsOutputSchema.parse(out)).toEqual(out);
    expect(byDoi).toHaveBeenCalledWith('10.1063/5.0353742', expect.anything());
    expect(byId).not.toHaveBeenCalled();
    expect(out.relatedRecords?.map((r) => [r.identifier, r.record?.ostiId ?? r.error])).toEqual([
      ['https://doi.org/10.1063/5.0353742', '17258222'],
      ['10.9/missing', 'Not found in OSTI.GOV'],
      ['10.9/boom', 'OSTI.GOV records API search failed (HTTP 503)']
    ]);
  });

  it('explains when no related identifier is a DOI', async () => {
    jest.spyOn(ostiAwardClient, 'getAward').mockResolvedValue({
      ...fullAward(),
      relatedIdentifiers: [{ identifier: 'https://example.org', type: 'uri' }]
    });
    const out = await getOstiAwardTool.handler(parse({ ostiId: 1, resolveRelated: true }));
    expect(out.relatedRecords).toBeUndefined();
    expect(out.notes?.[0]).toContain('None of the related identifiers is a DOI');
  });

  it(`looks up at most ${MAX_RELATED} related identifiers`, async () => {
    jest.spyOn(ostiAwardClient, 'getAward').mockResolvedValue({
      ...fullAward(),
      relatedIdentifiers: Array.from({ length: 12 }, (_, i) => ({
        identifier: `10.1/${i}`,
        type: 'doi'
      }))
    });
    const lookup = jest.spyOn(ostiRecordsClient, 'getRecordByDoi').mockResolvedValue(null);
    const out = await getOstiAwardTool.handler(parse({ ostiId: 1, resolveRelated: true }));
    expect(lookup).toHaveBeenCalledTimes(MAX_RELATED);
    expect(out.notes?.[0]).toContain(`first ${MAX_RELATED} of 12 related DOIs`);
  });
});
