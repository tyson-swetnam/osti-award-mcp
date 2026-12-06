import {
  clean,
  cleanText,
  formatOrcid,
  normalizeAward,
  normalizeRecord,
  parseAuthor,
  toAwardSummary,
  toDate,
  toRecordSummary
} from '../../src/utils/normalize.js';
import type { RawFullAward, RawSearchAward } from '../../src/types/osti-api.types.js';
import { award60012460, award60018216, record17258222, searchPage } from '../support/fixtures.js';

describe('small helpers', () => {
  it('clean trims and drops blanks', () => {
    expect(clean('  x ')).toBe('x');
    expect(clean('   ')).toBeUndefined();
    expect(clean(12)).toBe('12');
    expect(clean(null)).toBeUndefined();
  });

  it('cleanText removes NBSP and "~" padding', () => {
    const raw = 'systems. ~       ';
    expect(cleanText(raw)).toBe('systems.');
    expect(cleanText('a ~ b')).toBe('a b');
    expect(cleanText('approx ~10 K')).toBe('approx ~10 K');
  });

  it('toDate cuts ISO date-times to YYYY-MM-DD', () => {
    expect(toDate('2024-01-01T00:00:00Z')).toBe('2024-01-01');
    expect(toDate('2027-01-01')).toBe('2027-01-01');
    expect(toDate('soon')).toBeUndefined();
  });

  it('formatOrcid hyphenates bare 16-digit iDs', () => {
    expect(formatOrcid('0000000238292454')).toBe('0000-0002-3829-2454');
    expect(formatOrcid('000000021694233x')).toBe('0000-0002-1694-233X');
    expect(formatOrcid('https://orcid.org/0000-0002-3829-2454')).toBe('0000-0002-3829-2454');
    expect(formatOrcid('not an orcid')).toBe('not an orcid');
    expect(formatOrcid('')).toBeUndefined();
  });
});

describe('normalizeAward', () => {
  it('normalizes a search doc (ISO dates, child lists, no affiliations)', () => {
    const doc = searchPage().response!.docs![0];
    const award = normalizeAward(doc);
    expect(award).toMatchObject({
      ostiId: 60012460,
      awardNumber: 'FUS166.OLCF',
      leadSite: 'ASCRINCITE',
      doi: '10.46936/INCITE/60012460',
      doiUrl: 'https://doi.org/10.46936/INCITE/60012460',
      landingUrl: 'https://www.osti.gov/award-doi-service/biblio/10.46936/INCITE/60012460',
      title: 'Advancing Fusion and Fission Energy through Exascale',
      startDate: '2024-01-01',
      endDate: '2027-01-01',
      status: 'V',
      firstSubmitted: '2024-01-19'
    });
    expect(award.funders).toEqual([
      {
        name: 'Office of Advanced Scientific Computing Research',
        fundingType: 'facilities',
        funderId: '100000015'
      },
      { name: 'ORNL-OLCF', fundingType: 'facilities', funderId: '100000015' }
    ]);
    expect(award.investigators).toEqual([
      {
        name: 'Elia Merzari',
        firstName: 'Elia',
        lastName: 'Merzari',
        role: 'investigator',
        startDate: '2024-01-01',
        endDate: '2027-01-01'
      }
    ]);
    expect(award.description?.endsWith('energy systems.')).toBe(true);
  });

  it('normalizes the full record of the same award to the same core fields', () => {
    const fromSearch = normalizeAward(searchPage().response!.docs![0]);
    const full = normalizeAward(award60012460());
    for (const key of [
      'ostiId',
      'awardNumber',
      'leadSite',
      'doi',
      'title',
      'startDate',
      'endDate',
      'status',
      'description'
    ] as const) {
      expect(full[key]).toEqual(fromSearch[key]);
    }
    expect(full.fundingType).toBe('facilities');
    expect(full.funders).toEqual([{ name: 'ORNL-OLCF', fundingType: 'facilities' }]);
    expect(full.investigators?.[0].affiliations).toEqual([
      { name: 'Pennsylvania State University', country: 'US' }
    ]);
    expect(full.hidden).toBe(false);
    expect(full.doiInfix).toBe('INCITE');
  });

  it('keeps ORCID iDs, ROR IDs, URLs and identifier numbers, and omits a missing end date', () => {
    const award = normalizeAward(award60018216());
    expect(award.endDate).toBeUndefined();
    expect(award.urls).toEqual(['https://sc-data.emsl.pnnl.gov/?projectId=62319']);
    expect(award.identifierNumbers).toEqual(['dc823fb6-8cfe-5c1e-b793-6f545ab74fe9']);
    expect(award.investigators).toHaveLength(5);
    expect(award.investigators?.[0]).toMatchObject({
      name: 'William Chrisler',
      orcid: '0000-0002-3829-2454',
      affiliations: [
        { name: 'Pacific Northwest National Laboratory', country: 'US', rorId: '05h992307' }
      ]
    });
    expect(award.investigators?.find((i) => i.role === 'lead_investigator')?.name).toBe(
      'Nicholas Reichart'
    );
    expect(award).not.toHaveProperty('funders');
    expect(award).not.toHaveProperty('relatedIdentifiers');
  });

  it('flattens related identifiers in either documented shape', () => {
    const raw: RawFullAward = {
      ...award60012460(),
      related_idents: [
        { relation: 'Finances', identifier: '10.1000/abc', type: 'doi' },
        [{ relation: 'Compiles', identifier: ' http://example.com ', type: 'uri' }],
        { relation: 'Finances', identifier: '', type: 'doi' }
      ]
    };
    expect(normalizeAward(raw).relatedIdentifiers).toEqual([
      { identifier: '10.1000/abc', type: 'doi', relation: 'Finances' },
      { identifier: 'http://example.com', type: 'uri', relation: 'Compiles' }
    ]);
  });

  it('copes with a bare search doc', () => {
    const doc: RawSearchAward = { osti_id: 1, award_title: ' ' };
    expect(normalizeAward(doc)).toEqual({ ostiId: 1 });
  });
});

