// Shapes and wording for artists.somedudes.xyz/app (API contract: musicdude/.superpowers/sdd/artists-web/stage2-contract.md).

export type Plan = 'free' | 'pro' | 'admin';
export type Me = {
  email: string; plan: Plan; tracksUsed: number; tracksAllowed: number | null; monthResetsAt: string | null;
  redoLeftToday: number | null; adultConfirmed: boolean; paymentsLive: boolean;
};
/** GET/PUT /artists/me/settings. */
export type Settings = { watchEmails: boolean; topArtists?: 'include' | 'exclude' };
export type Track = { title: string; artist: string; cover: string | null; deezerId: number | null; year: number | null };
export type Status = 'queued' | 'running' | 'done' | 'failed';
export type ScanItem = { id: string; status: Status; track: Track; createdAt: string; updatedAt: string };
export type Scan = { id: string; status: Status; error?: string; track: Track; report?: unknown; updatedAt: string; lastRedoAt: string | null; source?: 'link' | 'upload' };

const romeDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(d);
const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Redo: once per Rome day per scan; a failed scan can always be retried; admin has no limit. The API decides in the end. */
export function canRedo(scan: Pick<Scan, 'status' | 'lastRedoAt'>, me: Pick<Me, 'redoLeftToday'> | null, now = new Date()): boolean {
  if (scan.status === 'queued' || scan.status === 'running') return false;
  if (scan.status === 'failed' || me?.redoLeftToday === null) return true;
  return !scan.lastRedoAt || romeDay(new Date(scan.lastRedoAt)) !== romeDay(now);
}

export function tracksLeft(me: Me): number {
  return me.tracksAllowed === null ? Infinity : Math.max(0, me.tracksAllowed - me.tracksUsed);
}

export function usageText(me: Me): string {
  if (me.plan === 'admin') return 'Admin account: unlimited scans.';
  if (me.plan === 'pro') {
    return `${me.tracksUsed} of ${me.tracksAllowed} tracks used this month.${me.monthResetsAt ? ` New tracks on ${longDate(me.monthResetsAt)}.` : ''}`;
  }
  return `${me.tracksUsed} of ${me.tracksAllowed} free ${me.tracksAllowed === 1 ? 'track' : 'tracks'} used.`;
}

export function planText(me: Me): string {
  if (me.plan === 'admin') return 'Admin account: unlimited scans, every section unlocked.';
  if (me.plan === 'pro') return 'You’re on Pro: three tracks a month, reports that keep updating, teaser videos and the trivia spot.';
  return 'You’re on Free: one track. Buy a release report for another track, or go Pro for three a month that keep updating.';
}

const SCAN_ERRORS: Record<string, string> = {
  bad_link: 'We couldn’t find that track. Check that the link opens one track on Spotify or Deezer.',
  no_preview: 'Deezer has no 30-second preview for this track, so we can’t listen to it. Try another link to the same song, or another track.',
  ml_unavailable: 'Our audio analysis didn’t work this time. Try again in a while; it doesn’t use another track.',
  internal: 'Something went wrong on our side. Try again; it doesn’t use another track.',
  busy: 'This track is being scanned right now.',
  redo_tomorrow: 'You can redo this track again tomorrow.',
};
export function scanErrorText(code: string | undefined, fallback = SCAN_ERRORS.internal): string {
  return (code && SCAN_ERRORS[code]) || fallback;
}
