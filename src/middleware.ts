import { defineMiddleware } from 'astro:middleware';

// artists.somedudes.xyz is served by this same Worker. Static files (public/) never reach this code,
// so somedudes.xyz is unaffected apart from /artists* pages, which only exist on the artists host.
// Locally, http://artists.localhost:<port>/ behaves like the artists host.

const PAGES: Record<string, string> = { '/': '/artists', '/sample': '/artists/sample', '/login': '/artists/login', '/app': '/artists/app' };
const LEGAL: Record<string, string> = {
  '/terms': 'musicdude_artists_terms',
  '/refunds': 'musicdude_artists_refunds',
  '/privacy': 'musicdude_privacy_policy',
};

export const onRequest = defineMiddleware(async (context, next) => {
  const url = context.url;
  const isArtists = url.hostname.startsWith('artists.');
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : '/';

  if (!isArtists) {
    if (path === '/artists' || path.startsWith('/artists/')) return new Response('Not found', { status: 404 });
    return next();
  }

  if (PAGES[path]) return next(PAGES[path]);

  const legal = LEGAL[path];
  if (legal) {
    // The legal pages are the static files in public/ (still at somedudes.xyz/<file>.html too).
    const assets = (context.locals as App.Locals).runtime?.env?.ASSETS;
    const res = assets
      ? await assets.fetch(new URL(`/${legal}`, url)) // Workers static assets serve /<name> from <name>.html
      : await fetch(new URL(`/${legal}.html`, url)); // astro dev has no ASSETS binding
    return new Response(res.body, { status: res.status, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }

  return next();
});
