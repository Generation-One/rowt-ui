import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClient } from './api-client.js';
import { LinkManagerComponent } from '../components/link-manager-component.js';
import { LinkFormComponent } from '../components/link-form-component.js';
import { ConfigLoader } from '../config/app-config.js';
import { getRowtSDK } from './rowt-sdk-service.js';
import type { Project } from '../types/api.js';

const sampleProject: Project = {
  id: 'proj-1',
  name: 'Local Test Project',
  apiKey: 'proj-api-key-sample',
  baseUrl: 'https://the-local.one',
  fallbackUrl: 'https://the-local.one',
  userId: '1',
} as unknown as Project;

describe('ApiClient.createLink & LinkManagerComponent / LinkFormComponent', () => {
  beforeEach(() => {
    vi.stubEnv('ROWT_API_ENDPOINT', 'https://r-api.example.test');
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    getRowtSDK().reset();
    ConfigLoader.getInstance().reset();
    document.body.innerHTML = '';
  });

  it('extracts shortUrl and shortCode on valid POST /link response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 201,
        statusText: 'Created',
        text: async () => 'https://r-api.example.test/abc123',
      }),
    );

    const apiClient = new ApiClient();
    const created = await apiClient.createLink({
      projectId: 'proj-1',
      apiKey: 'proj-api-key-sample',
      url: 'https://the-local.one/merchant',
    });

    expect(created.shortUrl).toBe('https://r-api.example.test/abc123');
    expect(created.shortCode).toBe('abc123');
    expect(created.id).toBe('abc123');
  });

  it('rejects non-URL plain-text error responses even if HTTP status is 201', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 201,
        statusText: 'Created',
        text: async () => 'Unauthorized',
      }),
    );

    const apiClient = new ApiClient();
    await expect(
      apiClient.createLink({
        projectId: 'proj-1',
        apiKey: 'wrong-key',
        url: 'https://the-local.one/merchant',
      }),
    ).rejects.toThrow('Unauthorized');
  });

  it('rejects 4xx/5xx and malformed JSON responses cleanly with status and message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
        text: async () => JSON.stringify({ statusCode: 403, message: 'Invalid project key' }),
      }).mockResolvedValueOnce({
        ok: true,
        status: 201,
        statusText: 'Created',
        text: async () => JSON.stringify({ message: 'Custom shortcode already exists' }),
      }),
    );

    const apiClient = new ApiClient();
    await expect(
      apiClient.createLink({
        projectId: 'proj-1',
        apiKey: 'bad',
        url: 'https://the-local.one/merchant',
      }),
    ).rejects.toMatchObject({ message: 'Invalid project key', status: 403 });

    await expect(
      apiClient.createLink({
        projectId: 'proj-1',
        apiKey: 'ok',
        url: 'https://the-local.one/merchant',
      }),
    ).rejects.toThrow('Custom shortcode already exists');
  });

  it('shows actual short URL string in LinkManagerComponent toast (never [object Object])', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const root = document.getElementById('root') as HTMLElement;

    const fakeApi = {
      getUserProjects: vi.fn().mockResolvedValue([sampleProject]),
      getLinks: vi.fn().mockResolvedValue({ links: [], total: 0, page: 1, limit: 30, totalPages: 0 }),
      createLink: vi.fn().mockResolvedValue({
        id: 'm123',
        shortCode: 'm123',
        shortUrl: 'https://r-api.example.test/m123',
        url: 'https://the-local.one/shop',
        lifetimeClicks: 0,
        createdAt: new Date(),
      }),
    } as unknown as ApiClient;

    const manager = new LinkManagerComponent(root, fakeApi);
    await manager.render();

    await (manager as any).handleCreateLink({
      projectId: 'proj-1',
      apiKey: 'proj-api-key-sample',
      url: 'https://the-local.one/shop',
    });

    const toast = root.querySelector('.notification.success')?.textContent ?? '';
    expect(toast).toContain('https://r-api.example.test/m123');
    expect(toast).not.toContain('[object Object]');
  });

  it('guards rapid double-click on Create Link form so onSubmit fires once', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const root = document.getElementById('root') as HTMLElement;

    let resolveSubmit!: () => void;
    const onSubmit = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSubmit = resolve;
        }),
    );

    const formComponent = new LinkFormComponent(root, {} as ApiClient, {
      mode: 'create',
      projects: [sampleProject],
      onSubmit,
      onCancel: vi.fn(),
    });
    await formComponent.render();

    const select = root.querySelector('select[name="projectId"]') as HTMLSelectElement;
    select.value = sampleProject.id;
    const urlInput = root.querySelector('input[name="url"]') as HTMLInputElement;
    urlInput.value = 'https://the-local.one/shop';

    const form = root.querySelector('form') as HTMLFormElement;
    // Dispatch two rapid submit events (simulating a double-click before the first request completes)
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const submitBtn = root.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    resolveSubmit();
    await new Promise((r) => setTimeout(r, 0));
    expect(submitBtn.disabled).toBe(false);
  });
});
