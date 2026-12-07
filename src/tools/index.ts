/**
 * Every MCP tool of the server. Tools with requiresApiKey are registered only
 * when OSTI_API_KEY is set.
 */

export { getOstiAwardTool } from './get-award.js';
export { getOstiRecordTool } from './get-record.js';
export { listOstiVocabulariesTool } from './list-vocabularies.js';
export { lookupAwardByNumberTool } from './lookup-award-by-number.js';
export { lookupOrganizationTool } from './lookup-organization.js';
export { searchOstiAwardsTool } from './search-awards.js';
export { searchOstiRecordsTool } from './search-records.js';

import { getOstiAwardTool } from './get-award.js';
import { getOstiRecordTool } from './get-record.js';
import { listOstiVocabulariesTool } from './list-vocabularies.js';
import { lookupAwardByNumberTool } from './lookup-award-by-number.js';
import { lookupOrganizationTool } from './lookup-organization.js';
import { searchOstiAwardsTool } from './search-awards.js';
import { searchOstiRecordsTool } from './search-records.js';

export const allTools = [
  searchOstiAwardsTool,
  getOstiAwardTool,
  listOstiVocabulariesTool,
  searchOstiRecordsTool,
  getOstiRecordTool,
  lookupAwardByNumberTool,
  lookupOrganizationTool
] as const;
