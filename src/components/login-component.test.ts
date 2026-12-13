import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginComponent } from './login-component.js';
import { AuthService } from '../services/auth-service.js';
import { getRowtSDK } from '../services/rowt-sdk-service.js';
import { ConfigLoader } from '../config/app-config.js';

type FakeAuth = { login: ReturnType<typeof vi.fn> };

function mount(auth: FakeAuth | AuthService) {
  document.body.innerHTML = '<div id="root"></div>';
  const root = document.getElementById('root') as HTMLElement;
  const component = new LoginComponent(root, auth as never);
  component.render();
  return { root, component };
}

function submit(root: HTMLElement, email: string, password: string) {
  (root.querySelector('input[name="email"]') as HTMLInputElement).value = email;
  (root.querySelector('input[name="password"]') as HTMLInputElement).value = password;
  (root.querySelector('form') as HTMLFormElement).dispatchEvent(
    new Event('submit', { cancelable: true, bubbles: true }),
  );
  // handleSubmit is async: let it finish.
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('LoginComponent', () => {
  let auth: FakeAuth;
  beforeEach(() => {
    auth = { login: vi.fn() };
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('shows the email and password fields and a Login button', () => {
    const { root } = mount(auth);
    expect(root.querySelector('input[name="email"]')).not.toBeNull();
    expect(root.querySelector('input[name="password"]')).not.toBeNull();
    expect(root.querySelector('button[type="submit"]')?.textContent).toBe('Login');
  });

  it('does not call the server when a field is empty or the email is not one', async () => {
    const { root } = mount(auth);
    await submit(root, '', '');
    expect(root.querySelector('.error')?.textContent).toBe('Please fill in all fields');
    await submit(root, 'not-an-email', 'secret');
    expect(root.querySelector('.error')?.textContent).toBe('Please enter a valid email address');
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('signs in with what was typed, and says so', async () => {
    auth.login.mockResolvedValue({ id: 'u1', email: 'admin@example.com' });
    const { root, component } = mount(auth);
    const onSuccess = vi.fn();
    component.on('login:success', onSuccess);
    await submit(root, 'admin@example.com', 'secret');
    expect(auth.login).toHaveBeenCalledWith({ email: 'admin@example.com', password: 'secret' });
    expect(root.querySelector('.success')?.textContent).toContain('admin@example.com');
    expect(onSuccess).toHaveBeenCalled();
  });

  // The whole path of a refused sign-in: this screen, AuthService, the SDK wrapper and the SDK's
  // own HTTP client. Only the network is replaced, by an answer shaped like rowt-server's: it
  // refuses a wrong password with 400 and a Nest error body (never 401).
  describe('when rowt-server refuses the sign-in', () => {
    afterEach(() => {
      getRowtSDK().reset();
      ConfigLoader.getInstance().reset();
      localStorage.clear();
    });

    it('shows "Invalid email or password." when rowt-server responds with 400', async () => {
      vi.stubEnv('ROWT_API_ENDPOINT', 'http://rowt.test');
      const sdkService = getRowtSDK();
      await sdkService.initialize();

      const requests: Array<{ method?: string; url?: string }> = [];
      (sdkService as any).sdk.client.defaults.adapter = (config: any) => {
        requests.push({ method: config.method, url: config.url });
        return Promise.reject(
          Object.assign(new Error('Request failed with status code 400'), {
            isAxiosError: true,
            config,
            response: {
              status: 400,
              statusText: 'Bad Request',
              headers: {},
              config,
              data: { statusCode: 400, message: 'Password did not match', error: 'Bad Request' },
            },
          }),
        );
      };

      const { root } = mount(new AuthService());
      await submit(root, 'admin@example.com', 'wrong');

      expect(requests).toEqual([{ method: 'post', url: '/auth/login' }]);
      expect(root.querySelector('.error')?.textContent).toBe('Invalid email or password.');
      expect(localStorage.getItem('access_token')).toBeNull();
    });

    it('shows server error text on 500 and network error message on outage', async () => {
      vi.stubEnv('ROWT_API_ENDPOINT', 'http://rowt.test');
      const sdkService = getRowtSDK();
      await sdkService.initialize();

      (sdkService as any).sdk.client.defaults.adapter = (config: any) =>
        Promise.reject(
          Object.assign(new Error('Request failed with status code 500'), {
            isAxiosError: true,
            config,
            response: {
              status: 500,
              statusText: 'Internal Server Error',
              headers: {},
              config,
              data: { statusCode: 500, message: 'Database unavailable' },
            },
          }),
        );

      const { root } = mount(new AuthService());
      await submit(root, 'admin@example.com', 'secret');
      expect(root.querySelector('.error')?.textContent).toBe('Database unavailable');

      (sdkService as any).sdk.client.defaults.adapter = (config: any) =>
        Promise.reject(
          Object.assign(new Error('Network Error'), {
            isAxiosError: true,
            code: 'ERR_NETWORK',
            config,
          }),
        );

      await submit(root, 'admin@example.com', 'secret');
      expect(root.querySelector('.error')?.textContent).toBe(
        'Network error. Please check your connection.',
      );
    });
  });
});
