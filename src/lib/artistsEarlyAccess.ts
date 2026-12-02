// Validation for the MusicDude for Artists early-access form (artists.somedudes.xyz/login).

export const COUNTRIES = ['FR', 'IT', 'ES', 'other'] as const;
export const PLANS = ['free', 'release', 'pro'] as const;

export interface Signup {
  email: string;
  artistName: string | null;
  link: string | null;
  country: (typeof COUNTRIES)[number];
  plan: (typeof PLANS)[number] | null;
}

export type ParseResult =
  | { kind: 'ok'; value: Signup }
  | { kind: 'invalid'; field: string; error: string }
  | { kind: 'spam' };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LINK_HOSTS = /^(open\.spotify\.com|spotify\.link|(www\.)?deezer\.com|link\.deezer\.com|deezer\.page\.link)$/;

const clean = (v: string | undefined, max: number) => {
  const s = (v ?? '').trim();
  return s ? s.slice(0, max) : null;
};

export function parseSignup(f: Record<string, string | undefined>): ParseResult {
  if ((f.website ?? '').trim()) return { kind: 'spam' }; // honeypot: hidden from people, filled by bots

  const email = (f.email ?? '').trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) return { kind: 'invalid', field: 'email', error: 'Enter a valid email address.' };

  const country = f.country as Signup['country'];
  if (!COUNTRIES.includes(country)) return { kind: 'invalid', field: 'country', error: 'Pick where you are based.' };

  if (f.consent !== 'on' && f.consent !== 'true') {
    return { kind: 'invalid', field: 'consent', error: 'Tick the box so we can email you about the launch.' };
  }

  const link = clean(f.link, 300);
  if (link) {
    let ok = false;
    try { const u = new URL(link); ok = u.protocol === 'https:' && LINK_HOSTS.test(u.hostname); } catch { /* not a URL */ }
    if (!ok) return { kind: 'invalid', field: 'link', error: 'Paste a Spotify or Deezer link, or leave it empty.' };
  }

  const plan = PLANS.includes(f.plan as Signup['plan'] & string) ? (f.plan as Signup['plan']) : null;
  return { kind: 'ok', value: { email, artistName: clean(f.artist, 100), link, country, plan } };
}
