/**
 * Types for the two upstream OSTI APIs, raw (as served) and normalized (as
 * returned by the tools).
 *
 * Award DOI Service API (https://www.osti.gov/award-doi-service/api/v1),
 * GET /search parameters verified live 2026-12-06 (scripts/probe-osti-api.sh):
 *
 * - Honoured: q (Solr syntax, but every hyphen is stripped), sort (fields
 *   score, date_start, date_end, date_award_submitted_last, award_title,
 *   osti_id; an unknown field is HTTP 400), rows (1000 accepted), start (no
 *   10k cap), award_num, award_doi, osti_id (exact, via fq; hyphens kept),
 *   investigator (wildcard join on person full_name), lead_site,
 *   award_date_start / award_date_end (EXACT match on date_start / date_end,
 *   value must be YYYY-MM-DDT00:00:00Z).
 * - Silently ignored: title (returns every award), fq, fl.
 */

// ---------------------------------------------------------------------------
// Award DOI Service: raw shapes
// ---------------------------------------------------------------------------

/** A Solr child-document list as embedded in search results */
export interface RawSolrChildList<T> {
  numFound?: number;
  start?: number;
  numFoundExact?: boolean;
  docs?: T[];
}

export interface RawSearchFunder {
  type?: string;
  funder_id?: number | string;
  funder_name?: string;
  funding_type?: string;
}

export interface RawSearchPerson {
  type?: string;
  role?: string;
  orcid_id?: string;
  first_name?: string;
  last_name?: string;
  date_start?: string;
  date_end?: string;
}

/** One award as returned by GET /search (no affiliations, ISO date-times) */
export interface RawSearchAward {
  osti_id: number;
  type?: string;
  lead_site?: string;
  award_num?: string;
  award_status?: string;
  award_visible?: boolean;
  award_doi?: string;
  award_landing_url?: string;
  award_title?: string;
  award_description?: string;
  date_start?: string;
  date_end?: string;
  date_award_submitted_first?: string;
  date_award_submitted_last?: string;
  funders?: RawSolrChildList<RawSearchFunder>;
  persons?: RawSolrChildList<RawSearchPerson>;
  [key: string]: unknown;
}

export interface RawAffiliation {
  organization_name?: string;
  organization_country?: string;
  ror_id?: string;
}

export interface RawInvestigator {
  first_name?: string;
  last_name?: string;
  investigator_orcid?: string;
  role?: string;
  investigator_start_date?: string;
  investigator_end_date?: string;
  affiliations?: RawAffiliation[];
}

export interface RawRelatedIdentifier {
  relation?: string;
  identifier?: string;
  type?: string;
}

/** One award as returned by GET /{osti_id} (affiliations, plain dates) */
export interface RawFullAward {
  osti_id: number;
  lead_site?: string;
  award_num?: string;
  award_doi?: string;
  doi_infix?: string;
  ident_nums?: string[];
  award_title?: string;
  award_description?: string;
  award_date_range_start?: string;
  award_date_range_end?: string;
  award_status?: string;
  is_hidden?: boolean;
  investigator?: RawInvestigator[];
  additional_fund_org?: { funder?: string; funding_type?: string }[];
  // The spec types this as an array of arrays; examples show a flat array
  related_idents?: (RawRelatedIdentifier | RawRelatedIdentifier[])[];
  award_funding_type?: string;
  award_urls?: string[];
  [key: string]: unknown;
}

export interface RawSearchResponse {
  responseHeader?: { status?: number; QTime?: number; params?: Record<string, unknown> };
  response?: {
    numFound?: number;
    start?: number;
    numFoundExact?: boolean;
    docs?: RawSearchAward[];
  };
}

/** Parameters of GET /search that the client sends (only verified ones) */
export interface AwardSearchParams {
  q?: string;
  sort?: string;
  rows?: number;
  start?: number;
  award_num?: string;
  award_doi?: string;
  osti_id?: number;
  investigator?: string;
  lead_site?: string;
}

