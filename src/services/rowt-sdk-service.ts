/**
 * Rowt SDK Service Wrapper
 * 
 * This service provides a wrapper around the rowt-console-sdk with proper
 * configuration validation, error handling, and a consistent interface.
 */

import RowtConsole from 'rowt-console-sdk';
import type { 
  RowtUser, 
  RowtProject, 
  RowtLink, 
  RowtLoginDTO, 
  CreateProjectDTO, 
  UpdateProjectDTO,
  RowtGetProjectOptions,
  UsageStats,
  TierStats
} from 'rowt-console-sdk';
import { getAppConfig, ConfigurationError } from '../config/app-config.js';

export class RowtSDKError extends Error {
  public readonly status?: number;
  public readonly serverMessage?: string;

  constructor(message: string, public readonly originalError?: any) {
    const status: number | undefined =
      typeof originalError?.response?.status === 'number'
        ? originalError.response.status
        : typeof originalError?.status === 'number'
          ? originalError.status
          : undefined;

    const data = originalError?.response?.data;
    const rawServerMsg =
      typeof data === 'string'
        ? data
        : Array.isArray(data?.message)
          ? data.message.join(', ')
          : data?.message || data?.error;
    const serverMessage =
      typeof rawServerMsg === 'string' && rawServerMsg.trim()
        ? rawServerMsg.trim()
        : undefined;

    const origMessage =
      typeof originalError?.message === 'string' && originalError.message.trim()
        ? originalError.message.trim()
        : undefined;

    const resolvedMessage =
      serverMessage ||
      (origMessage && /network/i.test(origMessage) ? origMessage : undefined) ||
      message;

    super(resolvedMessage);
    this.name = 'RowtSDKError';
    if (status !== undefined) {
      this.status = status;
    }
    if (serverMessage !== undefined) {
      this.serverMessage = serverMessage;
    }
  }
}

/**
 * Service wrapper for the Rowt Console SDK
 */
export class RowtSDKService {
  private static instance: RowtSDKService | null = null;
  private sdk: RowtConsole | null = null;
  private isInitialized = false;

  private constructor() {}

  static getInstance(): RowtSDKService {
    if (!RowtSDKService.instance) {
      RowtSDKService.instance = new RowtSDKService();
    }
    return RowtSDKService.instance;
  }

  /**
   * Initialize the SDK with configuration
   */
  async initialize(): Promise<void> {
    if (this.isInitialized && this.sdk) {
      return;
    }

    try {
      const config = await getAppConfig();
      this.sdk = new RowtConsole(config.apiEndpoint);
      this.installSafeRefreshInterceptor(this.sdk);
      this.isInitialized = true;

      if (config.environment === 'development') {
        console.log('Rowt SDK initialized with endpoint:', config.apiEndpoint);
      }
    } catch (error) {
      if (error instanceof ConfigurationError) {
        throw new RowtSDKError(
          'Cannot initialize Rowt SDK: Missing required configuration. ' +
          'Please create a .env file with ROWT_API_ENDPOINT=your-server-url',
          error
        );
      }
      throw new RowtSDKError('Failed to initialize Rowt SDK', error);
    }
  }

  /**
   * Get the SDK instance (throws if not initialized)
   */
  private getSDK(): RowtConsole {
    if (!this.sdk || !this.isInitialized) {
      throw new RowtSDKError('Rowt SDK not initialized. Call initialize() first.');
    }
    return this.sdk;
  }

  private clearStoredTokens(sdk: RowtConsole): void {
    if (typeof (sdk as any)?.clearTokens === 'function') {
      (sdk as any).clearTokens();
      return;
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
    }
  }

