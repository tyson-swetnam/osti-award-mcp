/**
 * Real, trimmed API responses (captured by scripts/probe-osti-api.sh and
 * curl), loaded fresh for each call so tests can't leak mutations.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import type {
  RawFullAward,
  RawOstiRecord,
  RawSearchResponse
} from '../../src/types/osti-api.types.js';
import { normalizeAward, normalizeRecord } from '../../src/utils/normalize.js';

export function fixture<T = unknown>(name: string): T {
  return JSON.parse(readFileSync(path.resolve(__dirname, '../fixtures', name), 'utf8')) as T;
}

/** GET /search?q=fusion&rows=3 (numFound 195) */
export const searchPage = (): RawSearchResponse => fixture('search-fusion-page.json');
/** GET /60012460: one investigator with an affiliation, one additional funder */
export const award60012460 = (): RawFullAward => fixture('award-60012460.json');
/** GET /60018216: five investigators with ORCID iDs and ROR IDs, award URLs, no end date */
export const award60018216 = (): RawFullAward => fixture('award-60018216.json');
/** GET /records?q=fusion&rows=2 */
export const recordsPage = (): RawOstiRecord[] => fixture('records-search.json');
/** GET /records/17258222 (a one-element list) */
export const record17258222 = (): RawOstiRecord[] => fixture('record-17258222.json');

export const searchAwards = () => (searchPage().response?.docs ?? []).map((d) => normalizeAward(d));
export const fullAward = () => normalizeAward(award60012460());
export const richAward = () => normalizeAward(award60018216());
export const records = () => recordsPage().map((r) => normalizeRecord(r));
export const record = () => normalizeRecord(record17258222()[0]);
