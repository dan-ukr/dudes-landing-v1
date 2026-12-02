import type { APIRoute } from 'astro';
import { parseSignup } from '../../lib/artistsEarlyAccess';

export const prerender = false;

const MAX_PER_HOUR = 5; // per IP; light, just enough to stop a script filling the table

async function dailyIpHash(ip: string): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`md-artists:${day}:${ip}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// POST from artists.somedudes.xyz/login. Answers JSON to fetch(); a plain form post (no JS) gets a redirect back.
export const POST: APIRoute = async ({ request, locals }) => {
  const wantsJson = (request.headers.get('accept') ?? '').includes('application/json');
  const reply = (status: number, body: Record<string, unknown>) =>
    wantsJson
      ? new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
      : new Response(null, { status: 303, headers: { location: status === 200 ? '/login?joined=1' : '/login?error=1' } });

  // Cross-site form posts are already refused by Astro (security.checkOrigin, on by default).
  let fields: Record<string, string | undefined>;
  try {
    const form = await request.formData();
    fields = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : undefined]));
  } catch {
    return reply(400, { error: 'Send the form again.' });
  }

  const parsed = parseSignup(fields);
  if (parsed.kind === 'spam') return reply(200, { ok: true }); // look successful to bots
  if (parsed.kind === 'invalid') return reply(400, { error: parsed.error, field: parsed.field });

  const { DB } = locals.runtime.env;
  const ipHash = await dailyIpHash(request.headers.get('cf-connecting-ip') ?? 'unknown');
  try {
    const recent = await DB.prepare(
      "SELECT COUNT(*) AS n FROM artists_early_access WHERE ip_hash = ? AND updated_at > datetime('now', '-1 hour')",
    ).bind(ipHash).first<{ n: number }>();
    if ((recent?.n ?? 0) >= MAX_PER_HOUR) return reply(429, { error: 'Too many sign-ups from here. Try again in an hour.' });

    const s = parsed.value;
    await DB.prepare(
      `INSERT INTO artists_early_access (email, artist_name, link, country, plan, consent_at, ip_hash)
       VALUES (?, ?, ?, ?, ?, datetime('now'), ?)
       ON CONFLICT(email) DO UPDATE SET
         artist_name = COALESCE(excluded.artist_name, artist_name), link = COALESCE(excluded.link, link),
         country = excluded.country, plan = COALESCE(excluded.plan, plan), consent_at = excluded.consent_at,
         ip_hash = excluded.ip_hash, updated_at = datetime('now')`,
    ).bind(s.email, s.artistName, s.link, s.country, s.plan, ipHash).run();
  } catch {
    return reply(500, { error: 'Something went wrong on our side. Try again in a minute.' });
  }
  return reply(200, { ok: true });
};
