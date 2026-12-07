/**
 * Normalization of upstream records into the shapes the tools return.
 *
 * The Award DOI Service serves an award in two shapes: GET /search docs
 * (ISO date-times, Solr child lists of funders and persons, no affiliations)
 * and GET /{osti_id} records (plain dates, investigators with affiliations,
 * related identifiers). normalizeAward accepts either and returns OstiAward.
 */

import type {
  Affiliation,
  Funder,
  Investigator,
  OstiAward,
  OstiRecord,
  RawFullAward,
  RawOstiRecord,
  RawRelatedIdentifier,
  RawSearchAward,
  RecordAuthor,
  RelatedIdentifier
} from '../types/osti-api.types.js';

export const DOI_RESOLVER = 'https://doi.org/';
export const AWARD_LANDING_BASE = 'https://www.osti.gov/award-doi-service/biblio/';

/** Trim a string; undefined for missing or blank values */
export function clean(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return undefined;
  }
  const text = String(value).trim();
  return text === '' ? undefined : text;
}

/**
 * Clean free text: drop the "~" padding some sites submit and collapse runs
 * of whitespace (JavaScript's \s includes the NBSPs that pad some records).
 */
export function cleanText(value: unknown): string | undefined {
  const text = clean(value);
  if (!text) {
    return undefined;
  }
  const cleaned = text
    .replace(/\s+~(\s+|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned === '' ? undefined : cleaned;
}

/** "2024-01-01T00:00:00Z" or "2024-01-01" to "2024-01-01" */
export function toDate(value: unknown): string | undefined {
  const text = clean(value);
  const match = text ? /^(\d{4}-\d{2}-\d{2})/.exec(text) : null;
  return match ? match[1] : undefined;
}

/** "0000000238292454" to "0000-0002-3829-2454"; other forms pass through trimmed */
export function formatOrcid(value: unknown): string | undefined {
  const text = clean(value);
  if (!text) {
    return undefined;
  }
  const bare = text.replace(/^https?:\/\/orcid\.org\//i, '').replace(/-/g, '');
  if (/^\d{15}[\dX]$/i.test(bare)) {
    return bare.toUpperCase().replace(/(.{4})(?=.)/g, '$1-');
  }
  return text;
}

function personName(first?: string, last?: string): string {
  return [first, last].filter(Boolean).join(' ') || 'Unknown';
}

function compact<T extends object>(record: T): T {
  for (const [key, value] of Object.entries(record)) {
    if (value === undefined || (Array.isArray(value) && value.length === 0)) {
      delete (record as Record<string, unknown>)[key];
    }
  }
  return record;
}

function isFullAward(raw: RawSearchAward | RawFullAward): raw is RawFullAward {
  return (
    'award_date_range_start' in raw ||
    'investigator' in raw ||
    'additional_fund_org' in raw ||
    'award_funding_type' in raw ||
    'is_hidden' in raw
  );
}

function landing(doi: string | undefined): string | undefined {
  return doi ? `${AWARD_LANDING_BASE}${doi}` : undefined;
}

function normalizeSearchAward(raw: RawSearchAward): OstiAward {
  const doi = clean(raw.award_doi);
  const funders: Funder[] = (raw.funders?.docs ?? [])
    .map((f) =>
      compact<Funder>({
        name: clean(f.funder_name) ?? 'Unknown',
        fundingType: clean(f.funding_type),
        funderId: clean(f.funder_id)
      })
    )
    .filter((f) => f.name !== 'Unknown' || f.fundingType);
  const investigators: Investigator[] = (raw.persons?.docs ?? []).map((p) =>
    compact<Investigator>({
      name: personName(clean(p.first_name), clean(p.last_name)),
      firstName: clean(p.first_name),
      lastName: clean(p.last_name),
      role: clean(p.role),
      orcid: formatOrcid(p.orcid_id),
      startDate: toDate(p.date_start),
      endDate: toDate(p.date_end)
    })
  );
  return compact<OstiAward>({
    ostiId: Number(raw.osti_id),
    awardNumber: clean(raw.award_num),
    leadSite: clean(raw.lead_site),
    doi,
    doiUrl: doi ? `${DOI_RESOLVER}${doi}` : undefined,
    landingUrl: clean(raw.award_landing_url) ?? landing(doi),
    title: cleanText(raw.award_title),
    description: cleanText(raw.award_description),
    startDate: toDate(raw.date_start),
    endDate: toDate(raw.date_end),
    status: clean(raw.award_status),
    funders,
    investigators,
    firstSubmitted: toDate(raw.date_award_submitted_first),
    lastSubmitted: toDate(raw.date_award_submitted_last)
  });
}

function flattenRelated(raw: RawFullAward['related_idents']): RelatedIdentifier[] {
  const items: RawRelatedIdentifier[] = [];
  for (const entry of raw ?? []) {
    if (Array.isArray(entry)) {
      items.push(...entry);
    } else if (entry && typeof entry === 'object') {
      items.push(entry);
    }
  }
  const related: RelatedIdentifier[] = [];
  for (const r of items) {
    const identifier = clean(r.identifier);
    if (identifier) {
      related.push(
        compact<RelatedIdentifier>({ identifier, type: clean(r.type), relation: clean(r.relation) })
      );
    }
  }
  return related;
}

function normalizeFullAward(raw: RawFullAward): OstiAward {
  const doi = clean(raw.award_doi);
  const funders: Funder[] = [];
  for (const f of raw.additional_fund_org ?? []) {
    const name = clean(f.funder);
    if (name) {
      funders.push(compact<Funder>({ name, fundingType: clean(f.funding_type) }));
    }
  }
  const investigators: Investigator[] = (raw.investigator ?? []).map((i) =>
    compact<Investigator>({
      name: personName(clean(i.first_name), clean(i.last_name)),
      firstName: clean(i.first_name),
      lastName: clean(i.last_name),
      role: clean(i.role),
      orcid: formatOrcid(i.investigator_orcid),
      startDate: toDate(i.investigator_start_date),
      endDate: toDate(i.investigator_end_date),
      affiliations: (i.affiliations ?? [])
        .map((a) =>
          compact<Affiliation>({
            name: clean(a.organization_name),
            country: clean(a.organization_country),
            rorId: clean(a.ror_id)
          })
        )
        .filter((a) => Object.keys(a).length > 0)
    })
  );
  return compact<OstiAward>({
    ostiId: Number(raw.osti_id),
    awardNumber: clean(raw.award_num),
    leadSite: clean(raw.lead_site),
    doi,
    doiUrl: doi ? `${DOI_RESOLVER}${doi}` : undefined,
    landingUrl: landing(doi),
    title: cleanText(raw.award_title),
    description: cleanText(raw.award_description),
    startDate: toDate(raw.award_date_range_start),
    endDate: toDate(raw.award_date_range_end),
    status: clean(raw.award_status),
    fundingType: clean(raw.award_funding_type),
    funders,
    investigators,
    relatedIdentifiers: flattenRelated(raw.related_idents),
    urls: (raw.award_urls ?? []).map(clean).filter((u): u is string => Boolean(u)),
    identifierNumbers: (raw.ident_nums ?? []).map(clean).filter((u): u is string => Boolean(u)),
    doiInfix: clean(raw.doi_infix),
    hidden: typeof raw.is_hidden === 'boolean' ? raw.is_hidden : undefined
  });
}

/** Normalize an award from either upstream shape */
export function normalizeAward(raw: RawSearchAward | RawFullAward): OstiAward {
  return isFullAward(raw) ? normalizeFullAward(raw) : normalizeSearchAward(raw);
}

/**
 * Fields kept in a summary award: enough to identify, compare and follow up
 * on an award without the description or identifiers.
 */
export const AWARD_SUMMARY_FIELDS = [
  'ostiId',
  'awardNumber',
  'leadSite',
  'doi',
  'title',
  'startDate',
  'endDate',
  'fundingType',
  'funders',
  'investigators'
] as const satisfies readonly (keyof OstiAward)[];

/** Compact summary of an award: investigators as names, funders as names */
export function toAwardSummary(award: OstiAward): Record<string, unknown> {
  const summary: Record<string, unknown> = {};
  for (const field of AWARD_SUMMARY_FIELDS) {
    if (award[field] !== undefined) {
      summary[field] = award[field];
    }
  }
  if (award.investigators) {
    summary.investigators = award.investigators.map((i) =>
      i.role && i.role !== 'investigator' ? `${i.name} (${i.role})` : i.name
    );
  }
  if (award.funders) {
    summary.funders = [...new Set(award.funders.map((f) => f.name))];
  }
  return summary;
}

// ---------------------------------------------------------------------------
// OSTI.GOV v1 records
// ---------------------------------------------------------------------------

/**
 * v1 authors are strings like
 * "Howard, N. T. [MIT Plasma Science and Fusion Center, Cambridge, MA (United States)] (ORCID:0000000247052743)"
 */
export function parseAuthor(raw: string): RecordAuthor {
  let text = raw.trim();
  let orcid: string | undefined;
  const orcidMatch = /\s*\(ORCID:\s*([^)]+)\)\s*$/i.exec(text);
  if (orcidMatch) {
    orcid = formatOrcid(orcidMatch[1]);
    text = text.slice(0, orcidMatch.index).trim();
  }
  let affiliation: string | undefined;
  const affiliationMatch = /\s*\[(.*)\]\s*$/.exec(text);
  if (affiliationMatch) {
    affiliation = clean(affiliationMatch[1]);
    text = text.slice(0, affiliationMatch.index).trim();
  }
  return compact<RecordAuthor>({ name: text || 'Unknown', affiliation, orcid });
}

function splitList(value: unknown): string[] | undefined {
  const text = clean(value);
  if (!text) {
    return undefined;
  }
  const parts = text
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : undefined;
}

function strings(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const list = value.map(clean).filter((v): v is string => Boolean(v));
  return list.length > 0 ? list : undefined;
}

/** Normalize one OSTI.GOV v1 record */
export function normalizeRecord(raw: RawOstiRecord): OstiRecord {
  const links = Array.isArray(raw.links) ? raw.links : [];
  const link = (rel: string) => clean(links.find((l) => l?.rel === rel)?.href);
  return compact<OstiRecord>({
    ostiId: String(raw.osti_id),
    title: cleanText(raw.title),
    productType: clean(raw.product_type),
    authors: Array.isArray(raw.authors)
      ? raw.authors.filter((a) => typeof a === 'string').map(parseAuthor)
      : undefined,
    publicationDate: toDate(raw.publication_date),
    doi: clean(raw.doi),
    journal: clean(raw.journal_name),
    journalVolume: clean(raw.journal_volume),
    journalIssue: clean(raw.journal_issue),
    publisher: clean(raw.publisher),
    sponsorOrgs: strings(raw.sponsor_orgs),
    researchOrgs: strings(raw.research_orgs),
    doeContractNumbers: splitList(raw.doe_contract_number),
    reportNumber: clean(raw.report_number),
    subjects: strings(raw.subjects),
    description: cleanText(raw.description),
    language: clean(raw.language),
    citationUrl: link('citation') ?? `https://www.osti.gov/biblio/${String(raw.osti_id)}`,
    fulltextUrl: link('fulltext'),
    entryDate: toDate(raw.entry_date)
  });
}

export const RECORD_SUMMARY_FIELDS = [
  'ostiId',
  'title',
  'productType',
  'authors',
  'publicationDate',
  'doi',
  'journal',
  'sponsorOrgs',
  'researchOrgs',
  'doeContractNumbers',
  'citationUrl'
] as const;

/** Compact record: author names only (at most 10), no description */
export function toRecordSummary(record: OstiRecord): Record<string, unknown> {
  const summary: Record<string, unknown> = {};
  for (const field of RECORD_SUMMARY_FIELDS) {
    if (record[field] !== undefined) {
      summary[field] = record[field];
    }
  }
  if (record.authors) {
    const names = record.authors.map((a) => a.name);
    summary.authors =
      names.length > 10 ? [...names.slice(0, 10), `+${names.length - 10} more`] : names;
  }
  return summary;
}