describe('toAwardSummary', () => {
  it('keeps the summary fields with names only', () => {
    const summary = toAwardSummary(normalizeAward(award60018216()));
    expect(Object.keys(summary)).toEqual([
      'ostiId',
      'awardNumber',
      'leadSite',
      'doi',
      'title',
      'startDate',
      'fundingType',
      'investigators'
    ]);
    expect(summary.investigators).toContain('Nicholas Reichart (lead_investigator)');
    expect(summary.investigators).toContain('William Chrisler');
  });

  it('deduplicates funder names', () => {
    const summary = toAwardSummary(normalizeAward(searchPage().response!.docs![0]));
    expect(summary.funders).toEqual([
      'Office of Advanced Scientific Computing Research',
      'ORNL-OLCF'
    ]);
  });
});

describe('OSTI.GOV records', () => {
  it('parses author strings with affiliation and ORCID', () => {
    expect(
      parseAuthor(
        'Howard, N. T. [MIT Plasma Science and Fusion Center, Cambridge, MA (United States)] (ORCID:0000000247052743)'
      )
    ).toEqual({
      name: 'Howard, N. T.',
      affiliation: 'MIT Plasma Science and Fusion Center, Cambridge, MA (United States)',
      orcid: '0000-0002-4705-2743'
    });
    expect(parseAuthor('Smith, J.')).toEqual({ name: 'Smith, J.' });
  });

  it('normalizes a record', () => {
    const rec = normalizeRecord(record17258222()[0]);
    expect(rec).toMatchObject({
      ostiId: '17258222',
      productType: 'Journal Article',
      doi: '10.1063/5.0353742',
      journal: 'Review of Scientific Instruments',
      publicationDate: '2026-10-01',
      doeContractNumbers: ['FC02-04ER54698', 'SC0014264'],
      citationUrl: 'https://www.osti.gov/biblio/17258222'
    });
    expect(rec.authors?.length).toBeGreaterThan(1);
    expect(rec.sponsorOrgs?.[0]).toContain('Fusion Energy Sciences');
  });

  it('summarizes a record without the description', () => {
    const summary = toRecordSummary(normalizeRecord(record17258222()[0]));
    expect(summary).not.toHaveProperty('description');
    expect((summary.authors as string[]).every((a) => typeof a === 'string')).toBe(true);
  });

  it('caps summary authors at 10', () => {
    const raw = { osti_id: 5, authors: Array.from({ length: 13 }, (_, i) => `Author ${i}`) };
    expect(toRecordSummary(normalizeRecord(raw)).authors).toHaveLength(11);
  });
});
