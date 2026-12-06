/**
 * MCP tool: get_osti_record. One OSTI.GOV record by OSTI ID.
 */

import { GetOstiRecordSchema, RecordDetailsOutputSchema } from '../types/mcp-tools.types.js';
import { ostiRecordsClient } from '../client/osti-records-client.js';
import { NotFoundError, type ToolDefinition } from './shared.js';

export const getOstiRecordTool: ToolDefinition<
  typeof GetOstiRecordSchema,
  typeof RecordDetailsOutputSchema
> = {
  name: 'get_osti_record',
  title: 'Get OSTI.GOV Record',
  description:
    'Full OSTI.GOV record of one publication, report, dataset or software by OSTI ID: authors with affiliations and ORCID iDs, ' +
    'abstract, DOI, journal, sponsoring and research organizations, DOE contract numbers, subjects and links.',
  inputSchema: GetOstiRecordSchema,
  outputSchema: RecordDetailsOutputSchema,
  handler: async (input, ctx) => {
    const record = await ostiRecordsClient.getRecord(input.ostiId, { signal: ctx?.signal });
    if (!record) {
      throw new NotFoundError(`No OSTI.GOV record with OSTI ID ${input.ostiId}`);
    }
    const result: Record<string, unknown> = { ...record };
    if (!input.includeDescription) {
      delete result.description;
    }
    return { record: result };
  }
};
