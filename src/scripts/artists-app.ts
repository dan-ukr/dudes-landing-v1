// artists.somedudes.xyz/app — the dashboard, fed by the MusicDude API (contract: musicdude/.superpowers/sdd/artists-web).
// The report itself is drawn by public/artists/report.js (window.Report), the same renderer as /sample.
import { createClient, isTrackLink, type ApiError } from '../lib/artistsClient';
import type { Billing } from './artists-billing';
import { canRedo, scanErrorText, usageText, planText, tracksLeft, checkUploadFile, durationError, buyIntent, type Me, type ScanItem, type Scan, type Settings } from '../lib/artistsApp';

declare const Report: {
  render(el: HTMLElement, opts: { pro?: boolean; report?: unknown }): void;
  toast(msg: string): void;
  pricing(cta: string): string;
  wirePricing(root: HTMLElement): void;
  ambassador(): string;
};
declare function loadStats(onUpdate: () => void): Promise<void>;

const POLL_MS = 3000;
const CONTACT = 'dudes.info.temp@gmail.com';
const STEPS = ['Getting the audio', 'Listening: mood, energy, brightness, tempo', 'Comparing with every analysed track',
  'Matching listeners in France, Italy and Spain', 'Finding playlists and writing your pitch'];

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const pretty = (d: string | null | undefined) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

type Fit = { index: number | null; share: number };
type Compare = {
  tracks: { scanId: string; track: { title: string; artist?: string }; source: string; fit: Record<'FR' | 'IT' | 'ES', Fit>; crowdPct: number; strongest: { cc: string; index: number } | null }[];
  bestFor: Record<'FR' | 'IT' | 'ES', string | null>;
  recommendation: { scanId: string; cc: string | null; index: number | null; reason: 'best_fit' | 'least_crowded' } | null;
};
type TeaserReport = { track: { title: string; artist?: string }; profile: { mood: string }; soundMap: { near: [number, number][]; you: [number, number] };
  teaser?: { audioUrl: string; start: number; end: number; expiresAt?: string } };
const CNAME: Record<string, string> = { FR: 'France', IT: 'Italy', ES: 'Spain' };

/** The single picker's table: fit per country (best per country marked), crowding, and the recommendation. */
export function compareHtml(r: Compare): string {
  const CC = ['FR', 'IT', 'ES'] as const, rec = r.recommendation;
  const cell = (f: Fit, best: boolean) => f.index === null ? '<span class="muted">–</span>'
    : `<span class="${f.index >= 1.2 ? 'hi' : f.index < .8 ? 'lo' : ''}">${f.index.toFixed(1)}×</span>${best ? ' <span class="small" style="color:var(--you)">best</span>' : ''}`;
  const name = (id: string) => esc(r.tracks.find(t => t.scanId === id)?.track.title ?? 'this track');
  const say = !rec ? 'Not enough data to recommend one yet.'
    : rec.reason === 'least_crowded' ? `Lead with <b>${name(rec.scanId)}</b>: not enough listeners yet to judge fit, and it has the most room around its sound.`
    : `Lead with <b>${name(rec.scanId)}</b>: the strongest fit we see, ${rec.index?.toFixed(1)}× in ${CNAME[rec.cc ?? ''] ?? 'one country'}.`;
  return `<div class="tablewrap" style="margin-top:var(--s3)"><table class="cmp"><thead><tr><th>Track</th><th>France</th><th>Italy</th><th>Spain</th><th>Crowding</th></tr></thead><tbody>
    ${r.tracks.map(t => `<tr class="${rec?.scanId === t.scanId ? 'pick' : ''}"><td><b>${esc(t.track.title)}</b> <span class="muted small">${t.source === 'upload' ? 'upload' : 'link'}</span></td>
      ${CC.map(c => `<td>${cell(t.fit[c], r.bestFor[c] === t.scanId)}</td>`).join('')}<td>${t.crowdPct}%</td></tr>`).join('')}</tbody></table></div>
    <p style="max-width:40rem;margin-top:var(--s2)">${say}</p>
    <p class="micro">Fit: how much more (or less) people in each country keep this sound than average. Crowding: lower means more room.</p>`;
}