  /**
   * Replace the upstream SDK's 401 response interceptor with a single-flight,
   * deadlock-free refresh handler.
   *
   * Upstream rowt-console-sdk queues /auth/refresh's own 401 behind itself and
   * never rejects queued subscribers on refresh failure, causing callers to hang.
   */
  private installSafeRefreshInterceptor(sdk: RowtConsole): void {
    const client = (sdk as any)?.client;
    if (!client?.interceptors?.response) {
      return;
    }

    if (typeof client.interceptors.response.clear === 'function') {
      client.interceptors.response.clear();
    }

    let refreshPromise: Promise<string> | null = null;

    const isRefreshUrl = (url?: string): boolean =>
      typeof url === 'string' && url.includes('/auth/refresh');

    const isAuthBypassUrl = (url?: string): boolean =>
      typeof url === 'string' &&
      (url.includes('/auth/refresh') ||
        url.includes('/auth/login') ||
        url.includes('/auth/logout'));

    client.interceptors.response.use(
      (response: any) => response,
      async (error: any) => {
        const config = error?.config;
        const status = error?.response?.status;

        if (status !== 401 || !config || config._retry || isAuthBypassUrl(config.url)) {
          if (status === 401 && config && isRefreshUrl(config.url)) {
            this.clearStoredTokens(sdk);
          }
          return Promise.reject(error);
        }

        config._retry = true;

        if (!refreshPromise) {
          refreshPromise = (async () => {
            const refreshToken =
              typeof localStorage !== 'undefined'
                ? localStorage.getItem('refresh_token')
                : null;
            if (!refreshToken) {
              this.clearStoredTokens(sdk);
              throw error;
            }

            try {
              const refreshResponse = await client.post(
                '/auth/refresh',
                { refresh_token: refreshToken },
                {
                  _retry: true,
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: undefined,
                  },
                },
              );
              const accessToken = refreshResponse?.data?.access_token;
              const nextRefreshToken = refreshResponse?.data?.refresh_token;
              if (!accessToken || !nextRefreshToken) {
                throw new Error('Invalid token response');
              }
              localStorage.setItem('access_token', accessToken);
              localStorage.setItem('refresh_token', nextRefreshToken);
              return accessToken;
            } catch (refreshError) {
              this.clearStoredTokens(sdk);
              throw refreshError;
            } finally {
              refreshPromise = null;
            }
          })();
        }

        const newToken = await refreshPromise;
        config.headers = config.headers ?? {};
        config.headers.Authorization = `Bearer ${newToken}`;
        return client(config);
      },
    );
  }

  /**
   * Check if the SDK is properly initialized
   */
  isReady(): boolean {
    return this.isInitialized && this.sdk !== null;
  }

  // Authentication Methods
  async login(credentials: RowtLoginDTO): Promise<RowtUser> {
    try {
      return await this.getSDK().login(credentials);
    } catch (error) {
      throw new RowtSDKError('Login failed', error);
    }
  }

  async logout(): Promise<string> {
    const sdk = this.getSDK();
    const hasRefreshToken =
      typeof localStorage !== 'undefined' &&
      Boolean(localStorage.getItem('refresh_token'));
    if (!hasRefreshToken) {
      this.clearStoredTokens(sdk);
      return 'Logout successful';
    }
    try {
      return await sdk.logout();
    } catch (error) {
      this.clearStoredTokens(sdk);
      throw new RowtSDKError('Logout failed', error);
    }
  }

  async validateUser(credentials: RowtLoginDTO): Promise<boolean> {
    try {
      return await this.getSDK().validateUser(credentials);
    } catch (error) {
      throw new RowtSDKError('User validation failed', error);
    }
  }

  async createUser(email: string, password: string): Promise<RowtUser> {
    try {
      return await this.getSDK().createUser(email, password);
    } catch (error) {
      throw new RowtSDKError('User creation failed', error);
    }
  }

  async getCurrentUser(): Promise<RowtUser> {
    try {
      return await this.getSDK().getCurrentUser();
    } catch (error) {
      throw new RowtSDKError('Failed to get current user', error);
    }
  }

  async getProfile(): Promise<RowtUser> {
    try {
      return await this.getSDK().getProfile();
    } catch (error) {
      throw new RowtSDKError('Failed to get user profile', error);
    }
  }

  // Project Methods
  async getUserProjects(): Promise<RowtProject[]> {
    try {
      return await this.getSDK().getUserProjects();
    } catch (error) {
      throw new RowtSDKError('Failed to get user projects', error);
    }
  }

  async getProjectById(projectId: string, options?: RowtGetProjectOptions): Promise<RowtProject> {
    try {
      return await this.getSDK().getProjectById(projectId, options);
    } catch (error) {
      throw new RowtSDKError(`Failed to get project ${projectId}`, error);
    }
  }

  async createProject(project: CreateProjectDTO): Promise<RowtProject> {
    try {
      return await this.getSDK().createProject(project);
    } catch (error) {
      throw new RowtSDKError('Failed to create project', error);
    }
  }

  async updateProject(project: UpdateProjectDTO): Promise<RowtProject> {
    try {
      return await this.getSDK().updateProject(project);
    } catch (error) {
      throw new RowtSDKError('Failed to update project', error);
    }
  }

  async regenerateApiKey(projectId: string): Promise<string> {
    try {
      return await this.getSDK().regenerateApiKey(projectId);
    } catch (error) {
      throw new RowtSDKError('Failed to regenerate API key', error);
    }
  }

  // Link Methods
  async getLinksByProjectId(projectId: string, includeInteractions?: boolean): Promise<any> {
    try {
      return await this.getSDK().getLinksByProjectId(projectId, includeInteractions);
    } catch (error) {
      throw new RowtSDKError(`Failed to get links for project ${projectId}`, error);
    }
  }

  // Usage and Analytics Methods
  async getUserUsage(userId: string): Promise<UsageStats> {
    try {
      return await this.getSDK().getUserUsage(userId);
    } catch (error) {
      throw new RowtSDKError('Failed to get user usage statistics', error);
    }
  }

  async getUserTier(userId: string): Promise<TierStats> {
    try {
      return await this.getSDK().getUserTier(userId);
    } catch (error) {
      throw new RowtSDKError('Failed to get user tier information', error);
    }
  }

  // Well-Known Files Management Methods
  async getWellKnownFiles(): Promise<any[]> {
    try {
      const sdk = this.getSDK();
      const response = await (sdk as any).client.post('/well-known/getAll');
      return response.data || [];
    } catch (error: any) {
      throw new RowtSDKError('Failed to get well-known files', error);
    }
  }

  async createWellKnownFile(data: any): Promise<any> {
    try {
      const sdk = this.getSDK();
      const response = await (sdk as any).client.post('/well-known/create', data);
      return response.data;
    } catch (error) {
      throw new RowtSDKError('Failed to create well-known file', error);
    }
  }

  async updateWellKnownFile(id: string, data: any): Promise<any> {
    try {
      const sdk = this.getSDK();
      const response = await (sdk as any).client.post('/well-known/update', { id, data });
      return response.data;
    } catch (error) {
      throw new RowtSDKError('Failed to update well-known file', error);
    }
  }

  async deleteWellKnownFile(id: string): Promise<void> {
    try {
      const sdk = this.getSDK();
      await (sdk as any).client.post('/well-known/delete', { id });
    } catch (error) {
      throw new RowtSDKError('Failed to delete well-known file', error);
    }
  }

  /**
   * Reset the service (useful for testing or re-initialization)
   */
  reset(): void {
    this.sdk = null;
    this.isInitialized = false;
  }
}

/**
 * Convenience function to get the SDK service instance
 */
export function getRowtSDK(): RowtSDKService {
  return RowtSDKService.getInstance();
}
