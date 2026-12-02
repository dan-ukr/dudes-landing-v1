import { describe, it, expect, vi } from 'vitest';
import { createClient, isTrackLink, needsRefresh, isExpired, serverMessage, ApiError } from './artistsClient';

const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jwt = (claims: object) => `h.${b64(claims)}.s`;
const now = 1_800_000_000;

function memStore(v: string | null = null) {
  return { v, get() { return this.v; }, set(x: string | null) { this.v = x; } };
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('isTrackLink', () => {
  it('accepts Spotify and Deezer track links', () => {
    expect(isTrackLink('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=x')).toBe(true);
    expect(isTrackLink('https://open.spotify.com/intl-fr/track/4uLU6hMCjMI75M1A2tKUQC')).toBe(true);
    expect(isTrackLink('https://www.deezer.com/fr/track/611489732')).toBe(true);
    expect(isTrackLink('https://www.deezer.com/track/611489732')).toBe(true);
    expect(isTrackLink('https://link.deezer.com/s/30abcDEF')).toBe(true);
    expect(isTrackLink('spotify:track:4uLU6hMCjMI75M1A2tKUQC')).toBe(true);
    expect(isTrackLink('https://spotify.link/AbC123')).toBe(true);
  });
  it('rejects artists, albums, other sites and junk', () => {
    expect(isTrackLink('https://open.spotify.com/artist/abc')).toBe(false);
    expect(isTrackLink('https://www.deezer.com/album/123')).toBe(false);
    expect(isTrackLink('https://evil.example/open.spotify.com/track/abc')).toBe(false);
    expect(isTrackLink('javascript:alert(1)')).toBe(false);
    expect(isTrackLink('not a link')).toBe(false);
  });
});

describe('token age', () => {
  it('refreshes a token older than a week, not a fresh one', () => {
    expect(needsRefresh(jwt({ iat: now - 8 * 86400 }), now)).toBe(true);
    expect(needsRefresh(jwt({ iat: now - 86400 }), now)).toBe(false);
    expect(needsRefresh('garbage', now)).toBe(false);
  });
  it('treats an expired or unreadable token as signed out', () => {
    expect(isExpired(jwt({ exp: now - 1 }), now)).toBe(true);
    expect(isExpired(jwt({ exp: now + 100 }), now)).toBe(false);
    expect(isExpired('garbage', now)).toBe(true);
  });
});

describe('serverMessage', () => {
  it('maps Nest validation arrays and known phrases', () => {
    expect(serverMessage(['password must be longer than or equal to 8 characters'], 'x')).toBe('The password needs at least 8 characters.');
    expect(serverMessage('Invalid email or password', 'x')).toBe('Wrong email or password.');
    expect(serverMessage(undefined, 'fallback')).toBe('fallback');
  });
});

describe('createClient', () => {
  it('sends the bearer token and returns the body', async () => {
    const store = memStore(jwt({ iat: now, exp: now + 1e9 }));
    const f = vi.fn(async () => json(200, { plan: 'free' }));
    const c = createClient({ base: 'https://api', store, fetch: f as unknown as typeof fetch });
    expect(await c.request('/artists/me')).toEqual({ plan: 'free' });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api/artists/me');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${store.v}`);
  });

  it('on 401 clears the token and signs out', async () => {
    const store = memStore(jwt({ iat: now, exp: now + 1e9 }));
    const onSignedOut = vi.fn();
    const c = createClient({ base: 'https://api', store, onSignedOut, fetch: (async () => json(401, { message: 'Unauthorized' })) as unknown as typeof fetch });
    await expect(c.request('/artists/me')).rejects.toBeInstanceOf(ApiError);
    expect(store.v).toBeNull();
    expect(onSignedOut).toHaveBeenCalledOnce();
  });

  it('keeps the API error code (402 no_tracks_left)', async () => {
    const c = createClient({ base: 'https://api', store: memStore('t'), fetch: (async () => json(402, { error: 'no_tracks_left' })) as unknown as typeof fetch });
    await expect(c.request('/artists/scans', { method: 'POST', body: { link: 'x' } })).rejects.toMatchObject({ status: 402, code: 'no_tracks_left' });
  });

  it('swaps a week-old token for a fresh one', async () => {
    const old = jwt({ iat: Math.floor(Date.now() / 1000) - 8 * 86400, exp: Math.floor(Date.now() / 1000) + 86400 });
    const store = memStore(old);
    const f = vi.fn(async (url: string) => url.endsWith('/auth/refresh') ? json(200, { accessToken: 'fresh' }) : json(200, {}));
    const c = createClient({ base: 'https://api', store, fetch: f as unknown as typeof fetch });
    await c.request('/artists/me');
    await new Promise(r => setTimeout(r, 0));
    expect(store.v).toBe('fresh');
  });
});
