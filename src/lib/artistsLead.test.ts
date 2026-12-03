import { describe, it, expect } from 'vitest';
import { currentLead, forgetLead, leadFromSearch, rememberLead } from './artistsLead';

function mem() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
const TOK = 'abcdefghijklmnop_-1234';

describe('outreach lead token', () => {
  it('reads only a well-formed token', () => {
    expect(leadFromSearch(`?utm_source=outreach&lead=${TOK}`)).toBe(TOK);
    expect(leadFromSearch('?lead=short')).toBe(null);
    expect(leadFromSearch('?lead=<script>alert(1)</script>xxxxxxxx')).toBe(null);
    expect(leadFromSearch('')).toBe(null);
  });

  it('is kept from the landing page and found later on /login without it in the URL', () => {
    const s = mem();
    rememberLead(`?utm_source=outreach&lead=${TOK}`, s, 1000);
    expect(currentLead('?mode=register&plan=free', s, 2000)).toBe(TOK);
    expect(currentLead('', s, 1000 + 31 * 24 * 3600 * 1000)).toBe(null);
  });

  it('the URL wins over the kept one; forgetting clears it', () => {
    const s = mem();
    rememberLead(`?lead=${TOK}`, s, 1000);
    expect(currentLead('?lead=zzzzzzzzzzzzzzzzzzzz', s, 2000)).toBe('zzzzzzzzzzzzzzzzzzzz');
    rememberLead('?nothing=1', s, 3000);
    expect(currentLead('', s, 4000)).toBe(TOK);
    forgetLead(s);
    expect(currentLead('', s, 5000)).toBe(null);
  });
});
