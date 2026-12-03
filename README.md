# Astro Starter Kit: Blog

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/cloudflare/templates/tree/main/astro-blog-starter-template)

![Astro Template Preview](https://github.com/withastro/astro/assets/2244813/ff10799f-a816-4703-b967-c78997e8323d)

<!-- dash-content-start -->

Create a blog with Astro and deploy it on Cloudflare Workers as a [static website](https://developers.cloudflare.com/workers/static-assets/).

Features:

- ✅ Minimal styling (make it your own!)
- ✅ 100/100 Lighthouse performance
- ✅ SEO-friendly with canonical URLs and OpenGraph data
- ✅ Sitemap support
- ✅ RSS Feed support
- ✅ Markdown & MDX support
- ✅ Built-in Observability logging

<!-- dash-content-end -->

## Getting Started

Outside of this repo, you can start a new project with this template using [C3](https://developers.cloudflare.com/pages/get-started/c3/) (the `create-cloudflare` CLI):

```bash
npm create cloudflare@latest -- --template=cloudflare/templates/astro-blog-starter-template
```

A live public deployment of this template is available at [https://astro-blog-starter-template.templates.workers.dev](https://astro-blog-starter-template.templates.workers.dev)

## 🚀 Project Structure

Astro looks for `.astro` or `.md` files in the `src/pages/` directory. Each page is exposed as a route based on its file name.

There's nothing special about `src/components/`, but that's where we like to put any Astro/React/Vue/Svelte/Preact components.

The `src/content/` directory contains "collections" of related Markdown and MDX documents. Use `getCollection()` to retrieve posts from `src/content/blog/`, and type-check your frontmatter using an optional schema. See [Astro's Content Collections docs](https://docs.astro.build/en/guides/content-collections/) to learn more.

Any static assets, like images, can be placed in the `public/` directory.

## 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command                           | Action                                           |
| :-------------------------------- | :----------------------------------------------- |
| `npm install`                     | Installs dependencies                            |
| `npm run dev`                     | Starts local dev server at `localhost:4321`      |
| `npm run build`                   | Build your production site to `./dist/`          |
| `npm run preview`                 | Preview your build locally, before deploying     |
| `npm run astro ...`               | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help`         | Get help using the Astro CLI                     |
| `npm run build && npm run deploy` | Deploy your production site to Cloudflare        |
| `npm wrangler tail`               | View real-time logs for all Workers              |

## 👀 Want to learn more?

Check out [our documentation](https://docs.astro.build) or jump into our [Discord server](https://astro.build/chat).

## Credit

This theme is based off of the lovely [Bear Blog](https://github.com/HermanMartinus/bearblog/).

## artists.somedudes.xyz (MusicDude for Artists)

The same Worker serves `artists.somedudes.xyz`; `src/middleware.ts` maps that host's paths:
`/` → `src/pages/artists/index.astro`, `/sample` → `sample.astro` (noindex), `/login` → `login.astro` (log in / create
account), `/app` → `app.astro` (the dashboard, on the MusicDude API), `/terms`, `/refunds`, `/privacy` → the static
`public/musicdude_artists_*.html` / `musicdude_privacy_policy.html` files (English only).
On somedudes.xyz, `/artists*` pages answer 404. Shared assets (prototype styles, report renderer, sample data, OG image)
live in `public/artists/`. Live counters come from `GET https://musicdude-bcwt.onrender.com/public/artists/stats`,
with the snapshot in `public/artists/data.js` as fallback.

Languages: English unprefixed, Italian/French/Spanish under `/it`, `/fr`, `/es` (hreflang alternates). An unprefixed
page redirects to the visitor's remembered pick (cookie `md_lang`, set by the EN/IT/FR/ES switcher) or browser language.
`src/worker.ts` (the Worker entry) hands the artists host's `/it`, `/fr`, `/es` home pages to the middleware, since
somedudes.xyz has static pages at those paths.
Strings: `src/i18n/artists-{it,fr,es}.ts`, keyed by the English text (missing = English). Browser scripts read them
from `window.MD_T` / `mdT()` (set by `ArtistsLayout.astro`).

Local preview: `npm run build && npx wrangler dev`, then open `http://artists.localhost:8787/` (artists host) and
`http://localhost:8787/` (somedudes.xyz).

Early access is closed (accounts and payments are live). The old sign-ups stay in the D1 table `artists_early_access`
(`migrations/0003_artists_early_access.sql`); nothing writes to it any more. Export the list:

```bash
npx wrangler d1 execute weatherdude_db --remote --json --command "SELECT email, artist_name, link, country, plan, consent_at, created_at FROM artists_early_access ORDER BY created_at" > artists-early-access.json
```
