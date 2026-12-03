// Browser client for the MusicDude API, used by artists.somedudes.xyz (/login and /app).
// Accounts are normal MusicDude accounts; the session follows the app's pattern: a 30-day JWT in storage,
// swapped for a fresh one once it is a week old, and a 401 means the session is over (back to /login).

import { T } from './artistsI18n';

export const API_BASE = 'https://musicdude-bcwt.onrender.com';
/** Local testing only: on *.localhost, localStorage 'md-artists-api' (e.g. http://localhost:3000) replaces the API. */
function apiBase(): string {
  try {
    if (/(^|\.)localhost$/.test(location.hostname)) return localStorage.getItem('md-artists-api') || API_BASE;
  } catch { /* not a browser */ }
  return API_BASE;
}
export const TOKEN_KEY = 'md-artists-token';
const REFRESH_AFTER_S = 7 * 24 * 3600;

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

/** The JWT's claims, unverified: only for the token's own age. */
export function tokenClaims(token: string): { sub?: string; email?: string; iat?: number; exp?: number } | null {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4)));
  } catch {
    return null;
  }
}

export function needsRefresh(token: string, nowS = Date.now() / 1000): boolean {
  const iat = tokenClaims(token)?.iat;
  return !!iat && nowS - iat >= REFRESH_AFTER_S;
}

export function isExpired(token: string, nowS = Date.now() / 1000): boolean {
  const c = tokenClaims(token);
  return !c || (typeof c.exp === 'number' && c.exp <= nowS);
}

/** A Spotify or Deezer *track* link, as the API accepts them (it resolves the short links itself). */
export function isTrackLink(raw: string): boolean {
  const s = raw.trim();
  if (/^spotify:track:[A-Za-z0-9]+$/.test(s)) return true;
  let u: URL;
  try { u = new URL(s); } catch { return false; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  const h = u.hostname.toLowerCase();
  if (h === 'open.spotify.com') return /^\/(intl-[a-z-]+\/)?track\/[A-Za-z0-9]+/.test(u.pathname);
  if (h === 'deezer.com' || h === 'www.deezer.com') return /^\/([a-z]{2}\/)?track\/\d+/.test(u.pathname);
  if (h === 'spotify.link' || h === 'link.deezer.com' || h === 'deezer.page.link') return u.pathname.length > 1;
  return false;
}

/** Nest answers validation errors with an array of English sentences; show the first one, in our words. */
const MESSAGES: [RegExp, string][] = [
  [/^password must be longer than or equal to/, 'The password needs at least 8 characters.'],
  [/^password must be shorter than or equal to/, 'The password can have at most 72 characters.'],
  [/^email must be an email/, 'Enter a valid email address.'],
  [/^Invalid email or password$/, 'Wrong email or password.'],
  [/^Email already registered$/, 'There is already an account with this email. Log in instead.'],
];
export function serverMessage(raw: unknown, fallback: string): string {
  const first = Array.isArray(raw) ? raw.find((m): m is string => typeof m === 'string') : raw;
  if (typeof first !== 'string' || !first) return fallback;
  const known = MESSAGES.find(([re]) => re.test(first))?.[1];
  return known ? T(known) : first;
}

type Store = { get(): string | null; set(v: string | null): void };
export const tokenStore: Store = {
  get() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set(v) { try { v ? localStorage.setItem(TOKEN_KEY, v) : localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ } },
};

export function createClient(opts: { base?: string; store?: Store; fetch?: typeof fetch; onSignedOut?: () => void } = {}) {
  const base = () => opts.base ?? apiBase(), store = opts.store ?? tokenStore, f = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  let refreshedFrom: string | null = null;

  async function refreshIfOld(token: string) {
    if (refreshedFrom === token || !needsRefresh(token)) return;
    refreshedFrom = token;
    try {
      const res = await f(`${base()}/auth/refresh`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return;
      const { accessToken } = await res.json() as { accessToken: string };
      if (store.get() === token && accessToken) store.set(accessToken); // signed out meanwhile: keep what is stored
    } catch { /* offline: the old token still works until it expires */ }
  }

  async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const token = store.get();
    if (token && !path.startsWith('/auth/')) void refreshIfOld(token);
    let res: Response;
    try {
      res = await f(`${base()}${path}`, {
        method: init.method ?? 'GET',
        headers: {
          Accept: 'application/json',
          ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      });
    } catch {
      throw new ApiError(0, T('No connection. Try again in a minute.'));
    }
    const body = await res.json().catch(() => ({})) as { error?: string; message?: unknown };
    if (res.status === 401 && token && !path.startsWith('/auth/')) {
      store.set(null);
      opts.onSignedOut?.();
    }
    if (!res.ok) throw new ApiError(res.status, serverMessage(body.message, T('Something went wrong. Try again in a minute.')), body.error);
    return body as T;
  }

  return {
    request,
    signedIn: () => { const t = store.get(); return !!t && !isExpired(t); },
    email: () => { const t = store.get(); return (t && tokenClaims(t)?.email) || null; },
    setToken: (t: string) => store.set(t),
    signOut: () => store.set(null),
  };
}
