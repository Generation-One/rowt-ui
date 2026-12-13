import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getRowtSDK, RowtSDKError } from './rowt-sdk-service.js';
import { AuthService } from './auth-service.js';
import { ConfigLoader } from '../config/app-config.js';

function makeAxiosError(config: any, status: number, data: any) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    isAxiosError: true,
    config,
    response: {
      status,
      statusText: status === 401 ? 'Unauthorized' : 'Error',
      headers: {},
      config,
      data,
    },
  });
}

describe('RowtSDKService token refresh interceptor', () => {
  beforeEach(() => {
    vi.stubEnv('ROWT_API_ENDPOINT', 'http://rowt.test');
    localStorage.clear();
  });

  afterEach(() => {
    getRowtSDK().reset();
    ConfigLoader.getInstance().reset();
    vi.unstubAllEnvs();
    localStorage.clear();
  });

  it('settles immediately and clears tokens when /auth/refresh returns 401 (no hang)', async () => {
    localStorage.setItem('access_token', 'expired-access-sample');
    localStorage.setItem('refresh_token', 'revoked-refresh-sample');

    const sdkService = getRowtSDK();
    await sdkService.initialize();

    const calls: string[] = [];
    (sdkService as any).sdk.client.defaults.adapter = (config: any) => {
      calls.push(`${config.method?.toUpperCase()} ${config.url}`);
      return Promise.reject(
        makeAxiosError(config, 401, { statusCode: 401, message: 'Invalid refresh token' }),
      );
    };

    const start = Date.now();
    await expect(sdkService.getCurrentUser()).rejects.toBeInstanceOf(RowtSDKError);
    const elapsedMs = Date.now() - start;

    expect(elapsedMs).toBeLessThan(500);
    expect(calls).toEqual(['GET /users/currentUser', 'POST /auth/refresh']);
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('refresh_token')).toBeNull();
  });

  it('coalesces 3 simultaneous 401 responses into one refresh attempt and rejects all 3 cleanly when refresh returns 401', async () => {
    localStorage.setItem('access_token', 'expired-access-sample');
    localStorage.setItem('refresh_token', 'revoked-refresh-sample');

    const sdkService = getRowtSDK();
    await sdkService.initialize();

    let refreshCount = 0;
    (sdkService as any).sdk.client.defaults.adapter = async (config: any) => {
      if (config.url === '/auth/refresh') {
        refreshCount += 1;
        await new Promise((r) => setTimeout(r, 15));
        throw makeAxiosError(config, 401, { statusCode: 401, message: 'Refresh refused' });
      }
      throw makeAxiosError(config, 401, { statusCode: 401, message: 'Token expired' });
    };

    const settled = await Promise.allSettled([
      sdkService.getCurrentUser(),
      sdkService.getUserProjects(),
      sdkService.getWellKnownFiles(),
    ]);

    expect(refreshCount).toBe(1);
    expect(settled.every((r) => r.status === 'rejected')).toBe(true);
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('refresh_token')).toBeNull();
  });

  it('coalesces 3 simultaneous 401 responses into one refresh and retries all 3 with the new token on success', async () => {
    localStorage.setItem('access_token', 'stale-access-sample');
    localStorage.setItem('refresh_token', 'valid-refresh-sample');

    const sdkService = getRowtSDK();
    await sdkService.initialize();

    let refreshCount = 0;
    (sdkService as any).sdk.client.defaults.adapter = async (config: any) => {
      if (config.url === '/auth/refresh') {
        refreshCount += 1;
        await new Promise((r) => setTimeout(r, 15));
        return {
          status: 201,
          statusText: 'Created',
          headers: {},
          config,
          data: {
            access_token: 'fresh-access-sample',
            refresh_token: 'fresh-refresh-sample',
          },
        };
      }

      if (config.headers?.Authorization === 'Bearer fresh-access-sample') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: config.url === '/users/currentUser' ? { id: 1, email: 'a@b.test' } : [],
        };
      }

      throw makeAxiosError(config, 401, { statusCode: 401, message: 'Expired' });
    };

    const [user, projects, wellKnown] = await Promise.all([
      sdkService.getCurrentUser(),
      sdkService.getUserProjects(),
      sdkService.getWellKnownFiles(),
    ]);

    expect(refreshCount).toBe(1);
    expect(user).toEqual({ id: 1, email: 'a@b.test' });
    expect(projects).toEqual([]);
    expect(wellKnown).toEqual([]);
    expect(localStorage.getItem('access_token')).toBe('fresh-access-sample');
    expect(localStorage.getItem('refresh_token')).toBe('fresh-refresh-sample');
  });

  it('AuthService.checkAuthStatus returns false fast on refused refresh without calling /auth/logout with null tokens', async () => {
    localStorage.setItem('access_token', 'expired-access-sample');
    localStorage.setItem('refresh_token', 'revoked-refresh-sample');

    const sdkService = getRowtSDK();
    await sdkService.initialize();

    const urls: string[] = [];
    (sdkService as any).sdk.client.defaults.adapter = (config: any) => {
      urls.push(config.url);
      return Promise.reject(makeAxiosError(config, 401, { message: 'Unauthorized' }));
    };

    const authService = new AuthService();
    const start = Date.now();
    const isAuth = await authService.checkAuthStatus();
    const elapsedMs = Date.now() - start;

    expect(isAuth).toBe(false);
    expect(elapsedMs).toBeLessThan(500);
    expect(urls).toEqual(['/users/currentUser', '/auth/refresh']);
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('refresh_token')).toBeNull();
  });
});
