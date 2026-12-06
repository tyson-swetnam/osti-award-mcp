/**
 * MCP tool: lookup_organization (needs OSTI_API_KEY). ROR-backed organization
 * lookup by name fragment or ROR ID fragment.
 */

import { LookupOrganizationSchema, OrganizationOutputSchema } from '../types/mcp-tools.types.js';
import { ostiAwardClient } from '../client/osti-award-client.js';
import type { ToolDefinition } from './shared.js';

export const lookupOrganizationTool: ToolDefinition<
  typeof LookupOrganizationSchema,
  typeof OrganizationOutputSchema
> = {
  name: 'lookup_organization',
  title: 'Look Up Organization (ROR)',
  description:
    'Find organizations (ROR ID, name, country) by name fragment or ROR ID fragment, through the keyed Award DOI Service lookup.',
  requiresApiKey: true,
  inputSchema: LookupOrganizationSchema,
  outputSchema: OrganizationOutputSchema,
  handler: async (input, ctx) => {
    const organizations = await ostiAwardClient.lookupOrganization(input.query, input.by, {
      signal: ctx?.signal
    });
    return {
      query: input.query,
      by: input.by,
      count: organizations.length,
      organizations: organizations.map((o) => ({ ...o }))
    };
  }
};
