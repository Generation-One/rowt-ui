import type {
  LoginRequest,
  LoginResponse,
  User,
  Project,
  CreateProjectRequest,
  EditProjectRequest,
  Link,
  UpdateLinkRequest,
  DeleteLinkRequest,
  GetLinksRequest,
  GetLinksResponse,
  DashboardStats,
  WellKnownFile,
  CreateWellKnownRequest,
  UpdateWellKnownRequest,
  WellKnownListResponse
} from '../types/api.js';
import { getRowtSDK, RowtSDKError } from './rowt-sdk-service.js';
import { transformLink, transformLinks, transformProjects } from '../utils/data-transformers.js';

/**
 * ApiClient - Compatibility wrapper around the Rowt SDK
 *
 * This maintains the same interface as the old ApiClient but uses
 * the rowt-console-sdk internally for all API calls.
 */
export class ApiClient {
  private sdkService = getRowtSDK();

  constructor(baseUrl: string = '') {
    // The SDK service handles configuration internally
    // This constructor is kept for backward compatibility
  }

  /**
   * Initialize the SDK - called automatically when needed
   */
  private async ensureInitialized(): Promise<void> {
    if (!this.sdkService.isReady()) {
      await this.sdkService.initialize();
    }
  }

  // Authentication
  async login(credentials: LoginRequest): Promise<LoginResponse> {
    try {
      await this.ensureInitialized();
      const user = await this.sdkService.login(credentials);

      // Return in the expected format
      return {
        tokens: {
          access_token: 'managed-by-sdk',
          refresh_token: 'managed-by-sdk'
        },
        user
      };
    } catch (error) {
      throw error;
    }
  }

  async logout(): Promise<void> {
    try {
      if (this.sdkService.isReady()) {
        await this.sdkService.logout();
      }
    } catch (error) {
      console.warn('Logout request failed:', error);
    }
  }

  async getCurrentUser(): Promise<User> {
    try {
      await this.ensureInitialized();
      return await this.sdkService.getCurrentUser();
    } catch (error) {
      throw error;
    }
  }

  // Health Check
  async getHealth(): Promise<{ status: string; timestamp: string; service: string; version: string }> {
    // Simple health check - if SDK is ready, we're healthy
    try {
      await this.ensureInitialized();
      return {
        status: 'ok',
        timestamp: new Date().toISOString(),
        service: 'rowt-ui',
        version: '1.0.0'
      };
    } catch (error) {
      return {
        status: 'error',
        timestamp: new Date().toISOString(),
        service: 'rowt-ui',
        version: '1.0.0'
      };
    }
  }

  // Projects
  async getUserProjects(): Promise<Project[]> {
    try {
      await this.ensureInitialized();
      const sdkProjects = await this.sdkService.getUserProjects();
      return transformProjects(sdkProjects);
    } catch (error) {
      throw error;
    }
  }

  async createProject(projectData: CreateProjectRequest): Promise<Project> {
    try {
      await this.ensureInitialized();
      return await this.sdkService.createProject(projectData);
    } catch (error) {
      throw error;
    }
  }

  async editProject(projectId: string, projectData: EditProjectRequest): Promise<Project> {
    try {
      await this.ensureInitialized();

      // Use the SDK's updateProject method
      const updateData = {
        id: projectId,
        ...projectData
      };

      // Cast to SDK type to satisfy exactOptionalPropertyTypes; API accepts partial updates
      const updatedProject = await this.sdkService.updateProject(updateData as any);
      return updatedProject;
    } catch (error) {
      console.error('Failed to edit project:', error);
      if (error instanceof RowtSDKError) {
        throw new Error(error.message);
      }
      throw error;
    }
  }

  async getProjectById(id: string): Promise<Project> {
    try {
      await this.ensureInitialized();
      return await this.sdkService.getProjectById(id, { includeLinks: true });
    } catch (error) {
      throw error;
    }
  }

  // Links - These operations use direct API calls with project API keys
  async createLink(linkData: any): Promise<Link> {
    try {
      await this.ensureInitialized();

      // Make direct API call to create link using project API key
      const config = await import('../config/app-config.js').then(m => m.getAppConfig());
      const response = await fetch(`${config.apiEndpoint}/link`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(linkData)
      });

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;

        try {
          const errorText = await response.text();
          if (errorText) {
            // Try to parse as JSON first for structured error responses
            try {
              const errorData = JSON.parse(errorText);
              errorMessage = errorData.message || errorData.error || errorText;
            } catch {
              // If not JSON, use the raw text
              errorMessage = errorText;
            }
          }
        } catch {
          // If we can't read the response body, use the default message
        }

        const err = new Error(errorMessage) as Error & { status?: number };
        err.status = response.status;
        throw err;
      }