/** Every parameter name the client may send to GET /search */
export const AWARD_SEARCH_PARAM_NAMES = [
  'q',
  'sort',
  'rows',
  'start',
  'award_num',
  'award_doi',
  'osti_id',
  'investigator',
  'lead_site'
] as const satisfies readonly (keyof AwardSearchParams)[];

// ---------------------------------------------------------------------------
// Award DOI Service: normalized shapes
// ---------------------------------------------------------------------------

export interface Affiliation {
  name?: string;
  country?: string;
  rorId?: string;
}

export interface Investigator {
  name: string;
  firstName?: string;
  lastName?: string;
  role?: string;
  /** Hyphenated ORCID iD, e.g. 0000-0002-3829-2454 */
  orcid?: string;
  startDate?: string;
  endDate?: string;
  affiliations?: Affiliation[];
}

export interface Funder {
  name: string;
  fundingType?: string;
  funderId?: string;
}

export interface RelatedIdentifier {
  identifier: string;
  type?: string;
  relation?: string;
}

/** An award in one shape, whichever endpoint it came from */
export interface OstiAward {
  ostiId: number;
  awardNumber?: string;
  leadSite?: string;
  doi?: string;
  doiUrl?: string;
  landingUrl?: string;
  title?: string;
  description?: string;
  /** YYYY-MM-DD */
  startDate?: string;
  /** YYYY-MM-DD */
  endDate?: string;
  /** Upstream status code, passed through (e.g. "V"); its meaning is undocumented */
  status?: string;
  fundingType?: string;
  funders?: Funder[];
  investigators?: Investigator[];
  relatedIdentifiers?: RelatedIdentifier[];
  urls?: string[];
  identifierNumbers?: string[];
  doiInfix?: string;
  hidden?: boolean;
  /** YYYY-MM-DD; search results only */
  firstSubmitted?: string;
  /** YYYY-MM-DD; search results only */
  lastSubmitted?: string;
}

// ---------------------------------------------------------------------------
// Vocabularies and keyed lookups
// ---------------------------------------------------------------------------

export const VOCABULARIES = [
  'sites',
  'funding-types',
  'roles',
  'relation-types',
  'identifier-types',
  'countries'
] as const;
export type Vocabulary = (typeof VOCABULARIES)[number];

export interface VocabularyEntry {
  code: string;
  description?: string;
  [key: string]: unknown;
}

export interface OrganizationMatch {
  rorId?: string;
  name?: string;
  countryCode?: string;
}

// ---------------------------------------------------------------------------
// OSTI.GOV v1 records
// ---------------------------------------------------------------------------

export interface RawOstiRecord {
  osti_id: string | number;
  title?: string;
  authors?: string[];
  description?: string;
  doi?: string;
  product_type?: string;
  publication_date?: string;
  entry_date?: string;
  journal_name?: string;
  journal_volume?: string;
  journal_issue?: string;
  publisher?: string;
  sponsor_orgs?: string[];
  research_orgs?: string[];
  subjects?: string[];
  doe_contract_number?: string;
  report_number?: string;
  language?: string;
  links?: { rel?: string; href?: string }[];
  [key: string]: unknown;
}

/** Parameters of GET /records that the client sends */
export interface RecordSearchParams {
  q?: string;
  title?: string;
  author?: string;
  doi?: string;
  identifier?: string;
  sponsor_org?: string;
  research_org?: string;
  subject?: string;
  publication_date_start?: string;
  publication_date_end?: string;
  has_fulltext?: boolean;
  sort?: string;
  order?: 'asc' | 'desc';
  page?: number;
  rows?: number;
}

export interface RecordAuthor {
  name: string;
  affiliation?: string;
  orcid?: string;
}

export interface OstiRecord {
  ostiId: string;
  title?: string;
  productType?: string;
  authors?: RecordAuthor[];
  publicationDate?: string;
  doi?: string;
  journal?: string;
  journalVolume?: string;
  journalIssue?: string;
  publisher?: string;
  sponsorOrgs?: string[];
  researchOrgs?: string[];
  doeContractNumbers?: string[];
  subjects?: string[];
  description?: string;
  citationUrl?: string;
  fulltextUrl?: string;
  entryDate?: string;
  [key: string]: unknown;
}
