import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfigLoader, ConfigurationError, getAppConfig, getConfigurationErrors } from './app-config.js';

afterEach(() => {
  ConfigLoader.getInstance().reset();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  delete (window as any).ROWT_API_ENDPOINT;
  delete (window as any).NODE_ENV;
  localStorage.clear();
  document.head.innerHTML = '';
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

  it('falls back to window.ROWT_API_ENDPOINT, meta tag, and localStorage when process is undefined', async () => {
    // Simulate browser environment with no `process` global at all.
    vi.stubGlobal('process', undefined);

    // 1. window.ROWT_API_ENDPOINT
    (window as any).ROWT_API_ENDPOINT = 'https://window-fallback.example';
    expect((await getAppConfig()).apiEndpoint).toBe('https://window-fallback.example');

    // 2. <meta name="rowt-api-endpoint">
    ConfigLoader.getInstance().reset();
    delete (window as any).ROWT_API_ENDPOINT;
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'rowt-api-endpoint');
    meta.setAttribute('content', 'https://meta-fallback.example');
    document.head.appendChild(meta);
    expect((await getAppConfig()).apiEndpoint).toBe('https://meta-fallback.example');

    // 3. localStorage override written by ConfigurationErrorComponent
    ConfigLoader.getInstance().reset();
    document.head.innerHTML = '';
    localStorage.setItem('rowt_api_endpoint', 'https://storage-fallback.example');
    expect((await getAppConfig()).apiEndpoint).toBe('https://storage-fallback.example');
  });
});