export function start() {
  const toLogin = () => location.replace('/login?next=' + encodeURIComponent(location.pathname + location.search));
  const api = createClient({ onSignedOut: toLogin });
  if (!api.signedIn()) return toLogin();
  $('shell').hidden = false;
  document.querySelectorAll('[data-who]').forEach(el => { el.textContent = api.email() ?? ''; });
  document.querySelectorAll('[data-logout]').forEach(b => b.addEventListener('click', () => { api.signOut(); location.href = '/'; }));

  let me: Me | null = null;
  let scans: ScanItem[] = [];
  let current: Scan | null = null;
  let selected: string | null = new URLSearchParams(location.search).get('scan');
  let timer: number | undefined;
  let stepTimer: number | undefined;

  let observeRail = () => {};
  const paint = () => {
    if (!current?.report) return;
    Report.render($('report'), { pro: me?.plan !== 'free', report: current.report });
    observeRail(); wireSinglePicker(); wireTeaser();
  };

  async function loadMe() {
    me = await api.request<Me>('/artists/me');
    $('hello').textContent = scans.length ? usageText(me) : 'Your account is ready. Scan your first track below.';
    $('usage').textContent = usageText(me);
    $('planText').textContent = planText(me);
    $('adultBox').hidden = me.adultConfirmed;
    const left = tracksLeft(me);
    $('scanNote').textContent = left === Infinity ? '' : left > 0 ? `${left} ${left === 1 ? 'track' : 'tracks'} left on your plan. Scanning a track you’ve already scanned opens its report and uses nothing.` : '';
    renderPricing();
    renderRedo();
  }

  // Settings (GET/PUT /artists/me/settings). Market-watch emails only matter on Pro (and admin).
  let settings: Settings | null = null;
  async function loadSettings() {
    try { settings = await api.request<Settings>('/artists/me/settings'); } catch { settings = null; }
    const box = $('watchMailBox'), cb = $('watchMail') as HTMLInputElement;
    box.hidden = !settings || me?.plan === 'free';
    if (settings) cb.checked = settings.watchEmails;
    renderTop();
  }

  // "Include top artists" / "No top artists": one choice per account, shown on every report. A switch applies at once
  // (GET ?topArtists= for that request) and is saved with PUT so the next visit opens the same way.
  type TopMode = 'include' | 'exclude';
  type TopInfo = { mode: TopMode; cutoff: number | null; hidden: number };
  const topQuery = () => settings?.topArtists ? `?topArtists=${settings.topArtists}` : '';
  function renderTop() {
    const info = (current?.report as { topArtists?: TopInfo } | undefined)?.topArtists;
    const mode = info?.mode ?? settings?.topArtists;
    $('topRow').hidden = !mode || !current?.report;
    if (!mode) return;
    document.querySelectorAll<HTMLButtonElement>('[data-top]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.top === mode)));
    const cut = info?.cutoff;
    $('topNote').textContent = mode === 'exclude' && typeof cut === 'number'
      ? `Hiding artists with more than ${cut.toLocaleString('en-GB')} Deezer fans${info!.hidden ? ` (${info!.hidden} in this report)` : ''}.` : '';
  }
  document.querySelectorAll<HTMLButtonElement>('[data-top]').forEach(b => b.addEventListener('click', async () => {
    const want = b.dataset.top as TopMode;
    if (!settings || settings.topArtists === want) return;
    const before = settings.topArtists;
    settings = { ...settings, topArtists: want };
    document.querySelectorAll<HTMLButtonElement>('[data-top]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.top === want)));
    try {
      await Promise.all([loadScan(), saveSettings({ topArtists: want })]);
    } catch (x) {
      settings = { ...settings!, topArtists: before };
      Report.toast((x as Error).message);
      await loadScan();
    }
  }));
  async function saveSettings(patch: Partial<Settings>) {
    settings = await api.request<Settings>('/artists/me/settings', { method: 'PUT', body: patch });
    return settings;
  }
  ($('watchMail') as HTMLInputElement).addEventListener('change', async e => {
    const cb = e.target as HTMLInputElement;
    cb.disabled = true;
    try {
      await saveSettings({ watchEmails: cb.checked });
      Report.toast(cb.checked ? 'Market-watch emails on' : 'Market-watch emails off');
    } catch (x) { cb.checked = !cb.checked; Report.toast((x as Error).message); }
    cb.disabled = false;
  });

  async function loadScans() {
    scans = await api.request<ScanItem[]>('/artists/scans');
    if (!selected || !scans.some(s => s.id === selected)) selected = scans[0]?.id ?? null;
    $('scanList').innerHTML = scans.map(s => `<li style="align-items:center" class="${s.id === selected ? 'cur' : ''}"><span class="grow">
        <a class="t1" href="?scan=${encodeURIComponent(s.id)}" data-scan="${esc(s.id)}">${esc(s.track?.title || 'Track')}</a>
        <div class="t2">${esc(s.track?.artist || '')}${s.track?.artist ? '. ' : ''}${s.source === 'upload' ? `Upload${(s.version ?? 1) > 1 ? `, version ${s.version}` : ''}. ` : ''}${s.status === 'done' ? `Updated ${pretty(s.updatedAt)}.` : s.status === 'failed' ? 'Didn’t work.' : 'Scanning…'}</div></span></li>`).join('')
      || '<li><span class="grow slate">No scans yet.</span></li>';
    $('scanList').querySelectorAll<HTMLAnchorElement>('[data-scan]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault(); select(a.dataset.scan!); $('top').scrollIntoView();
    }));
    $('empty').hidden = scans.length > 0;
    $('current').hidden = scans.length === 0;
    wireSinglePicker(); // its list of finished scans
  }

  function select(id: string) {
    selected = id;
    history.replaceState(null, '', `?scan=${encodeURIComponent(id)}`);
    document.querySelectorAll('#scanList li').forEach(li => li.classList.toggle('cur', !!li.querySelector(`[data-scan="${CSS.escape(id)}"]`)));
    void loadScan(true);
  }

  function showSteps(status: string, since: string) {
    clearInterval(stepTimer);
    $('working').hidden = false;
    $('workingText').textContent = status === 'queued' ? 'In the queue. It starts in a moment; this page updates by itself.' : 'Scanning. It takes a minute or two; this page updates by itself.';
    const ol = $('steps');
    if (status === 'queued') { ol.innerHTML = ''; return; }
    ol.innerHTML = STEPS.map(t => `<li>${t}</li>`).join('');
    // The API reports queued/running/done only; the steps tick by time and the last one waits for "done".
    const t0 = Date.parse(since) || Date.now();
    const tick = () => { const n = Math.min(STEPS.length - 1, Math.floor((Date.now() - t0) / 15000)); [...ol.children].forEach((li, i) => li.classList.toggle('done', i < n)); };
    tick(); stepTimer = window.setInterval(tick, 1000);
  }

  function renderRedo() {
    const s = current, btn = $('redo') as HTMLButtonElement;
    if (!s) return;
    const busy = s.status === 'queued' || s.status === 'running';
    const ok = canRedo(s, me);
    btn.disabled = !ok;
    btn.classList.toggle('line', !ok);
    btn.textContent = busy ? 'Scanning…' : s.status === 'failed' ? 'Try again, free' : ok ? 'Redo analysis, free' : 'Redone today';
  }

  async function loadScan(fresh = false) {
    clearTimeout(timer);
    if (!selected) { $('report').innerHTML = ''; return; }
    const id = selected;
    let s: Scan;
    try { s = await api.request<Scan>(`/artists/scans/${encodeURIComponent(id)}${topQuery()}`); }
    catch (x) { if (fresh) Report.toast((x as Error).message); timer = window.setTimeout(() => loadScan(), POLL_MS * 3); return; }
    if (id !== selected) return;
    const was = !fresh && current?.id === s.id ? current.status : null;
    current = s;
    const t = s.track ?? ({} as Scan['track']);
    $('title').textContent = t.title || 'Your track';
    $('sub').textContent = [t.artist, t.year].filter(Boolean).join(', ') + (s.source === 'upload' ? '. From your uploaded file, the full track.' : '. Scanned from a link, so we had its 30-second preview.');
    $('player').innerHTML = t.deezerId ? `<iframe title="Listen on Deezer" src="https://widget.deezer.com/widget/dark/track/${encodeURIComponent(String(t.deezerId))}" allow="encrypted-media; clipboard-write" loading="lazy"></iframe>` : '';
    $('updatedLine').innerHTML = `Last updated <b>${esc(pretty(s.updatedAt))}</b>`;
    $('changed').textContent = s.lastRedoAt ? `Redone ${pretty(s.lastRedoAt)} with the newest listener data.` : 'First scan, so nothing to compare yet.';
    renderRedo();
    renderTop();
    renderVersion();
    $('failed').hidden = s.status !== 'failed';
    if (s.status === 'failed') $('failedText').textContent = scanErrorText(s.error);
    const busy = s.status === 'queued' || s.status === 'running';
    if (busy) {
      showSteps(s.status, s.updatedAt);
      // During a redo the previous report stays visible.
      if (s.report) { if (fresh) paint(); } else $('report').innerHTML = '';
      timer = window.setTimeout(() => loadScan(), POLL_MS);
      return;
    }
    clearInterval(stepTimer); $('working').hidden = true;
    if (s.status === 'done' && s.report) paint();
    else $('report').innerHTML = '';
    if (was === 'queued' || was === 'running') {
      if (s.status === 'done') Report.toast('Your report is ready');
      void loadScans().then(loadMe);
    }
  }

  // New scan (an existing MusicDude account confirms 18+ once, before its first scan)
  ($('scanForm') as HTMLFormElement).addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target as HTMLFormElement, err = $('scanErr'), btn = $('scanBtn') as HTMLButtonElement;
    const input = f.elements.namedItem('link') as HTMLInputElement, adult = $('adult') as HTMLInputElement;
    const link = input.value.trim();
    err.innerHTML = '';
    if (!isTrackLink(link)) { err.textContent = 'Paste a Spotify or Deezer link to one track (not an artist, album or playlist).'; return input.focus(); }
    if (!adultTicked(err)) return adult.focus();
    btn.disabled = true;
    try {
      await ensureAdult();
      const r = await api.request<{ id: string; status: string; existing?: boolean }>('/artists/scans', { method: 'POST', body: { link } });
      input.value = '';
      if (r.existing) Report.toast('You’ve scanned this track already. Here’s its report; nothing was used.');
      selected = r.id;
      await loadScans();
      select(r.id);
      $('top').scrollIntoView();
      void loadMe();
    } catch (x) {
      const { code, status } = x as ApiError;
      if (code === 'no_tracks_left') err.innerHTML = 'You’ve used all the tracks on your plan. <a href="#plan">See the plans</a>.';
      else if (code === 'adult_required') adultAgain(err);
      else if (status === 429) err.textContent = 'Too many scans in a minute. Wait a moment and try again.';
      else err.textContent = scanErrorText(code, (x as Error).message);
    }
    btn.disabled = false;
  });

  // 18+ (an existing MusicDude account confirms once, before its first scan or upload)
  function adultTicked(err: HTMLElement): boolean {
    if (!me || me.adultConfirmed || ($('adult') as HTMLInputElement).checked) return true;
    err.textContent = 'MusicDude for Artists is for artists aged 18 and over. Tick the box under the link field to go on.';
    return false;
  }
  async function ensureAdult() {
    if (!me || me.adultConfirmed) return;
    await api.request('/artists/me/adult', { method: 'POST', body: {} });
    me.adultConfirmed = true; $('adultBox').hidden = true;
  }
  function adultAgain(err: HTMLElement) {
    $('adultBox').hidden = false; if (me) me.adultConfirmed = false;
    err.textContent = 'Tick the box to confirm you’re 18 or older.';
  }

  // Uploads: POST /artists/uploads → PUT the file to the signed URL (with progress) → the caller uses the uploadId.
  function readDuration(file: File): Promise<number> {
    return new Promise(res => {
      const a = new Audio(), url = URL.createObjectURL(file);
      const done = (v: number) => { URL.revokeObjectURL(url); res(v); };
      a.preload = 'metadata'; a.onloadedmetadata = () => done(a.duration); a.onerror = () => done(NaN);
      setTimeout(() => done(NaN), 5000); a.src = url;
    });
  }
  async function checkFile(file: File): Promise<{ contentType: string } | { error: string }> {
    const c = checkUploadFile(file.name, file.type, file.size);
    if (!c.ok) return { error: c.error };
    const d = durationError(await readDuration(file));
    return d ? { error: d } : { contentType: c.contentType };
  }
  async function uploadFile(file: File, contentType: string, bar: HTMLElement): Promise<string> {
    const u = await api.request<{ uploadId: string; uploadUrl: string }>('/artists/uploads', { method: 'POST', body: { fileName: file.name, contentType, size: file.size } });
    bar.hidden = false; const fill = bar.querySelector('i') as HTMLElement; fill.style.width = '0';
    await new Promise<void>((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('PUT', u.uploadUrl); x.setRequestHeader('Content-Type', contentType);
      x.upload.onprogress = e => { if (e.lengthComputable) fill.style.width = `${Math.round(e.loaded / e.total * 100)}%`; };
      x.onload = () => x.status >= 200 && x.status < 300 ? resolve() : reject(new Error('The upload didn’t go through. Try again.'));
      x.onerror = () => reject(new Error('The upload stopped: check your connection and try again.'));
      x.send(file);
    });
    fill.style.width = '100%';
    return u.uploadId;
  }
  const uploadErr = (x: unknown, err: HTMLElement) => {
    const { code, status } = x as ApiError;
    if (code === 'no_tracks_left') err.innerHTML = 'You’ve used all the tracks on your plan. <a href="#plan">See the plans</a>.';
    else if (code === 'adult_required') adultAgain(err);
    else if (status === 429 && code !== 'upload_limit' && code !== 'redo_tomorrow') err.textContent = 'Too many requests in a minute. Wait a moment and try again.';
    else err.textContent = scanErrorText(code, (x as Error).message);
  };

  // New scan from a file
  let upFile: File | null = null, upType = '';
  const upForm = $('upForm') as HTMLFormElement, drop = $('drop'), fileIn = $('file') as HTMLInputElement;
  async function chooseFile(file: File | undefined) {
    const err = $('upErr'); err.textContent = ''; $('scanErr').textContent = '';
    if (!file) return;
    const c = await checkFile(file);
    if ('error' in c) { $('scanErr').textContent = c.error; return; }
    upFile = file; upType = c.contentType;
    $('upName').textContent = `${file.name}, ${(file.size / 1048576).toFixed(1)} MB`;
    const title = upForm.elements.namedItem('title') as HTMLInputElement, artist = upForm.elements.namedItem('artist') as HTMLInputElement;
    title.value = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
    if (!artist.value) artist.value = scans.find(s => s.track?.artist)?.track.artist ?? '';
    drop.hidden = true; upForm.hidden = false; ($('upBar') as HTMLElement).hidden = true; title.focus();
  }
  $('pickBtn').addEventListener('click', () => fileIn.click());
  fileIn.addEventListener('change', () => { void chooseFile(fileIn.files?.[0]); fileIn.value = ''; });
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); void chooseFile(e.dataTransfer?.files[0]); });
  $('upCancel').addEventListener('click', () => { upFile = null; upForm.hidden = true; drop.hidden = false; });
  upForm.addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('upErr'), btn = $('upBtn') as HTMLButtonElement;
    const title = (upForm.elements.namedItem('title') as HTMLInputElement).value.trim(), artist = (upForm.elements.namedItem('artist') as HTMLInputElement).value.trim();
    err.innerHTML = '';
    if (!upFile) return;
    if (!title) { err.textContent = 'Give the track a title.'; return; }
    if (!adultTicked(err)) return;
    btn.disabled = true; btn.textContent = 'Uploading…';
    try {
      await ensureAdult();
      const uploadId = await uploadFile(upFile, upType, $('upBar'));
      btn.textContent = 'Starting the scan…';
      const r = await api.request<{ id: string }>('/artists/scans', { method: 'POST', body: { uploadId, title, artist } });
      upFile = null; upForm.hidden = true; drop.hidden = false;
      selected = r.id;
      await loadScans(); select(r.id); $('top').scrollIntoView(); void loadMe();
    } catch (x) { uploadErr(x, err); }
    btn.disabled = false; btn.textContent = 'Upload and scan';
  });

  // Update version (uploads only): a new mix or master of the same song. The answer comes in scan.versionResult.
  function renderVersion() {
    const s = current; if (!s) return;
    const up = s.source === 'upload', busy = s.status === 'queued' || s.status === 'running';
    ($('versionBtn') as HTMLButtonElement).hidden = !up || busy;
    $('versionHelp').hidden = !up;
    const vr = s.versionResult, box = $('versionBox'), form = $('asNewForm') as HTMLFormElement;
    if (!vr || busy) { if (!busy) box.hidden = true; return; }
    box.hidden = false; form.hidden = true; ($('versionBar') as HTMLElement).hidden = true;
    const pct = typeof vr.similarity === 'number' ? ` (${Math.round(vr.similarity * 100)}% alike)` : '';
    if (vr.sameTrack === true) $('versionText').textContent = `New version in, ${pretty(vr.at)}: version ${s.version ?? 2}. It sounds like the same song${pct}, so the report was rebuilt from it. No track used.`;
    else if (vr.sameTrack === false) {
      const fresh = Date.now() - Date.parse(vr.at) < 20 * 3600e3; // files no scan takes are deleted after a day
      $('versionText').textContent = `The file you sent ${pretty(vr.at)} sounds like another song${pct}, so this report stayed as it was.${fresh ? ' You can scan it as a new track (uses one track from your plan).' : ''}`;
      if (fresh && vr.uploadId) { form.hidden = false; (form.elements.namedItem('title') as HTMLInputElement).value = `${s.track?.title || 'Track'} (new)`; }
    } else $('versionText').textContent = `The new file couldn’t be analysed: ${scanErrorText(vr.error)} Nothing changed.`;
  }
  $('versionBtn').addEventListener('click', () => ($('versionFile') as HTMLInputElement).click());
  ($('versionFile') as HTMLInputElement).addEventListener('change', async e => {
    const inp = e.target as HTMLInputElement, file = inp.files?.[0]; inp.value = '';
    if (!file || !current) return;
    const id = current.id, box = $('versionBox');
    box.hidden = false; ($('asNewForm') as HTMLFormElement).hidden = true;
    const c = await checkFile(file);
    if ('error' in c) { $('versionText').textContent = c.error; return; }
    $('versionText').textContent = `Uploading ${file.name}…`;
    try {
      const uploadId = await uploadFile(file, c.contentType, $('versionBar'));
      await api.request(`/artists/scans/${encodeURIComponent(id)}/version`, { method: 'POST', body: { uploadId } });
      $('versionText').textContent = 'Checking it’s the same song by its sound, then rebuilding the report…';
      if (current?.id === id) current = { ...current, status: 'queued' };
      await loadScan();
    } catch (x) { uploadErr(x, $('versionText')); }
  });
  ($('asNewForm') as HTMLFormElement).addEventListener('submit', async e => {
    e.preventDefault();
    const vr = current?.versionResult, f = e.target as HTMLFormElement, title = (f.elements.namedItem('title') as HTMLInputElement).value.trim();
    if (!vr?.uploadId || !current) return;
    if (!title) { $('versionText').textContent = 'Give the new track a title.'; return; }
    try {
      const r = await api.request<{ id: string }>('/artists/scans', { method: 'POST', body: { uploadId: vr.uploadId, title, artist: current.track?.artist ?? '' } });
      await loadScans(); select(r.id); void loadMe();
    } catch (x) { uploadErr(x, $('versionText')); }
  });

  // Single picker (Pro): choose 2–5 finished scans, POST /artists/compare, show the table.
  function wireSinglePicker() {
    const box = document.querySelector<HTMLElement>('[data-single-picker]');
    if (!box) return;
    const done = scans.filter(s => s.status === 'done');
    if (done.length < 2) { box.innerHTML = '<p class="slate">Scan at least two tracks to compare them. Demos are fine: upload each one as its own scan.</p>'; return; }
    box.innerHTML = `<div class="pickrows">${done.map(s => `<label class="check"><input type="checkbox" value="${esc(s.id)}"${s.id === current?.id ? ' checked' : ''}> <span>${esc(s.track?.title || 'Track')} <span class="muted small">${esc(s.track?.artist || '')}${s.source === 'upload' ? ', upload' : ''}</span></span></label>`).join('')}</div>
      <div><button class="btn sm" type="button" data-compare>Compare</button></div><p class="form-err" data-compare-err></p><div data-compare-out></div>`;
    box.querySelector('[data-compare]')!.addEventListener('click', async () => {
      const ids = [...box.querySelectorAll<HTMLInputElement>('input:checked')].map(i => i.value), err = box.querySelector<HTMLElement>('[data-compare-err]')!;
      err.textContent = '';
      if (ids.length < 2 || ids.length > 5) { err.textContent = 'Pick between 2 and 5 scans.'; return; }
      try {
        const r = await api.request<Compare>('/artists/compare', { method: 'POST', body: { scanIds: ids } });
        box.querySelector('[data-compare-out]')!.innerHTML = compareHtml(r);
      } catch (x) { err.textContent = scanErrorText((x as ApiError).code, (x as Error).message); }
    });
  }

  // Teaser video (Pro uploads), recorded in the browser.
  function wireTeaser() {
    const btn = document.querySelector<HTMLButtonElement>('[data-teaser-make]');
    if (!btn) return;
    const status = document.querySelector<HTMLElement>('[data-teaser-status]')!;
    btn.addEventListener('click', async () => {
      btn.disabled = true; status.textContent = 'Loading your file…';
      try {
        let rep = current?.report as TeaserReport;
        if (rep?.teaser?.expiresAt && Date.parse(rep.teaser.expiresAt) < Date.now() + 60e3) { await loadScan(); rep = current?.report as TeaserReport; } // signed URL lasts an hour
        const t = rep.teaser!;
        const { makeTeaser } = await import('./artists-teaser');
        const { blob, ext } = await makeTeaser({
          audioUrl: t.audioUrl, start: t.start, end: t.end, title: rep.track.title, artist: rep.track.artist ?? '',
          mood: rep.profile.mood, near: rep.soundMap.near, you: rep.soundMap.you,
        }, p => { status.textContent = `Recording… ${Math.round(p * 100)}%`; });
        const a = document.createElement('a'), name = `${(rep.track.title || 'teaser').replace(/[^\w\- ]+/g, '').trim() || 'teaser'}-teaser.${ext}`;
        a.href = URL.createObjectURL(blob); a.download = name; a.className = 'btn line'; a.textContent = `Download ${ext.toUpperCase()}`;
        status.textContent = ''; status.parentElement?.querySelector('a[download]')?.remove(); status.parentElement?.insertBefore(a, status.nextSibling);
        btn.textContent = 'Make it again';
      } catch (x) { status.textContent = (x as Error).message; }
      btn.disabled = false;
    });
  }

  // Redo: free, once a day per track; the API is the judge (429 redo_tomorrow, 409 busy).
  $('redo').addEventListener('click', async () => {
    if (!current) return;
    const btn = $('redo') as HTMLButtonElement;
    btn.disabled = true; btn.textContent = 'Redoing…';
    try {
      await api.request(`/artists/scans/${encodeURIComponent(current.id)}/redo`, { method: 'POST' });
      current = { ...current, status: 'queued' };
      await loadScan();
      void loadScans();
    } catch (x) {
      const code = (x as ApiError).code;
      if (code === 'redo_tomorrow') { current = { ...current, lastRedoAt: new Date().toISOString() }; }
      Report.toast(scanErrorText(code, (x as Error).message));
      renderRedo();
    }
  });

  // Plan. Payments off (API paymentsLive false): every upgrade leads to early access, launch pricing locked.
  // Payments on: RevenueCat's Web SDK (Paddle checkout overlay), prices from the offering, then /artists/me/sync.
  let billingP: Promise<Billing | null> | null = null;
  function getBilling(): Promise<Billing | null> {
    if (!me?.paymentsLive || !me.rcAppUserId) return Promise.resolve(null);
    const id = me.rcAppUserId;
    billingP ??= import('./artists-billing').then(m => m.loadBilling(id)).catch(e => { billingP = null; Report.toast((e as Error).message); return null; });
    return billingP;
  }
  const yearly = () => $('price').querySelector('[data-bill="y"]')?.getAttribute('aria-pressed') === 'true';
  async function startPurchase(what: 'pro' | 'release' | 'extra') {
    const b = await getBilling();
    if (!b) return Report.toast('Checkout isn’t available right now. Try again in a minute.');
    const k = b.packages, pkg = what === 'release' ? k.release : what === 'extra' ? k.extra : yearly() ? k.proAnnual ?? k.proMonthly : k.proMonthly;
    if (!pkg) return Report.toast('That option isn’t on sale right now.');
    try {
      if (await b.buy(pkg, me?.email) !== 'bought') return;
      Report.toast('Payment done. Updating your plan…');
      await api.request('/artists/me/sync', { method: 'POST', body: {} }).catch(() => {});
      await loadMe(); await loadScan(true); // locks follow the current plan
      Report.toast(what === 'pro' ? 'Welcome to Pro' : what === 'release' ? 'Release report added: scan a track' : 'Extra track added');
    } catch (x) { Report.toast((x as Error).message); }
  }
  function renderPricing() {
    const pr = $('price'), live = !!me?.paymentsLive && !!me.rcAppUserId;
    pr.innerHTML = Report.pricing('/login');
    Report.wirePricing(pr);
    const mine = me?.plan === 'free' ? 'free' : me ? 'pro' : null;
    pr.querySelectorAll<HTMLAnchorElement>('.tier .btn').forEach(a => {
      const id = new URL(a.href, location.href).searchParams.get('plan');
      if (id === mine) { a.textContent = 'Your plan'; a.setAttribute('aria-disabled', 'true'); a.removeAttribute('href'); a.classList.add('line'); }
      else if (id === 'free') a.remove();
      else if (live && (id === 'pro' || id === 'release')) {
        a.textContent = id === 'pro' ? 'Go Pro' : 'Buy a release report';
        a.href = '#plan'; a.addEventListener('click', e => { e.preventDefault(); void startPurchase(id); });
      }
    });
    if (!live) return;
    void getBilling().then(b => {
      if (!b) return;
      const k = b.packages, price = (p: typeof k.release) => p?.webBillingProduct.currentPrice.formattedPrice ?? null;
      const set = (sel: string, v: string | null) => { const el = pr.querySelector(sel); if (el && v) el.textContent = v; };
      set('[data-price="release"]', price(k.release));
      const pro = () => { const y = yearly() && k.proAnnual; set('[data-price="pro"]', price(y ? k.proAnnual : k.proMonthly)); set('[data-per="pro"]', y ? 'a year' : 'a month'); };
      set('[data-bill="y"]', price(k.proAnnual) && `Yearly, ${price(k.proAnnual)}`);
      pro(); pr.querySelectorAll('[data-bill]').forEach(x => x.addEventListener('click', pro)); // after wirePricing's own handler
      const extras: string[] = [];
      if (me?.plan === 'pro' && k.extra) extras.push(`<p>Need one more track this month? <button class="btn sm line" type="button" data-buy-extra>Extra track, ${esc(price(k.extra))}</button></p>`);
      if (me?.plan === 'pro') extras.push('<p><a class="textlink" data-manage target="_blank" rel="noopener" hidden>Manage subscription</a></p>');
      if (extras.length) pr.insertAdjacentHTML('beforeend', `<div style="display:grid;gap:12px;margin-top:var(--s3)">${extras.join('')}</div>`);
      pr.querySelector('[data-buy-extra]')?.addEventListener('click', () => void startPurchase('extra'));
      const manage = pr.querySelector<HTMLAnchorElement>('[data-manage]');
      if (manage) void b.managementUrl().then(u => { if (u) { manage.href = u; manage.hidden = false; } });
    });
  }

  // Ambassador: the request goes by email for now (reviewed by hand anyway).
  $('amb').innerHTML = Report.ambassador();
  ($('ambForm') as HTMLFormElement).addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target as HTMLFormElement, err = $('ambErr');
    const post = (f.elements.namedItem('post') as HTMLInputElement).value.trim(), ad = f.elements.namedItem('ad') as HTMLInputElement;
    err.textContent = '';
    if (!/^https?:\/\/\S+\.\S+/.test(post)) { err.textContent = 'Paste the link to your post.'; return; }
    if (!ad.checked) { err.textContent = 'Your post needs a paid-partnership or #ad label.'; return; }
    const body = `Hi! I'd like to be a MusicDude for Artists Ambassador.\n\nMy post: ${post}\nMy account: ${api.email() ?? ''}\nThe post is labelled as a paid partnership or #ad.`;
    location.href = `mailto:${CONTACT}?subject=${encodeURIComponent('Ambassador request')}&body=${encodeURIComponent(body)}`;
    Report.toast('Your email app opens with the request. Send it and we’ll review it by hand.');
  });

  // Rail: sliding indicator follows the section in view.
  const nav = $('nav'), ind = nav.querySelector<HTMLElement>('.bar-ind')!, links = [...nav.querySelectorAll<HTMLAnchorElement>('a')];
  const target = (a: HTMLAnchorElement) => document.querySelector(a.getAttribute('href')!);
  function activate(a: HTMLAnchorElement) {
    links.forEach(l => l.classList.toggle('on', l === a));
    ind.style.top = a.offsetTop + 'px'; ind.style.height = a.offsetHeight + 'px';
  }
  // The report itself belongs to "Report"; sections move when it renders, so they are observed again after each paint.
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const a = e.target.id === 'report' ? links[0] : links.find(l => target(l) === e.target);
    if (a) activate(a);
  }), { rootMargin: '-20% 0px -70% 0px' });
  observeRail = () => { io.disconnect(); [$('report'), ...links.map(target)].forEach(t => t && io.observe(t)); };
  observeRail();
  activate(links[0]);

  (async () => {
    try {
      await loadScans();
      await loadMe();
      await loadSettings();
      await loadScan(true);
      // Arrived from a pricing button (/login?mode=register&plan=…): open the checkout, or say payments open soon.
      const intent = buyIntent(new URLSearchParams(location.search).get('buy'));
      if (intent) {
        const u = new URL(location.href); u.searchParams.delete('buy'); history.replaceState(null, '', u);
        $('plan').scrollIntoView();
        const m = me as Me | null; // set by loadMe above (TypeScript can't see that)
        if (m?.paymentsLive && m.rcAppUserId) void startPurchase(intent);
        else Report.toast('Payments open soon. Join early access below to lock the launch price.');
      }
    } catch (x) {
      if ((x as ApiError).status !== 401) $('hello').textContent = `${(x as Error).message} Reload the page to try again.`;
    }
    // Live counters feed a line in the trivia section; repaint once if they arrive.
    void loadStats(() => { if (current?.status === 'done') paint(); });
  })();
}