      // rowt-server returns the created short URL as plain text (e.g. "https://host/code" or "localhost:3000/code").
      // Guard against non-URL / error payloads returned with a 2xx status.
      const rawBody = (await response.text()).trim();
      const parsedShortLink = this.parseCreatedLinkResponse(rawBody);

      // Return a Link object carrying the actual shortUrl and shortCode
      return {
        id: parsedShortLink.shortCode,
        shortCode: parsedShortLink.shortCode,
        shortUrl: parsedShortLink.shortUrl,
        projectId: linkData.projectId,
        url: linkData.url,
        title: linkData.title,
        description: linkData.description,
        imageUrl: linkData.imageUrl,
        lifetimeClicks: 0,
        createdAt: new Date(),
        properties: linkData.properties || {},
        additionalMetadata: linkData.additionalMetadata || {}
      } as Link;
    } catch (error) {
      console.error('Failed to create link:', error);
      throw error;
    }
  }

  private parseCreatedLinkResponse(rawBody: string): { shortUrl: string; shortCode: string } {
    if (!rawBody) {
      throw new Error('Failed to create link: empty response from server');
    }

    // If the server sent a JSON error payload despite a 2xx status, surface its message.
    if (rawBody.startsWith('{') || rawBody.startsWith('[')) {
      let jsonErrorMessage = 'Failed to create link: unexpected JSON response from server';
      try {
        const parsed = JSON.parse(rawBody);
        if (typeof parsed?.message === 'string' && parsed.message.trim()) {
          jsonErrorMessage = parsed.message.trim();
        } else if (typeof parsed?.error === 'string' && parsed.error.trim()) {
          jsonErrorMessage = parsed.error.trim();
        }
      } catch {
        // Fall through with default error
      }
      throw new Error(jsonErrorMessage);
    }

    // Plain-text error messages (e.g. "Unauthorized", "Custom shortcode already exists...") contain
    // spaces or fail URL parsing without a host + path segment.
    if (/\s/.test(rawBody)) {
      throw new Error(rawBody);
    }

    const candidateUrl = /^https?:\/\//i.test(rawBody)
      ? rawBody
      : rawBody.startsWith('localhost')
        ? `http://${rawBody}`
        : null;

    if (!candidateUrl) {
      throw new Error(rawBody);
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(candidateUrl);
    } catch {
      throw new Error(rawBody);
    }

    const shortCode = parsedUrl.pathname.replace(/^\/+/, '').trim();
    if (!shortCode) {
      throw new Error(`Failed to create link: invalid short URL "${rawBody}"`);
    }

    return {
      shortUrl: candidateUrl,
      shortCode,
    };
  }

  async getLinksByProject(projectId: string): Promise<Link[]> {
    try {
      await this.ensureInitialized();
      const links = await this.sdkService.getLinksByProjectId(projectId, true);
      return transformLinks(Array.isArray(links) ? links : [], projectId);
    } catch (error) {
      throw error;
    }
  }

  async getLinks(params: GetLinksRequest = {}): Promise<GetLinksResponse> {
    try {
      await this.ensureInitialized();

      if (params.projectId) {
        const links = await this.sdkService.getLinksByProjectId(params.projectId, params.includeInteractions);
        const linksArray = transformLinks(Array.isArray(links) ? links : [], params.projectId);

        // Apply client-side filtering and pagination since SDK doesn't support it
        let filteredLinks = linksArray;

        if (params.filter) {
          filteredLinks = linksArray.filter(link => {
            if (params.filter!.search) {
              const search = params.filter!.search.toLowerCase();
              return link.title?.toLowerCase().includes(search) ||
                     link.url.toLowerCase().includes(search) ||
                     link.description?.toLowerCase().includes(search);
            }
            return true;
          });
        }

        // Apply sorting
        if (params.sort) {
          filteredLinks.sort((a, b) => {
            const field = params.sort!.field;
            const direction = params.sort!.direction === 'desc' ? -1 : 1;

            let aVal: any, bVal: any;
            if (field === 'lifetimeClicks') {
              aVal = a.lifetimeClicks || 0;
              bVal = b.lifetimeClicks || 0;
            } else if (field === 'createdAt') {
              aVal = new Date(a.createdAt).getTime();
              bVal = new Date(b.createdAt).getTime();
            } else {
              aVal = (a as any)[field] || '';
              bVal = (b as any)[field] || '';
            }

            if (aVal < bVal) return -1 * direction;
            if (aVal > bVal) return 1 * direction;
            return 0;
          });
        }

        // Apply pagination
        const page = params.page || 1;
        const limit = params.limit || 30;
        const startIndex = (page - 1) * limit;
        const endIndex = startIndex + limit;
        const paginatedLinks = filteredLinks.slice(startIndex, endIndex);

        return {
          links: paginatedLinks,
          total: filteredLinks.length,
          page,
          limit,
          totalPages: Math.ceil(filteredLinks.length / limit)
        };
      }

      // No specific project ID provided, fetch links from all projects
      const projects = await this.sdkService.getUserProjects();
      let allLinks: any[] = [];

      // Fetch links from all projects
      for (const project of projects) {
        try {
          const projectLinks = await this.sdkService.getLinksByProjectId(project.id, params.includeInteractions);
          const transformedLinks = transformLinks(Array.isArray(projectLinks) ? projectLinks : [], project.id);
          allLinks = allLinks.concat(transformedLinks);
        } catch (error) {
          console.warn(`Failed to load links for project ${project.id}:`, error);
          // Continue with other projects
        }
      }

      // Apply client-side filtering and pagination
      let filteredLinks = allLinks;

      if (params.filter) {
        filteredLinks = allLinks.filter(link => {
          if (params.filter!.search) {
            const search = params.filter!.search.toLowerCase();
            return link.title?.toLowerCase().includes(search) ||
                   link.url.toLowerCase().includes(search) ||
                   link.description?.toLowerCase().includes(search);
          }
          return true;
        });
      }

      // Apply sorting
      if (params.sort) {
        filteredLinks.sort((a, b) => {
          const field = params.sort!.field;
          const direction = params.sort!.direction === 'desc' ? -1 : 1;

          let aVal: any, bVal: any;
          if (field === 'lifetimeClicks') {
            aVal = a.lifetimeClicks || 0;
            bVal = b.lifetimeClicks || 0;
          } else if (field === 'createdAt') {
            aVal = new Date(a.createdAt).getTime();
            bVal = new Date(b.createdAt).getTime();
          } else {
            aVal = (a as any)[field] || '';
            bVal = (b as any)[field] || '';
          }

          if (aVal < bVal) return -1 * direction;
          if (aVal > bVal) return 1 * direction;
          return 0;
        });
      }

      // Apply pagination
      const page = params.page || 1;
      const limit = params.limit || 10;
      const startIndex = (page - 1) * limit;
      const endIndex = startIndex + limit;
      const paginatedLinks = filteredLinks.slice(startIndex, endIndex);

      return {
        links: paginatedLinks,
        total: filteredLinks.length,
        page,
        limit,
        totalPages: Math.ceil(filteredLinks.length / limit)
      };
    } catch (error) {
      throw error;
    }
  }

  // Link management operations via direct API calls
  async updateLink(linkData: UpdateLinkRequest): Promise<Link> {
    try {
      await this.ensureInitialized();

      // Make direct API call to update link using project API key
      const config = await import('../config/app-config.js').then(m => m.getAppConfig());
      const { id, ...updateData } = linkData;

      const response = await fetch(`${config.apiEndpoint}/link/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updateData)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();
      return transformLink(result.link, linkData.projectId);
    } catch (error) {
      console.error('Failed to update link:', error);
      throw error;
    }
  }

  async deleteLink(linkId: string, deleteData: DeleteLinkRequest): Promise<void> {
    try {
      await this.ensureInitialized();

      // Make direct API call to delete link using project API key
      const config = await import('../config/app-config.js').then(m => m.getAppConfig());

      const response = await fetch(`${config.apiEndpoint}/link/${linkId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(deleteData)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `HTTP ${response.status}: ${response.statusText}`);
      }

      // Delete operation successful - no return value needed
    } catch (error) {
      console.error('Failed to delete link:', error);
      throw error;
    }
  }

  async bulkLinkOperation(operation: any): Promise<{ success: number; failed: number; errors?: string[] }> {
    // Bulk operations are not supported
    throw new Error('Bulk operations are not currently supported.');
  }

  async getLinkById(id: string, projectId: string): Promise<Link> {
    // Get all links for the project and find the specific one
    try {
      const links = await this.getLinksByProject(projectId);
      const link = links.find(l => l.id === id);
      if (!link) {
        throw new Error('Link not found');
      }
      return link;
    } catch (error) {
      throw error;
    }
  }

  async validateUrl(url: string): Promise<{ valid: boolean; title?: string; description?: string; imageUrl?: string }> {
    // Accept any non-empty string as valid
    // Only attempt to fetch metadata for standard HTTP/HTTPS URLs
    if (!url || url.trim().length === 0) {
      return { valid: false };
    }

    try {
      const urlObj = new URL(url);
      // For HTTP/HTTPS URLs, we could potentially fetch metadata
      // For now, just return valid: true for all URLs that can be parsed
      if (urlObj.protocol === 'http:' || urlObj.protocol === 'https:') {
        // TODO: Could implement actual metadata fetching here
        return { valid: true };
      }
      return { valid: true };
    } catch {
      // If URL parsing fails, still consider it valid for custom schemes
      // This supports templates like merchant/{{publickey}}@{{domain}}
      return { valid: true };
    }
  }

  // Utility methods
  isAuthenticated(): boolean {
    return this.sdkService.isReady();
  }

  getAccessToken(): string | null {
    // Token is managed internally by the SDK
    return this.sdkService.isReady() ? 'managed-by-sdk' : null;
  }

  // Dashboard stats - computed from available data
  async getDashboardStats(): Promise<DashboardStats> {
    try {
      await this.ensureInitialized();
      const projects = await this.sdkService.getUserProjects();

      let totalLinks = 0;
      let totalClicks = 0;

      // Get links for each project to calculate totals
      for (const project of projects) {
        try {
          const links = await this.sdkService.getLinksByProjectId(project.id, false);
          const linksArray = Array.isArray(links) ? links : [];
          totalLinks += linksArray.length;
          totalClicks += linksArray.reduce((sum, link) => sum + (link.lifetimeClicks || 0), 0);
        } catch (error) {
          console.warn(`Failed to get links for project ${project.id}:`, error);
        }
      }

      return {
        totalProjects: projects.length,
        totalLinks,
        totalClicks,
        serverStatus: 'ok' as const
      };
    } catch (error) {
      return {
        totalProjects: 0,
        totalLinks: 0,
        totalClicks: 0,
        serverStatus: 'error' as const
      };
    }
  }

  // Well-Known Files Management
  async getWellKnownFiles(): Promise<WellKnownFile[]> {
    try {
      await this.ensureInitialized();
      return await this.sdkService.getWellKnownFiles();
    } catch (error) {
      console.error('Failed to get well-known files:', error);
      if (error instanceof RowtSDKError) {
        throw new Error(error.message);
      }
      throw new Error('Failed to load well-known files');
    }
  }

  async createWellKnownFile(data: CreateWellKnownRequest): Promise<WellKnownFile> {
    try {
      await this.ensureInitialized();
      return await this.sdkService.createWellKnownFile(data);
    } catch (error) {
      console.error('Failed to create well-known file:', error);
      if (error instanceof RowtSDKError) {
        throw new Error(error.message);
      }
      throw new Error('Failed to create well-known file');
    }
  }

  async updateWellKnownFile(id: string, data: UpdateWellKnownRequest): Promise<WellKnownFile> {
    try {
      await this.ensureInitialized();
      return await this.sdkService.updateWellKnownFile(id, data);
    } catch (error) {
      console.error('Failed to update well-known file:', error);
      if (error instanceof RowtSDKError) {
        throw new Error(error.message);
      }
      throw new Error('Failed to update well-known file');
    }
  }

  async deleteWellKnownFile(id: string): Promise<void> {
    try {
      await this.ensureInitialized();
      await this.sdkService.deleteWellKnownFile(id);
    } catch (error) {
      console.error('Failed to delete well-known file:', error);
      if (error instanceof RowtSDKError) {
        throw new Error(error.message);
      }
      throw new Error('Failed to delete well-known file');
    }
  }
}
