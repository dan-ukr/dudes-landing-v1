import { describe, it, expect } from 'vitest';
import { canRedo, tracksLeft, usageText, scanErrorText, type Me } from './artistsApp';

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
