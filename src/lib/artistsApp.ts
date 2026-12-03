// Shapes and wording for artists.somedudes.xyz/app (API contract: musicdude/.superpowers/sdd/artists-web/stage2-contract.md).
import { T, LOC } from './artistsI18n';

export type Plan = 'free' | 'pro' | 'admin';
export type Me = {
  email: string; plan: Plan; tracksUsed: number; tracksAllowed: number | null; monthResetsAt: string | null;
  redoLeftToday: number | null; adultConfirmed: boolean; paymentsLive: boolean;
  /** RevenueCat app user id for the web checkout (the same customer as the app). */
  rcAppUserId?: string | null;
  /** The API has file storage: show the upload box. */
  uploadsEnabled?: boolean;
};
/** GET/PUT /artists/me/settings. */
export type Settings = { watchEmails: boolean; topArtists?: 'include' | 'exclude' };
export type Track = { title: string; artist: string; cover: string | null; deezerId: number | null; year: number | null };
export type Status = 'queued' | 'running' | 'done' | 'failed';
export type ScanItem = { id: string; status: Status; track: Track; createdAt: string; updatedAt: string; source?: 'link' | 'upload'; version?: number };
export type VersionResult = { sameTrack: boolean | null; similarity?: number; uploadId?: string; error?: string; at: string };
export type Scan = { id: string; status: Status; error?: string; track: Track; report?: unknown; updatedAt: string; lastRedoAt: string | null;
  source?: 'link' | 'upload'; version?: number; versionResult?: VersionResult | null };

const romeDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(d);
const longDate = (iso: string) => new Date(iso).toLocaleDateString(LOC(), { day: 'numeric', month: 'long', timeZone: 'UTC' });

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
  if (me.plan === 'admin') return T('Admin account: unlimited scans.');
  if (me.plan === 'pro') {
    return T('{used} of {allowed} tracks used this month.', { used: me.tracksUsed, allowed: me.tracksAllowed ?? 0 })
      + (me.monthResetsAt ? ' ' + T('New tracks on {date}.', { date: longDate(me.monthResetsAt) }) : '');
  }
  return me.tracksAllowed === 1 ? T('{used} of 1 free track used.', { used: me.tracksUsed })
    : T('{used} of {allowed} free tracks used.', { used: me.tracksUsed, allowed: me.tracksAllowed ?? 0 });
}

export function planText(me: Me): string {
  if (me.plan === 'admin') return T('Admin account: unlimited scans, every section unlocked.');
  if (me.plan === 'pro') return T('You’re on Pro: three tracks a month, reports that keep updating, teaser videos and the trivia spot.');
  return T('You’re on Free: one track. Buy a release report for another track, or go Pro for three a month that keep updating.');
}

const SCAN_ERRORS: Record<string, string> = {
  bad_link: 'We couldn’t find that track. Check that the link opens one track on Spotify or Deezer.',
  no_preview: 'Deezer has no 30-second preview for this track, so we can’t listen to it. Try another link to the same song, or another track.',
  ml_unavailable: 'Our audio analysis didn’t work this time. Try again in a while; it doesn’t use another track.',
  internal: 'Something went wrong on our side. Try again; it doesn’t use another track.',
  busy: 'This track is being scanned right now.',
  redo_tomorrow: 'You can redo or update this track again tomorrow.',
  too_long: 'The file is longer than 10 minutes. This didn’t use a track; try another file.',
  too_short: 'The file is shorter than 15 seconds. This didn’t use a track; try another file.',
  bad_audio: 'We couldn’t read the audio in that file. This didn’t use a track; try exporting it again as MP3 or WAV.',
  storage_unavailable: 'Uploads are coming soon. For now, paste a Spotify or Deezer link.',
  bad_file: 'Upload an MP3, WAV, FLAC or M4A file of up to 50 MB.',
  upload_limit: 'That’s 20 uploads today. Try again tomorrow.',
  upload_missing: 'The upload didn’t finish. Choose the file again.',
  title_required: 'Give the track a title.',
  not_upload: 'Only uploaded tracks can get a new version. Upload the file as a new scan instead.',
  plan_required: 'Comparing tracks comes with Pro.',
  bad_scans: 'Pick between 2 and 5 different scans.',
  not_ready: 'One of these scans isn’t finished yet. Try again when it is.',
};
export function scanErrorText(code: string | undefined, fallback?: string): string {
  return T((code && SCAN_ERRORS[code]) || fallback || SCAN_ERRORS.internal);
}

/** The upload rules of the API: extension, then a content type it accepts for it (the browser's, else the usual one). */
const AUDIO: Record<string, { types: string[]; canonical: string }> = {
  mp3: { types: ['audio/mpeg', 'audio/mp3'], canonical: 'audio/mpeg' },
  wav: { types: ['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave'], canonical: 'audio/wav' },
  flac: { types: ['audio/flac', 'audio/x-flac'], canonical: 'audio/flac' },
  m4a: { types: ['audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/aac'], canonical: 'audio/mp4' },
};
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export function checkUploadFile(name: string, type: string, size: number): { ok: true; contentType: string } | { ok: false; error: string } {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  const rule = AUDIO[ext];
  if (!rule) return { ok: false, error: T('Upload an MP3, WAV, FLAC or M4A file.') };
  if (size > MAX_UPLOAD_BYTES) return { ok: false, error: T('The file is over 50 MB. Export it as MP3 or a shorter WAV.') };
  if (size === 0) return { ok: false, error: T('That file is empty.') };
  return { ok: true, contentType: rule.types.includes(type) ? type : rule.canonical };
}
/** The duration rule, when the browser can read it: 15 s to 10 min. */
export function durationError(sec: number): string | null {
  if (!Number.isFinite(sec) || sec <= 0) return null;
  if (sec > 600) return T('The track is longer than 10 minutes. Upload a shorter file.');
  if (sec < 15) return T('The track is shorter than 15 seconds.');
  return null;
}

/** MP4 where the browser records it (Safari, recent Chrome), else WebM. */
export function pickVideoType(supported: (mime: string) => boolean): { mime: string; ext: string } | null {
  const order: [string, string][] = [['video/mp4;codecs=avc1,mp4a.40.2', 'mp4'], ['video/mp4', 'mp4'],
    ['video/webm;codecs=vp9,opus', 'webm'], ['video/webm;codecs=vp8,opus', 'webm'], ['video/webm', 'webm']];
  const hit = order.find(([m]) => supported(m));
  return hit ? { mime: hit[0], ext: hit[1] } : null;
}

/** RevenueCat offering "Artists" (Paddle app): Pro monthly/yearly, a release report, an extra track (Pro only). */
export const OFFERING_ID = 'Artists';
export type ArtistPackages<P> = { proMonthly: P | null; proAnnual: P | null; release: P | null; extra: P | null };
export function pickPackages<P extends { identifier: string }>(pkgs: P[]): ArtistPackages<P> {
  const by = (id: string) => pkgs.find(p => p.identifier === id) ?? null;
  return { proMonthly: by('$rc_monthly'), proAnnual: by('$rc_annual'), release: by('release_report'), extra: by('extra_track') };
}
/** After /login?mode=register&plan=…, the dashboard opens with ?buy=…: only the paid ids count. */
export function buyIntent(raw: string | null): 'pro' | 'release' | null {
  return raw === 'pro' || raw === 'release' ? raw : null;
}
