/**
 * MCP tool: list_osti_vocabularies. The Award DOI Service's controlled
 * vocabularies (lead sites, funding types, roles, relation and identifier
 * types, countries).
 */

import { ListVocabularySchema, VocabularyOutputSchema } from '../types/mcp-tools.types.js';
import { ostiAwardClient } from '../client/osti-award-client.js';
import type { ToolDefinition } from './shared.js';

export const listOstiVocabulariesTool: ToolDefinition<
  typeof ListVocabularySchema,
  typeof VocabularyOutputSchema
> = {
  name: 'list_osti_vocabularies',
  title: 'List OSTI Vocabularies',
  description:
    'List one controlled vocabulary of the OSTI Award DOI Service: sites (the lead site codes search_osti_awards accepts as leadSite, ' +
    'with names and ROR IDs), funding-types, roles, relation-types, identifier-types or countries.',
  inputSchema: ListVocabularySchema,
  outputSchema: VocabularyOutputSchema,
  handler: async (input, ctx) => {
    const entries = await ostiAwardClient.getVocabulary(input.vocabulary, { signal: ctx?.signal });
    return { vocabulary: input.vocabulary, count: entries.length, entries };
  }
};
