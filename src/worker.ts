// Worker entry (astro.config.mjs workerEntryPoint): the Cloudflare adapter's own handler, plus one fix for
// artists.somedudes.xyz. Its language home pages /it, /fr, /es share their paths with somedudes.xyz's static language
// pages, and the adapter serves a static page before any middleware runs. On the artists host those paths go in as
// /it/home (no such file), which src/middleware.ts turns back into the home page in that language.
import type { SSRManifest } from 'astro';
import { App } from 'astro/app';
import { handle } from '@astrojs/cloudflare/handler';

type Handle = Parameters<typeof handle>;

export function createExports(manifest: SSRManifest) {
  const app = new App(manifest);
  return {
    default: {
      async fetch(request: Handle[2], env: Handle[3], ctx: Handle[4]) {
        const url = new URL(request.url);
        const home = url.hostname.startsWith('artists.') && url.pathname.match(/^\/(it|fr|es)\/?$/);
        if (home) {
          url.pathname = `/${home[1]}/home`;
          request = new Request(url, request) as Handle[2];
        }
        return handle(manifest, app, request, env, ctx);
      },
    },
  };
}
