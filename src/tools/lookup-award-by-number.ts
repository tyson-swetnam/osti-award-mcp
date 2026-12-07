/**
 * MCP tool: lookup_award_by_number (needs OSTI_API_KEY). Finds an award by
 * its site award number through the keyed GET /?site_award_id= endpoint.
 */

import { AwardDetailsOutputSchema, LookupAwardByNumberSchema } from '../types/mcp-tools.types.js';
import { ostiAwardClient } from '../client/osti-award-client.js';
import { NotFoundError, type ToolDefinition } from './shared.js';

export const lookupAwardByNumberTool: ToolDefinition<
  typeof LookupAwardByNumberSchema,
  typeof AwardDetailsOutputSchema
> = {
  name: 'lookup_award_by_number',
  title: 'Look Up OSTI Award by Number',
  description:
    'Full record of the award with this site award number at this lead site, through the keyed Award DOI Service lookup. ' +
    'search_osti_awards with awardNumber usually finds the same award without a key.',
  requiresApiKey: true,
  inputSchema: LookupAwardByNumberSchema,
  outputSchema: AwardDetailsOutputSchema,
  handler: async (input, ctx) => {
    const award = await ostiAwardClient.lookupByAwardNumber(input.awardNumber, input.leadSite, {
      signal: ctx?.signal
    });
    if (!award) {
      throw new NotFoundError(`No award ${input.awardNumber} at lead site ${input.leadSite}`);
    }
    return { award: { ...award } };
  }
};
