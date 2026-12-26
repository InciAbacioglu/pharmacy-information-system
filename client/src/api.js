import { idleWatch } from './idle.js';

const TIMEOUT_MS = 15000;

// status 0 = the server did not answer at all
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// small helper around fetch, every call goes to our Express API
export async function api(path, options = {}) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method: options.method || 'GET',
      headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
      credentials: 'same-origin',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ApiError('The server did not answer. Check the connection and try again.', 0);
  }
  idleWatch.touch(); // US-27: every request resets the 30 minutes, same as the session cookie
  const data = await res.json().catch(() => undefined);
  if (res.status === 401 && path !== '/login') {
    // session is over (30 min) -> back to login page
    window.dispatchEvent(new Event('logged-out'));
  }
  if (!res.ok) throw new ApiError(data?.error || 'Request failed. Try again.', res.status);
  if (data === undefined) throw new ApiError('The server sent an answer we could not read.', res.status);
  return data;
}

export const money = (n) => Number(n).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' });
