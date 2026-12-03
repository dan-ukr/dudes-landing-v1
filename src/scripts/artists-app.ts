// artists.somedudes.xyz/app — the dashboard, fed by the MusicDude API (contract: musicdude/.superpowers/sdd/artists-web).
// The report itself is drawn by public/artists/report.js (window.Report), the same renderer as /sample.
import { createClient, isTrackLink, type ApiError } from '../lib/artistsClient';
import { canRedo, scanErrorText, usageText, planText, tracksLeft, type Me, type ScanItem, type Scan, type Settings } from '../lib/artistsApp';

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
  const paint = () => { if (current?.report) { Report.render($('report'), { pro: me?.plan !== 'free', report: current.report }); observeRail(); } };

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
        <div class="t2">${esc(s.track?.artist || '')}${s.track?.artist ? '. ' : ''}${s.status === 'done' ? `Updated ${pretty(s.updatedAt)}.` : s.status === 'failed' ? 'Didn’t work.' : 'Scanning…'}</div></span></li>`).join('')
      || '<li><span class="grow slate">No scans yet.</span></li>';
    $('scanList').querySelectorAll<HTMLAnchorElement>('[data-scan]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault(); select(a.dataset.scan!); $('top').scrollIntoView();
    }));
    $('empty').hidden = scans.length > 0;
    $('current').hidden = scans.length === 0;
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
    if (me && !me.adultConfirmed && !adult.checked) { err.textContent = 'MusicDude for Artists is for artists aged 18 and over. Tick the box to go on.'; return adult.focus(); }
    btn.disabled = true;
    try {
      if (me && !me.adultConfirmed) { await api.request('/artists/me/adult', { method: 'POST', body: {} }); me.adultConfirmed = true; $('adultBox').hidden = true; }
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
      else if (code === 'adult_required') { $('adultBox').hidden = false; if (me) me.adultConfirmed = false; err.textContent = 'Tick the box to confirm you’re 18 or older.'; }
      else if (status === 429) err.textContent = 'Too many scans in a minute. Wait a moment and try again.';
      else err.textContent = scanErrorText(code, (x as Error).message);
    }
    btn.disabled = false;
  });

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

  // Plan: while payments are off (API paymentsLive false) every upgrade leads to early access, launch pricing locked.
  // There is no checkout yet, so the buttons lead there in either case until Paddle is wired in.
  function renderPricing() {
    const pr = $('price');
    pr.innerHTML = Report.pricing('/login');
    Report.wirePricing(pr);
    const mine = me?.plan === 'free' ? 'free' : me ? 'pro' : null;
    pr.querySelectorAll<HTMLAnchorElement>('.tier .btn').forEach(a => {
      const id = new URL(a.href, location.href).searchParams.get('plan');
      if (id === mine) { a.textContent = 'Your plan'; a.setAttribute('aria-disabled', 'true'); a.removeAttribute('href'); a.classList.add('line'); }
      else if (id === 'free') a.remove();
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
    } catch (x) {
      if ((x as ApiError).status !== 401) $('hello').textContent = `${(x as Error).message} Reload the page to try again.`;
    }
    // Live counters feed a line in the trivia section; repaint once if they arrive.
    void loadStats(() => { if (current?.status === 'done') paint(); });
  })();
}
