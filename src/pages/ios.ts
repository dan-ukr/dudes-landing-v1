import type { APIRoute } from 'astro';

// somedudes.xyz/ios → MusicDude on the App Store (owner, 2026-12-09: Meta's Traffic ads may not link
// apps.apple.com directly). App Store Connect campaign parameters pass through: /ios?pt=<provider id>&ct=meta-dec
const APP_STORE = 'https://apps.apple.com/app/apple-store/id6819865197';

export const GET: APIRoute = ({ url }) => {
  const out = new URL(APP_STORE);
  for (const k of ['pt', 'ct', 'mt']) {
    const v = url.searchParams.get(k);
    if (v && /^[\w.-]{1,64}$/.test(v)) out.searchParams.set(k, v);
  }
  return new Response(null, { status: 302, headers: { Location: out.toString(), 'Cache-Control': 'no-store' } });
};
