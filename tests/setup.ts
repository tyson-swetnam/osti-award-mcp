/**
 * Jest test setup file
 */

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'error'; // Reduce log noise during tests

// The offline suite must never reach the real OSTI APIs: point the shared
// clients at a closed local port so an unmocked request fails fast. Live
// tests (OSTI_LIVE=1) keep the real endpoints. OSTI_API_KEY is cleared so the
// offline tool list never depends on the developer's environment.
if (process.env.OSTI_LIVE !== '1') {
  process.env.OSTI_AWARD_API_BASE_URL = 'http://127.0.0.1:9/award-doi-service/api/v1';
  process.env.OSTI_RECORDS_API_BASE_URL = 'http://127.0.0.1:9/api/v1';
  process.env.OSTI_API_MAX_RETRIES = '0';
  process.env.OSTI_API_TIMEOUT_MS = '2000';
  delete process.env.OSTI_API_KEY;
}

// Mock logger to prevent console output during tests
jest.mock('../src/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
    verbose: jest.fn()
  }
}));
