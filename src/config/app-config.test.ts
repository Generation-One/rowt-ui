import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigLoader, ConfigurationError, getAppConfig, getConfigurationErrors } from './app-config.js';

afterEach(() => {
  ConfigLoader.getInstance().reset();
});

describe('app config', () => {
  it('reads the server address that the build bakes in', async () => {
    vi.stubEnv('ROWT_API_ENDPOINT', 'http://localhost:3000');
    vi.stubEnv('NODE_ENV', 'development');
    const config = await getAppConfig();
    expect(config.apiEndpoint).toBe('http://localhost:3000');
    expect(config.environment).toBe('development');
  });

  it('defaults to production when no environment is baked in', async () => {
    vi.stubEnv('ROWT_API_ENDPOINT', 'https://rowt.example');
    vi.stubEnv('NODE_ENV', '');
    expect((await getAppConfig()).environment).toBe('production');
  });

  it('reports a missing address as a configuration error', async () => {
    vi.stubEnv('ROWT_API_ENDPOINT', '');
    await expect(getAppConfig()).rejects.toBeInstanceOf(ConfigurationError);
    const error = await getConfigurationErrors();
    expect(error?.missingKeys).toEqual(['ROWT_API_ENDPOINT']);
  });
});
