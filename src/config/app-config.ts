/**
 * Application Configuration System
 *
 * Simple .env based configuration for the Rowt UI application.
 * Just create a .env file with ROWT_API_ENDPOINT=your-server-url
 */

export interface AppConfig {
  apiEndpoint: string;
  environment: 'development' | 'production' | 'test';
}

export class ConfigurationError extends Error {
  constructor(message: string, public readonly missingKeys: string[] = []) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

/**
 * Simple configuration loader that reads from .env file or environment
 */
export class ConfigLoader {
  private static instance: ConfigLoader | null = null;
  private config: AppConfig | null = null;

  private constructor() {}

  static getInstance(): ConfigLoader {
    if (!ConfigLoader.instance) {
      ConfigLoader.instance = new ConfigLoader();
    }
    return ConfigLoader.instance;
  }

  /**
   * Load configuration from build-time or runtime injection
   */
  async loadConfig(): Promise<AppConfig> {
    if (this.config) {
      return this.config;
    }

    const apiEndpoint = this.getApiEndpoint();
    if (!apiEndpoint) {
      throw new ConfigurationError(
        'Missing ROWT_API_ENDPOINT. Please set it as an environment variable during build or inject it at runtime.',
        ['ROWT_API_ENDPOINT']
      );
    }

    this.config = {
      apiEndpoint,
      environment: this.getEnvironment()
    };

    return this.config;
  }

  /**
   * Read build-time ROWT_API_ENDPOINT safely (esbuild replaces `process.env.ROWT_API_ENDPOINT`;
   * try/catch avoids ReferenceError in browsers when not replaced at build time).
   */
  private readBuildTimeEndpoint(): string | undefined {
    try {
      return process.env.ROWT_API_ENDPOINT;
    } catch {
      return undefined;
    }
  }

  /**
   * Read build-time NODE_ENV safely without throwing when `process` is undefined.
   */
  private readBuildTimeNodeEnv(): string | undefined {
    try {
      return process.env.NODE_ENV;
    } catch {
      return undefined;
    }
  }

  /**
   * Get API endpoint from build-time environment or runtime injection
   */
  private getApiEndpoint(): string | null {
    // 1. Check build-time environment variables (injected by esbuild)
    const buildTimeEndpoint = this.readBuildTimeEndpoint();
    if (typeof buildTimeEndpoint === 'string' && buildTimeEndpoint.trim()) {
      return buildTimeEndpoint.trim();
    }

    // 2. Check window global (for runtime injection by server / index.html)
    if (typeof window !== 'undefined') {
      const windowGlobal = window as any;
      if (
        typeof windowGlobal.ROWT_API_ENDPOINT === 'string' &&
        windowGlobal.ROWT_API_ENDPOINT.trim()
      ) {
        return windowGlobal.ROWT_API_ENDPOINT.trim();
      }
    }

    // 3. Check <meta name="rowt-api-endpoint"> tag directly
    if (typeof document !== 'undefined') {
      const meta = document.querySelector('meta[name="rowt-api-endpoint"]');
      const metaContent = meta?.getAttribute('content')?.trim();
      if (metaContent) {
        return metaContent;
      }
    }

    // 4. Check localStorage override (written by ConfigurationErrorComponent)
    if (typeof localStorage !== 'undefined') {
      try {
        const storedEndpoint = localStorage.getItem('rowt_api_endpoint')?.trim();
        if (storedEndpoint) {
          return storedEndpoint;
        }
      } catch {
        // Ignore storage errors in restricted browsing contexts
      }
    }

    return null;
  }

  /**
   * Determine the current environment
   */
  private getEnvironment(): 'development' | 'production' | 'test' {
    // Check build-time environment variables first
    const nodeEnv = this.readBuildTimeNodeEnv();
    if (nodeEnv === 'development' || nodeEnv === 'production' || nodeEnv === 'test') {
      return nodeEnv;
    }

    // Check window global (for runtime injection)
    if (typeof window !== 'undefined') {
      const windowGlobal = window as any;
      if (
        windowGlobal.NODE_ENV === 'development' ||
        windowGlobal.NODE_ENV === 'production' ||
        windowGlobal.NODE_ENV === 'test'
      ) {
        return windowGlobal.NODE_ENV;
      }
    }

    // Default to production
    return 'production';
  }

  /**
   * Reset configuration (useful for testing)
   */
  reset(): void {
    this.config = null;
  }

  /**
   * Get current configuration without loading (returns null if not loaded)
   */
  getCurrentConfig(): AppConfig | null {
    return this.config;
  }
}

/**
 * Convenience function to get the current configuration
 */
export async function getAppConfig(): Promise<AppConfig> {
  return await ConfigLoader.getInstance().loadConfig();
}

/**
 * Convenience function to check if configuration is valid
 */
export async function isConfigurationValid(): Promise<boolean> {
  try {
    await getAppConfig();
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Get configuration errors without throwing
 */
export async function getConfigurationErrors(): Promise<ConfigurationError | null> {
  try {
    await getAppConfig();
    return null;
  } catch (error) {
    if (error instanceof ConfigurationError) {
      return error;
    }
    return new ConfigurationError('Unknown configuration error');
  }
}


