/**
 * MCP tool: get_osti_award. One award's full record, by OSTI ID or DOI, with
 * optional best-effort resolution of its related identifiers in OSTI.GOV.
 */

import {
  AwardDetailsOutputSchema,
  GetOstiAwardSchema,
  type AwardDetailsOutput
} from '../types/mcp-tools.types.js';
import type { OstiAward } from '../types/osti-api.types.js';
import { ostiAwardClient } from '../client/osti-award-client.js';
import { ostiRecordsClient } from '../client/osti-records-client.js';
import { NotFoundError, type ToolDefinition } from './shared.js';

export const MAX_RELATED = 10;

type RelatedRecord = NonNullable<AwardDetailsOutput['relatedRecords']>[number];

async function resolveRelated(
  award: OstiAward,
  signal: AbortSignal | undefined
): Promise<{ related: RelatedRecord[]; notes: string[] }> {
  const notes: string[] = [];
  const all = award.relatedIdentifiers ?? [];
  // The identifier-types vocabulary has no OSTI ID type, so only DOIs can be
  // looked up in OSTI.GOV
  const candidates = all.filter((r) => (r.type ?? '').toLowerCase() === 'doi');
  if (all.length === 0) {
    notes.push('This award lists no related identifiers, so there is nothing to resolve.');
  } else if (candidates.length === 0) {
    notes.push('None of the related identifiers is a DOI, so none was looked up.');
  }
  if (candidates.length > MAX_RELATED) {
    notes.push(
      `Only the first ${MAX_RELATED} of ${candidates.length} related DOIs were looked up.`
    );
  }
  const related: RelatedRecord[] = [];
  for (const rel of candidates.slice(0, MAX_RELATED)) {
    const base: RelatedRecord = {
      identifier: rel.identifier,
      type: rel.type,
      relation: rel.relation
    };
    try {
      const doi = rel.identifier.replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:)/i, '');
      const record = await ostiRecordsClient.getRecordByDoi(doi, { signal });
      related.push(record ? { ...base, record } : { ...base, error: 'Not found in OSTI.GOV' });
    } catch (error) {
      related.push({ ...base, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { related, notes };
}

export const getOstiAwardTool: ToolDefinition<
  typeof GetOstiAwardSchema,
  typeof AwardDetailsOutputSchema
> = {
  name: 'get_osti_award',
  title: 'Get OSTI Award',
  description:
    'Full record of one OSTI award by OSTI ID or award DOI: investigators with roles, ORCID iDs and affiliations (with ROR IDs), ' +
    'funders, funding type, dates, description, award URLs and related identifiers. ' +
    "resolveRelated looks the award's related DOIs up in OSTI.GOV (best effort; most awards list none).",
  inputSchema: GetOstiAwardSchema,
  outputSchema: AwardDetailsOutputSchema,
  handler: async (input, ctx) => {
    const signal = ctx?.signal;
    const award =
      input.ostiId !== undefined
        ? await ostiAwardClient.getAward(input.ostiId, { signal })
        : await ostiAwardClient.getAwardByDoi(input.doi ?? '', { signal });
    if (!award) {
      throw new NotFoundError(
        input.ostiId !== undefined
          ? `No OSTI award with OSTI ID ${input.ostiId}`
          : `No OSTI award with DOI ${input.doi}`
      );
    }
    const record: Record<string, unknown> = { ...award };
    if (!input.includeDescription) {
      delete record.description;
    }
    if (!input.resolveRelated) {
      return { award: record };
    }
    const { related, notes } = await resolveRelated(award, signal);
    return {
      award: record,
      ...(related.length > 0 ? { relatedRecords: related } : {}),
      ...(notes.length > 0 ? { notes } : {})
    };
  }
};
