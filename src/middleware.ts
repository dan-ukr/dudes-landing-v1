import { defineMiddleware } from 'astro:middleware';
import { splitLang, preferredLang } from './lib/artistsRoute';
import { API_BASE } from './lib/artistsClient';

// artists.somedudes.xyz is served by this same Worker. Static files (public/) never reach this code,
// so somedudes.xyz is unaffected apart from /artists* pages, which only exist on the artists host.
// Locally, http://artists.localhost:<port>/ behaves like the artists host.
// Languages: English at /…, Italian/French/Spanish at /it/…, /fr/…, /es/… (locals.lang for the page). An unprefixed
// page sends the visitor to their remembered language (cookie md_lang) or, failing that, their browser's.

const PAGES: Record<string, string> = { '/': '/artists', '/sample': '/artists/sample', '/login': '/artists/login', '/app': '/artists/app' };
const LEGAL: Record<string, string> = {
  '/terms': 'musicdude_artists_terms',
  '/refunds': 'musicdude_artists_refunds',
  '/privacy': 'musicdude_privacy_policy',
};

export const onRequest = defineMiddleware(async (context, next) => {
  const url = context.url;
  const isArtists = url.hostname.startsWith('artists.');

  if (!isArtists) {
    // /it, /fr, /es reach the Worker first (wrangler.json run_worker_first, for the artists host's home pages);
    // on somedudes.xyz the adapter serves their static language pages before this code runs.
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : '/';
    if (path === '/artists' || path.startsWith('/artists/')) return new Response('Not found', { status: 404 });
    return next();
  }

  const split = splitLang(url.pathname), lang = split.lang;
  const path = lang !== 'en' && split.path === '/home' ? '/' : split.path; // /it/home: the home page (src/worker.ts)

  if (PAGES[path]) {
    if (lang === 'en' && context.request.method === 'GET') {
      const to = preferredLang(context.request.headers.get('cookie'), context.request.headers.get('accept-language'));
      if (to) return new Response(null, { status: 302, headers: { location: `/${to}${path === '/' ? '' : path}${url.search}`, vary: 'Accept-Language, Cookie' } });
    }
    (context.locals as App.Locals).lang = lang;
    return next(PAGES[path]);
  }

  // The outreach emails' opt-out (GET from the link, POST from Gmail's one-click unsubscribe): answered by the API,
  // which shows its page in the email's language.
  if (path === '/optout') {
    const method = context.request.method === 'POST' ? 'POST' : 'GET';
    const res = await fetch(`${API_BASE}/public/outreach/optout?t=${encodeURIComponent(url.searchParams.get('t') ?? '')}`, { method });
    return new Response(res.body, { status: res.status, headers: { 'content-type': res.headers.get('content-type') ?? 'text/html; charset=utf-8' } });
  }

  const legal = LEGAL[path];
  if (legal) {
    // The legal pages are the static files in public/ (still at somedudes.xyz/<file>.html too); English for now.
    const assets = (context.locals as App.Locals).runtime?.env?.ASSETS;
    const res = assets
      ? await assets.fetch(new URL(`/${legal}`, url)) // Workers static assets serve /<name> from <name>.html
      : await fetch(new URL(`/${legal}.html`, url)); // astro dev has no ASSETS binding
    return new Response(res.body, { status: res.status, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }

  return next();
});
