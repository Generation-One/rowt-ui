import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginComponent } from './login-component.js';

type FakeAuth = { login: ReturnType<typeof vi.fn> };

function mount(auth: FakeAuth) {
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

  it('shows "Invalid email or password." when the server refuses', async () => {
    auth.login.mockRejectedValue(new Error('Request failed with status code 401'));
    const { root } = mount(auth);
    await submit(root, 'admin@example.com', 'wrong');
    expect(root.querySelector('.error')?.textContent).toBe('Invalid email or password.');
  });
});
