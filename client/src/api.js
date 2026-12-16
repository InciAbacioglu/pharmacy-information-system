import { idleWatch } from './idle.js';

// small helper around fetch, every call goes to our Express API
export async function api(path, options = {}) {
  const res = await fetch('/api' + path, {
    method: options.method || 'GET',
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
    credentials: 'same-origin',
  });
  idleWatch.touch(); // US-27: every request resets the 30 minutes, same as the session cookie
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') {
    // session is over (30 min) -> back to login page
    window.dispatchEvent(new Event('logged-out'));
  }
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export const money = (n) => Number(n).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' });
