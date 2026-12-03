/// <reference types="astro/client" />
/// <reference types="@cloudflare/workers-types" />

type Runtime = import("@astrojs/cloudflare").Runtime<Env>;

interface Env {
  DB: D1Database;
  ASSETS?: Fetcher; // Workers static assets (absent under astro dev)
}

declare namespace App {
  interface Locals extends Runtime {
    /** artists.somedudes.xyz: the page's language, from the URL prefix (src/middleware.ts). */
    lang?: import('./i18n/artists').Lang;
  }
}