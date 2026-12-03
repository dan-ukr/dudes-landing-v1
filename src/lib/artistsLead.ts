// Outreach link (owner, 2026-12-03): an email or DM sends artists to the main page with ?lead=<token>. The token is
// kept in this browser (30 days) from whichever artists page they land on, so "Start free", the pricing buttons and
// /login still have it; after sign-up or log-in, /login sends it to POST /artists/me/lead, which attributes the
// account and starts the scan of the track the email was about.

const KEY = 'md-artists-lead';
const KEEP_MS = 30 * 24 * 3600 * 1000;
const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
const local = (): Store | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};

/** The token from a query string, when it looks like one. */
export function leadFromSearch(search: string): string | null {
  const t = new URLSearchParams(search).get('lead');
  return t && TOKEN.test(t) ? t : null;
}

/** Keeps the URL's lead token, if any (a newer link replaces an older one). */
export function rememberLead(search: string, store: Store | null = local(), now = Date.now()): void {
  const t = leadFromSearch(search);
  if (t && store) try { store.setItem(KEY, JSON.stringify({ t, at: now })); } catch { /* storage full or off */ }
}

/** The URL's token, else the kept one while it is under 30 days old. */
export function currentLead(search: string, store: Store | null = local(), now = Date.now()): string | null {
  const fromUrl = leadFromSearch(search);
  if (fromUrl) return fromUrl;
  try {
    const v = JSON.parse(store?.getItem(KEY) ?? 'null') as { t?: string; at?: number } | null;
    return v?.t && TOKEN.test(v.t) && typeof v.at === 'number' && now - v.at < KEEP_MS ? v.t : null;
  } catch {
    return null;
  }
}

export function forgetLead(store: Store | null = local()): void {
  try { store?.removeItem(KEY); } catch { /* storage off */ }
}
