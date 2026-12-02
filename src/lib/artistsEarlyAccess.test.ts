import { describe, it, expect } from 'vitest';
import { parseSignup } from './artistsEarlyAccess';

const base = { email: 'Ana@Example.com ', country: 'FR', consent: 'on' };

describe('parseSignup', () => {
  it('accepts the minimum and normalises the email', () => {
    const r = parseSignup(base);
    expect(r).toEqual({ kind: 'ok', value: { email: 'ana@example.com', artistName: null, link: null, country: 'FR', plan: null } });
  });

  it('keeps the optional fields', () => {
    const r = parseSignup({ ...base, artist: '  The Dudes ', link: 'https://open.spotify.com/artist/abc', plan: 'pro' });
    expect(r).toMatchObject({ kind: 'ok', value: { artistName: 'The Dudes', link: 'https://open.spotify.com/artist/abc', plan: 'pro' } });
  });

  it('accepts Deezer links, including short ones', () => {
    expect(parseSignup({ ...base, link: 'https://www.deezer.com/en/artist/123' }).kind).toBe('ok');
    expect(parseSignup({ ...base, link: 'https://link.deezer.com/s/abc' }).kind).toBe('ok');
  });

  it('rejects a bad email, a missing consent and an unknown country', () => {
    expect(parseSignup({ ...base, email: 'nope' })).toMatchObject({ kind: 'invalid', field: 'email' });
    expect(parseSignup({ ...base, consent: undefined })).toMatchObject({ kind: 'invalid', field: 'consent' });
    expect(parseSignup({ ...base, country: 'DE' })).toMatchObject({ kind: 'invalid', field: 'country' });
  });

  it('rejects links that are not Spotify or Deezer', () => {
    expect(parseSignup({ ...base, link: 'https://evil.example/spotify.com' })).toMatchObject({ kind: 'invalid', field: 'link' });
    expect(parseSignup({ ...base, link: 'javascript:alert(1)' })).toMatchObject({ kind: 'invalid', field: 'link' });
  });

  it('ignores an unknown plan instead of failing', () => {
    expect(parseSignup({ ...base, plan: 'gold' })).toMatchObject({ kind: 'ok', value: { plan: null } });
  });

  it('flags the honeypot as spam', () => {
    expect(parseSignup({ ...base, website: 'http://spam' })).toEqual({ kind: 'spam' });
  });
});
