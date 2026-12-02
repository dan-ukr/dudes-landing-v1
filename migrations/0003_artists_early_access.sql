-- Early-access sign-ups for MusicDude for Artists (artists.somedudes.xyz/login, POST /api/early-access).
-- One row per email; signing up again updates the row. ip_hash is SHA-256 of the IP with a salt that
-- changes daily, kept only for the light rate limit (5 sign-ups per hour per IP); it cannot be traced
-- back to an IP or linked across days.
--
-- NOT YET APPLIED to the production D1 database (weatherdude_db). Apply before publishing:
--   npx wrangler d1 execute weatherdude_db --remote --file=./migrations/0003_artists_early_access.sql
-- (use --local instead of --remote for the local dev DB)
--
-- Export the list:
--   npx wrangler d1 execute weatherdude_db --remote --json --command "SELECT email, artist_name, link, country, plan, consent_at, created_at FROM artists_early_access ORDER BY created_at" > artists-early-access.json
-- or as SQL (table dump):
--   npx wrangler d1 export weatherdude_db --remote --table=artists_early_access --output=artists-early-access.sql

CREATE TABLE IF NOT EXISTS artists_early_access (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  artist_name TEXT,
  link TEXT,
  country TEXT NOT NULL,          -- FR, IT, ES or other
  plan TEXT,                      -- pricing card they came from: free, release, pro (or NULL)
  consent_at TEXT NOT NULL,       -- when they ticked "contact me about the launch"
  ip_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_artists_early_access_ip ON artists_early_access (ip_hash, updated_at);
