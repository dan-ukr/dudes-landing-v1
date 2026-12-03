import { describe, it, expect } from 'vitest';
import { canRedo, tracksLeft, usageText, scanErrorText, checkUploadFile, durationError, pickVideoType, pickPackages, buyIntent, type Me } from './artistsApp';

const me = (o: Partial<Me> = {}): Me => ({ email: 'a@b.c', plan: 'free', tracksUsed: 0, tracksAllowed: 1, monthResetsAt: null,
  redoLeftToday: 1, adultConfirmed: true, paymentsLive: false, ...o });

describe('canRedo', () => {
  const now = new Date('2026-12-03T12:00:00Z');
  it('allows a done scan never redone, or redone on an earlier Rome day', () => {
    expect(canRedo({ status: 'done', lastRedoAt: null }, me(), now)).toBe(true);
    expect(canRedo({ status: 'done', lastRedoAt: '2026-12-02T12:00:00Z' }, me(), now)).toBe(true);
  });
  it('refuses a second redo the same Rome day (Rome is UTC+1: 23:30 UTC on the 2nd is already the 3rd)', () => {
    expect(canRedo({ status: 'done', lastRedoAt: '2026-12-03T08:00:00Z' }, me(), now)).toBe(false);
    expect(canRedo({ status: 'done', lastRedoAt: '2026-12-02T23:30:00Z' }, me(), now)).toBe(false);
  });
  it('always allows a failed scan and an admin; never a running one', () => {
    expect(canRedo({ status: 'failed', lastRedoAt: '2026-12-03T08:00:00Z' }, me(), now)).toBe(true);
    expect(canRedo({ status: 'done', lastRedoAt: '2026-12-03T08:00:00Z' }, me({ redoLeftToday: null }), now)).toBe(true);
    expect(canRedo({ status: 'running', lastRedoAt: null }, me(), now)).toBe(false);
  });
});

describe('plan wording', () => {
  it('counts tracks per plan', () => {
    expect(tracksLeft(me())).toBe(1);
    expect(tracksLeft(me({ tracksUsed: 1 }))).toBe(0);
    expect(tracksLeft(me({ plan: 'admin', tracksAllowed: null, tracksUsed: 40 }))).toBe(Infinity);
    expect(usageText(me({ tracksUsed: 1 }))).toBe('1 of 1 free track used.');
    expect(usageText(me({ plan: 'pro', tracksAllowed: 3, tracksUsed: 2, monthResetsAt: '2027-01-01T00:00:00Z' }))).toBe('2 of 3 tracks used this month. New tracks on 1 January.');
    expect(usageText(me({ plan: 'admin', tracksAllowed: null }))).toBe('Admin account: unlimited scans.');
  });
  it('explains API error codes, with a fallback', () => {
    expect(scanErrorText('no_preview')).toMatch(/no 30-second preview/);
    expect(scanErrorText('weird', 'fallback')).toBe('fallback');
    expect(scanErrorText(undefined)).toMatch(/our side/);
  });
});

describe('uploads', () => {
  it('accepts the four formats and sends a type the API allows', () => {
    expect(checkUploadFile('Demo.MP3', 'audio/mpeg', 5e6)).toEqual({ ok: true, contentType: 'audio/mpeg' });
    expect(checkUploadFile('mix.wav', 'audio/x-wav', 5e6)).toEqual({ ok: true, contentType: 'audio/x-wav' });
    expect(checkUploadFile('take.flac', '', 5e6)).toEqual({ ok: true, contentType: 'audio/flac' });       // no type from the browser
    expect(checkUploadFile('song.m4a', 'video/mp4', 5e6)).toEqual({ ok: true, contentType: 'audio/mp4' }); // a type the API would refuse
  });
  it('refuses other files, empty ones and anything over 50 MB', () => {
    expect(checkUploadFile('song.ogg', 'audio/ogg', 5e6).ok).toBe(false);
    expect(checkUploadFile('song.mp3', 'audio/mpeg', 50 * 1024 * 1024 + 1).ok).toBe(false);
    expect(checkUploadFile('song.mp3', 'audio/mpeg', 0).ok).toBe(false);
  });
  it('checks the duration only when the browser could read it', () => {
    expect(durationError(601)).toMatch(/10 minutes/);
    expect(durationError(10)).toMatch(/15 seconds/);
    expect(durationError(200)).toBeNull();
    expect(durationError(NaN)).toBeNull();
  });
});

describe('pickVideoType', () => {
  it('prefers MP4, falls back to WebM, or nothing', () => {
    expect(pickVideoType(m => m.startsWith('video/mp4'))).toEqual({ mime: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' });
    expect(pickVideoType(m => m === 'video/webm')).toEqual({ mime: 'video/webm', ext: 'webm' });
    expect(pickVideoType(() => false)).toBeNull();
  });
});

describe('checkout packages', () => {
  it('finds the four packages of the Artists offering by id', () => {
    const p = (identifier: string) => ({ identifier });
    const r = pickPackages([p('$rc_annual'), p('extra_track'), p('$rc_monthly'), p('release_report'), p('other')]);
    expect(r.proMonthly?.identifier).toBe('$rc_monthly');
    expect(r.proAnnual?.identifier).toBe('$rc_annual');
    expect(r.release?.identifier).toBe('release_report');
    expect(r.extra?.identifier).toBe('extra_track');
    expect(pickPackages([p('$rc_monthly')]).release).toBeNull();
  });
  it('only paid plans open a checkout from ?buy=', () => {
    expect(buyIntent('pro')).toBe('pro');
    expect(buyIntent('release')).toBe('release');
    expect(buyIntent('free')).toBeNull();
    expect(buyIntent(null)).toBeNull();
  });
});
