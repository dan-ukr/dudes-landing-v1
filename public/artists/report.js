// @ts-nocheck  (plain browser script with globals from data.js; not part of the TS build)
/* Renders a report — shared by / (preview), /sample (the sample in data.js) and /app (a real report from the API,
 * same shape: see musicdude/.superpowers/sdd/artists-web/stage2-contract.md). render(el, { report }) switches the
 * data; without `report` it draws the sample. */
(function () {
  let S = SAMPLE, MAP = SOUND_MAP, MIN = MIN_PEOPLE, real = false; // real = a customer's report, not the sample
  const CC = ['FR', 'IT', 'ES'];
  const CNAME = { FR: 'France', IT: 'Italy', ES: 'Spain' };
  const fmt = n => n.toLocaleString('en-GB');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pretty = d => new Date(d + (d.length === 10 ? 'T12:00:00Z' : '')).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const fmtK = n => (n / 1000).toFixed(1) + 'k'; // 39804 -> "39.8k"
  const ph = t => `<span class="ph" title="Illustrative, not measured for this track">${t || 'example'}</span>`;
  const LOGO = '/artists/logo.png';
  const totalLib = () => CC.reduce((a, c) => a + B().libraries[c], 0);
  const analysed = () => real ? B().analysedTracks : stats.tracksAnalysed;
  // A real report sends { locked: 'paid' | 'upload' | 'pro' | 'soon' } for a section it can't fill (paid = the Free plan:
  // only the sound profile, a market summary and the sound card); the section is still drawn, greyed, with the sample's
  // illustration underneath (as the approved dashboard does for link scans).
  const lockOf = k => S[k] && S[k].locked;
  const orSample = k => lockOf(k) ? SAMPLE[k] : S[k];
  const paid = (...ks) => ks.some(k => lockOf(k) === 'paid') ? 'paid' : false;
  const B = () => (S.base && S.base.libraries ? S.base : SAMPLE.base); // catalogue-wide counts; a summary may leave them out
  const LOCK_TEXT = { paid: 'Unlock with a Release report (€12) or Pro', upload: 'Upload the file to unlock', pro: 'Comes with Pro', soon: 'Coming soon' };
  const tempoWord = pct => pct < 35 ? 'laid-back' : pct > 65 ? 'driving' : 'mid-tempo';
  const x1 = v => typeof v === 'number' ? v.toFixed(1) + '×' : '–';

  /* A report section: title column + content column. locked: true / 'paid' | 'upload' | 'pro' | 'soon'. */
  function sec(id, title, lead, meta, body, locked) {
    const lock = locked === true ? LOCK_TEXT.upload : LOCK_TEXT[locked];
    return `<section class="rs${locked ? ' locked' : ''}" id="${id}"><div class="rs-side"><h3>${title}</h3>${lead ? `<p>${lead}</p>` : ''}
      ${meta ? `<div class="rs-meta">${meta}</div>` : ''}${locked ? `<p class="lock">${lock}</p>` : ''}${locked === 'paid' ? '<div><a class="btn sm" href="#plan">See plans</a></div>' : ''}</div>
      <div class="rs-body"${locked ? ' aria-disabled="true"' : ''}>${body}</div></section>`;
  }
  const thin = (where, extra) => `<div class="thin"><strong>Not enough listeners yet in ${where}.</strong>
    This grows as MusicDude grows. We show a group once it has at least ${MIN} people${extra ? '. ' + extra : '.'}</div>`;
  const tabs = (id, items, sel) => `<div class="tabs" role="tablist" data-tabs="${id}">${items.map(([k, l]) =>
    `<button role="tab" aria-selected="${k === sel}" data-k="${k}">${l}</button>`).join('')}<span class="ink"></span></div>`;
  const bar = (label, share, shown, scale = 1) => `<div class="bar"><span class="t">${esc(label)}</span><span class="track"><i style="width:${Math.min(100, share * scale)}%"></i></span><span class="v">${shown}</span></div>`;

  /* ── Sound map (real: PCA of the audio vectors) ── */
  function soundMap({ annotate = false, ripple = false, W = 600, H = 400 } = {}) {
    const M = MAP, P = 12, [ux, uy] = M.you, marks = (M.labels || []).filter(([i]) => M.near[i]);
    const x = v => P + v * (W - 2 * P), y = v => P + v * (H - 2 * P);
    const d = ([a, b]) => Math.hypot(a - ux, b - uy);
    const dot = (p, r, fill, op) => `<circle cx="${x(p[0]).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="${r}" fill="${fill}"${op ? ` fill-opacity="${op}"` : ''}${ripple ? ` style="animation-delay:${(d(p) * 1.6).toFixed(2)}s"` : ''}/>`;
    let s = M.tracks.map(p => dot(p, 2.2, '#2D3A50')).join('') + M.near.map(p => dot(p, 2.6, '#59C7FF', .65)).join('');
    const yx = x(ux), yy = y(uy);
    s += `<circle cx="${yx}" cy="${yy}" r="12" fill="none" stroke="#F2C46D" stroke-width="1.5"${ripple ? ' class="me" style="animation-delay:0s"' : ''}/><circle cx="${yx}" cy="${yy}" r="5" fill="#F2C46D"/>`;
    if (annotate) {
      const lx = Math.min(yx + 150, W - 140);
      marks.forEach(([i, name], k) => {
        const p = M.near[i], px = x(p[0]), py = y(p[1]), ly = Math.max(16, Math.min(H - 110, yy - 120)) + k * 30;
        s += `<line x1="${px}" y1="${py}" x2="${lx - 6}" y2="${ly - 4}" stroke="#7F91AE" stroke-width=".75"/><circle cx="${px}" cy="${py}" r="3.2" fill="#59C7FF"/>
          <text x="${lx}" y="${ly}" fill="#A6B4CB" font-size="13" font-family="Inter, sans-serif" paint-order="stroke" stroke="#080B12" stroke-width="4">${esc(name)}</text>`;
      });
      s += `<text x="${yx}" y="${yy + 34}" fill="#F2C46D" font-size="14" font-weight="600" text-anchor="middle" font-family="Inter, sans-serif" paint-order="stroke" stroke="#080B12" stroke-width="5">Your track</text>`;
    }
    return `<svg class="chart${ripple ? ' ripple' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sound map: your track sits in a dense cluster of similar-sounding tracks${marks.length ? ', next to ' + esc(marks.map(m => m[1]).join(', ').replace(/, ([^,]*)$/, ' and $1')) : ''}">${s}</svg>`;
  }
  const mapLegend = `<div class="legend"><span><i style="background:#F2C46D"></i>Your track</span><span><i style="background:#59C7FF"></i>Its 300 closest sound-alikes</span><span><i style="background:#2D3A50"></i>A sample of everything else</span></div>`;

  /* ── Core ── */
  function profile() {
    const p = S.profile, era = (p.era && p.era.split && p.era.split[0]) || null;
    const energyNote = { High: 'a full, driving mix', Medium: 'a balanced mix', Low: 'a sparse, gentle mix' }[p.energy] || '';
    const tempoNote = p.tempoPct < 35 ? `laid-back; faster than only ${p.tempoPct}%` : `${tempoWord(p.tempoPct)}; faster than ${p.tempoPct}%`;
    const figs = [['Mood', esc(p.mood), esc(p.moodNote || '')], ['Energy', esc(p.energy), energyNote], ['Brightness', p.brightness.toFixed(2), `brighter than ${p.brightnessPct}% of tracks`],
      ['Tempo', `${p.bpm} BPM`, tempoNote], ['Era feel', era ? esc(era[0]) : '–', era ? `${era[1]}% of its closest sound-alikes are from the ${esc(era[0])}` : 'not enough dated sound-alikes'],
      ['Key', p.key ? esc(p.key) : '–', p.key ? 'from the preview' : 'not clear in the preview']];
    return sec('sec-profile', 'Sound profile', 'Read from the audio itself, not from tags or playlists.', `Compared with ${fmtK(analysed())} analysed tracks. Free.`,
      `<dl class="figs">${figs.map(([l, v, n]) => `<div class="fig"><dt>${l}</dt><dd class="num">${v}</dd><small>${n}</small></div>`).join('')}</dl>
       ${p.tags.length ? `<div><p class="small slate" style="margin-bottom:12px">How its closest sound-alikes are tagged</p>
         <div class="bars">${p.tags.map(([t, n]) => bar(t, n / p.neighbours * 100, Math.round(n / p.neighbours * 100) + '%', 4)).join('')}</div></div>` : ''}`);
  }
  function market(opts = {}) {
    // On Free the API sends a summary: crowding and fit, no closest list and no lanes.
    const m = S.market, full = !!(m.closest && m.lanes);
    const lanes = (m.lanes || []).map(([g, , , i]) => {
      const w = Math.min(Math.abs(i - 1) * 50, 50);
      return `<div class="lane"><span>${esc(g)}</span><span class="axis"><i class="${i >= 1 ? 'open' : 'crowd'}" style="width:${w}%"></i></span><span class="v">${i.toFixed(2)}×</span></div>`;
    }).join('');
    const expected = (m.expectedPct ?? 5).toFixed(1);
    const crowd = `<div class="fig"><dt>Crowding</dt><dd>Busier than ${m.crowdPct}%</dd>
         <small>Many tracks already sound like yours. Stand out with the story and the visuals.</small></div>`;
    return sec('sec-market', 'Market position', 'Where your track sits, how busy that spot is, and how it fits what people in France, Italy and Spain keep.',
      `${fmtK(analysed())} tracks; libraries of ${totalLib()} people in FR, IT and ES. Summary free, details in the full report.`,
      `${opts.summary ? '<p class="slate">Your track on the sound map is at the top of this page.</p>' : `<div>${soundMap({ annotate: true })}${mapLegend}</div>`}
       <div class="fitrow">${(m.fit || []).map(f => `<div><div class="x${f.index === null || f.index < .8 ? ' lo' : ''}">${x1(f.index)}</div><div class="c">${CNAME[f.cc]}</div>
         <p>${f.index === null ? `Not enough listeners yet: ${f.of} people, we need ${MIN}.` : `${f.share}% of their tracks sound like yours, against ${expected}% expected. ${f.of} people.`}</p></div>`).join('')}</div>
       ${opts.summary ? '' : full ? `<div><h4 style="margin-bottom:12px">Closest by sound</h4><ul class="rows">${m.closest.slice(0, 6).map(([a, t, s]) =>
         `<li><span class="grow"><span class="t1">${esc(a)}</span> <span class="t2">${esc(t)}</span></span><span class="end">${Math.round(s * 100)}% alike</span></li>`).join('')}</ul></div>
       <div class="figs" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)">${crowd}
         <div class="fig"><dt>Open and crowded lanes nearby</dt><small style="margin:4px 0 12px">Right of the line: listeners keep more of it than exists.</small><div class="lanes">${lanes}</div></div></div>`
       : `${typeof m.crowdPct === 'number' ? `<div class="figs" style="grid-template-columns:minmax(0,1fr)">${crowd}</div>` : ''}
       <p class="slate" style="max-width:40rem">The tracks closest to yours and the open lanes nearby come with a Release report or Pro. <a href="#plan">See plans</a></p>`}`);
  }

  function countryPane(cc) {
    const c = orSample('countries')[cc];
    if (c.segment < MIN || !c.artists.length) return thin(c.name);
    return `<div class="pane"><div class="bars">${c.artists.map(([a, n]) => bar(a, n / c.segment * 100, Math.round(n / c.segment * 100) + '%', 3)).join('')}</div>
      <p class="micro" style="margin-top:12px">Share of the ${c.segment} people in ${c.name} who keep your sound and play each artist. Artists with fewer than 3 are left out.</p></div>`;
  }
  function soundsLike() {
    const ints = [...new Set(CC.flatMap(cc => orSample('countries')[cc].artists.slice(0, 5).map(a => a[0])))];
    return sec('sec-artists', 'Sounds-like artists, by country', 'Artists with your sound that people in each country already play. Use them as ad interests and as your pitch list.',
      `France ${orSample('countries').FR.segment}, Italy ${orSample('countries').IT.segment}, Spain ${orSample('countries').ES.segment} people.`,
      `${tabs('artists', CC.map(c => [c, CNAME[c]]), 'FR')}<div data-pane="artists">${countryPane('FR')}</div>
       <div class="figs" style="grid-template-columns:1fr 1fr"><div class="fig"><dt>Ad interests</dt><dd style="font:400 1rem/1.6 var(--body)">${ints.map(esc).join(', ')}</dd></div>
         <div class="fig"><dt>Peers to pitch alongside</dt><dd style="font:400 1rem/1.6 var(--body)">${orSample('peers').map(esc).join(', ')}</dd><small>Closest by sound and nearer your size.</small></div></div>`, paid('countries', 'peers'));
  }
  function idols() {
    const diff = r => {
      const t = S.profile.bpm - r.bpm, b = -r.dBright;
      const tempo = Math.abs(t) < 3 ? 'same tempo' : `${Math.abs(t)} BPM ${t > 0 ? 'faster' : 'slower'}`;
      const bright = Math.abs(b) < .05 ? 'just as bright' : b > 0 ? 'brighter' : 'darker';
      const mood = !r.mood ? '' : r.mood === S.profile.mood ? `, same ${esc(r.mood.toLowerCase())} mood` : `; theirs is ${esc(r.mood.toLowerCase())}`;
      return `Yours is ${tempo}, ${bright}${mood}.`;
    };
    const refs = orSample('idols').refs;
    return sec('sec-idols', 'Sound like your idols?', real ? 'The best-known tracks closest to yours. We say how close you are and what differs.' : 'Add up to 3 reference tracks. We say how close you are and what differs.', 'Closeness, tempo and brightness from the audio.',
      `${refs.length ? `<ul class="rows">${refs.map(r => `<li style="align-items:center"><span class="grow"><span class="t1">${esc(r.artist)}</span> <span class="t2">${esc(r.title)}</span>
        <div class="small slate">${diff(r)}</div></span><span style="font:700 1.75rem/1 var(--display)" class="num">${Math.round(r.sim * 100)}%</span></li>`).join('')}</ul>` : '<p class="slate">No well-known track is close enough to compare yet.</p>'}
       <div><button class="textlink" data-toast="${real ? 'Picking your own reference tracks comes soon.' : 'Not in the sample. Available at launch.'}">Change reference tracks</button></div>`, paid('idols'));
  }

  /* ── Actions ── */
  const linkScan = () => S.track.source === 'link';
  // Real mix check (an upload): { lufs, truePeak, lra, plr, centroidHz, platforms, loudness|null, brightness|null }.
  function mixReal(m) {
    const sp = (m.platforms || []).find(p => p.name === 'Spotify'), L = m.loudness, Br = m.brightness;
    const tp = m.truePeak > -1 ? 'above −1 dBTP: it may clip after encoding' : 'enough headroom for encoding';
    const say = !sp ? '' : sp.turnDown > 0
      ? `Spotify will turn you down by about <b class="num">${sp.turnDown.toFixed(1)} dB</b>.${L && L.pct >= 50 ? ' You’re already louder than most tracks that sound like yours, so no need to push the master harder.' : ''}`
      : 'Spotify won’t turn you down: you’re at or under its −14 LUFS target.';
    return sec('sec-mix', 'Mix check', 'Loudness, dynamics and brightness against the tracks that sound like yours.', 'Measured on your uploaded file.',
      `<dl class="figs">
        <div class="fig"><dt>Loudness</dt><dd class="num">${m.lufs.toFixed(1)} LUFS</dd><small>${L ? `louder than ${L.pct}% of ${L.n} sound-alikes (first 12 s)` : 'integrated, the whole song'}</small></div>
        <div class="fig"><dt>True peak</dt><dd class="num">${m.truePeak.toFixed(1)} dBTP</dd><small>${tp}</small></div>
        <div class="fig"><dt>Dynamics</dt><dd class="num">${m.lra.toFixed(1)} LU</dd><small>loudness range${m.lra < 5 ? ', quite squashed' : ''}; peak to loudness ${m.plr.toFixed(1)} dB</small></div>
        <div class="fig"><dt>Brightness</dt><dd class="num">${(m.centroidHz / 1000).toFixed(1)} kHz</dd><small>${Br ? `brighter than ${Br.pct}% of ${Br.n} sound-alikes` : 'spectral centre of the whole song'}</small></div></dl>
       ${say ? `<p style="max-width:38rem">${say}</p>` : ''}
       <ul class="rows">${(m.platforms || []).map(p => `<li><span class="grow">${esc(p.name)}</span><span class="end">plays at ${p.target} LUFS, ${p.turnDown > 0 ? `turns you down ${p.turnDown.toFixed(1)} dB` : 'no change'}</span></li>`).join('')}</ul>
       ${L && Br ? '' : `<p class="micro">We compare with your sound-alikes once at least ${MIN} of them have the measure.</p>`}`);
  }
  function mix() {
    if (real && S.mix && S.mix.real && typeof S.mix.lufs === 'number') return mixReal(S.mix);
    const m = orSample('mix'), sp = m.targets[0];
    return sec('sec-mix', 'Mix check', 'Loudness, dynamics and brightness against the tracks that sound like yours.', `Needs an uploaded file. ${ph()}`,
      `<dl class="figs">
        <div class="fig"><dt>Loudness</dt><dd class="num">${m.lufs} LUFS</dd><small>sound-alikes: ${m.alikeLufs} LUFS</small></div>
        <div class="fig"><dt>Dynamics</dt><dd class="num">${m.plr} dB</dd><small>sound-alikes: ${m.alikePlr} dB; you have more room to breathe</small></div>
        <div class="fig"><dt>Brightness</dt><dd class="num">${m.centroid} kHz</dd><small>sound-alikes: ${m.alikeCentroid} kHz; a touch darker</small></div></dl>
       <p style="max-width:38rem">Spotify will turn you down by about <b class="num">${Math.round(sp[1] - m.lufs) * -1} dB</b>, and your sound-alikes by more, so you won't sound quieter next to them. No need to push the master harder.</p>
       <ul class="rows">${m.targets.map(([n, t]) => `<li><span class="grow">${n}</span><span class="end">plays at ${t} LUFS, turns you down ${(m.lufs - t).toFixed(1)} dB</span></li>`).join('')}</ul>`, lockOf('mix') || linkScan());
  }
  function waveSvg() {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const h = orSample('hook'), D = lockOf('hook') ? SAMPLE.durationSec : S.durationSec, W = 860, H = 140, bw = W / D;
    const env = t => t < 10 ? .3 : t < 38 ? .5 : t < 55 ? .8 : t < 72 ? .55 : t < 91 ? .95 : t < 110 ? .45 : t < 128 ? .55 : t < 146 ? .9 : .6 - (t - 146) / 26 * .4;
    let s = '';
    for (let t = 0; t < D; t++) {
      const a = Math.max(.06, env(t) * (.7 + rnd() * .3)), bh = a * (H - 30);
      const inHook = t >= h.start && t < h.end;
      s += `<rect x="${(t * bw).toFixed(1)}" y="${((H - 30 - bh) / 2).toFixed(1)}" width="${(bw * .62).toFixed(1)}" height="${bh.toFixed(1)}" rx="1" fill="${inHook ? '#F2C46D' : '#3A4A63'}"/>`;
    }
    h.alt.forEach(([a, b]) => s += `<line x1="${a * bw}" x2="${b * bw}" y1="${H - 22}" y2="${H - 22}" stroke="#7F91AE" stroke-width="2"/>`);
    s += `<line x1="${h.start * bw}" x2="${h.end * bw}" y1="${H - 22}" y2="${H - 22}" stroke="#F2C46D" stroke-width="2"/>`;
    for (let t = 0; t <= D; t += 30) s += `<text x="${t * bw}" y="${H - 4}" fill="#7F91AE" font-size="12" font-family="Inter">${mmss(t)}</text>`;
    return `<svg class="wave" viewBox="0 0 ${W} ${H}" role="img" aria-label="Waveform with the hook from ${mmss(h.start)} to ${mmss(h.end)} highlighted">${s}</svg>`;
  }
  // Real hook finder (an upload): { start, end, durationSec, waveform[400], curve[400] }.
  const mmssR = v => mmss(Math.round(v));
  function hookSvg(h) {
    const W = 860, H = 140, wf = h.waveform || [], n = wf.length || 1, bw = W / n, D = h.durationSec || S.durationSec;
    let s = '';
    wf.forEach((v, i) => {
      const t = (i + .5) / n * D, bh = Math.max(.04, v) * (H - 30), inHook = t >= h.start && t < h.end;
      s += `<rect x="${(i * bw).toFixed(1)}" y="${((H - 30 - bh) / 2).toFixed(1)}" width="${Math.max(1, bw * .62).toFixed(1)}" height="${bh.toFixed(1)}" rx="1" fill="${inHook ? '#F2C46D' : '#3A4A63'}"/>`;
    });
    if ((h.curve || []).length) s += `<polyline fill="none" stroke="#59C7FF" stroke-opacity=".7" stroke-width="1.5" points="${h.curve.map((v, i) => `${(i * W / (h.curve.length - 1 || 1)).toFixed(1)},${((1 - v) * (H - 34) + 2).toFixed(1)}`).join(' ')}"/>`;
    s += `<line x1="${h.start / D * W}" x2="${h.end / D * W}" y1="${H - 22}" y2="${H - 22}" stroke="#F2C46D" stroke-width="2"/>`;
    const step = D > 300 ? 60 : 30;
    for (let t = 0; t <= D; t += step) s += `<text x="${t / D * W}" y="${H - 4}" fill="#7F91AE" font-size="12" font-family="Inter">${mmss(t)}</text>`;
    return `<svg class="wave" viewBox="0 0 ${W} ${H}" role="img" aria-label="Waveform with the hook from ${mmssR(h.start)} to ${mmssR(h.end)} highlighted; the blue line is the hook score">${s}</svg>`;
  }
  function hook() {
    if (real && S.hook && S.hook.real && S.hook.waveform) {
      const h = S.hook;
      return sec('sec-hook', 'Hook finder', 'The most distinctive 15–30 seconds of your track, ready for TikTok and Reels.', 'From your uploaded file, the whole song.',
        `<div><div class="stamp">${mmssR(h.start)}–${mmssR(h.end)}</div><p class="slate" style="margin-top:8px;max-width:36rem">The part that scores highest: loud, full, and the one that comes back most in the song.</p></div>
         ${hookSvg(h)}
         <p class="small slate">Use ${mmssR(h.start)}–${mmssR(h.end)} for TikTok and Reels. <span style="color:#59C7FF">Blue line</span>: the hook score across the song.</p>`);
    }
    const h = orSample('hook');
    return sec('sec-hook', 'Hook finder', 'The most distinctive 15–30 seconds of your track, ready for TikTok and Reels.', `A link gives us the 30-second preview; an upload gives the full track. ${ph('timestamps')}`,
      `<div><div class="stamp">${mmss(h.start)}–${mmss(h.end)}</div><p class="slate" style="margin-top:8px;max-width:36rem">${h.why}</p></div>
       ${waveSvg()}
       <p class="small slate">Use ${mmss(h.start)}–${mmss(h.end)} for TikTok and Reels. Second choices: ${h.alt.map(([a, b]) => `${mmss(a)}–${mmss(b)}`).join(' and ')}.</p>`, lockOf('hook') || linkScan());
  }
  function single() {
    if (real && S.single && S.single.real) return sec('sec-single', 'Which song should be my single?', 'Pick 2–5 of your scans, links or uploads. We compare them market by market. It uses no tracks.', 'Pro.',
      '<div data-single-picker><p class="slate">Loading your scans…</p></div>');
    const rows = orSample('single'), score = r => CC.reduce((a, c) => a + r.fit[c], 0) - r.crowd / 100;
    const best = rows.reduce((b, r) => score(r) > score(b) ? r : b, rows[0]);
    const cell = v => `<span class="${v >= 1.2 ? 'hi' : v < .8 ? 'lo' : ''}">${v.toFixed(1)}×</span>`;
    return sec('sec-single', 'Which song should be my single?', 'Upload 2–5 demos. Each uses one track from your plan. We compare them market by market.', lockOf('single') ? `Needs uploaded files. ${ph()}` : 'Demo 1 is the real scan; the other two are placeholders.',
      `<div class="tablewrap"><table class="cmp"><thead><tr><th>Track</th><th>Mood</th><th>BPM</th><th>France</th><th>Italy</th><th>Spain</th><th>Crowding</th></tr></thead><tbody>
       ${rows.map(r => `<tr class="${r === best ? 'pick' : ''}"><td><b>${esc(r.name)}</b> <span class="muted small">${r.note}</span>${r.real ? '' : ' ' + ph()}</td><td>${r.mood}</td><td>${r.bpm}</td>
         ${CC.map(c => `<td>${cell(r.fit[c])}</td>`).join('')}<td>${r.crowd}%</td></tr>`).join('')}</tbody></table></div>
       <p style="max-width:40rem">Lead with <b>${esc(best.name)}</b>: twice the expected pull in France and solid in Spain. Keep <b>Night Bus</b> for Italy, where it fits best and its spot is least crowded.</p>
       <div><button class="textlink" data-toast="Not in the sample. Available at launch.">Upload demos</button></div>`, lockOf('single'));
  }
  function playlistsPane(cc) {
    if (!orSample('playlists')[cc] || !orSample('playlists')[cc].length) return `<div class="thin pane"><strong>No public playlist in ${CNAME[cc]} carries this sound yet.</strong> We look again every time you redo the report.</div>`;
    return `<ul class="rows pane">${orSample('playlists')[cc].map(p => `<li><span class="grow"><a class="t1" href="https://www.deezer.com/playlist/${p.id}" target="_blank" rel="noopener">${esc(p.title)}</a>
      <div class="t2">${esc(p.by)}. ${p.match} of its ${p.of} tracks share your sound.</div></span><span class="end">${fmt(p.fans)} fans</span></li>`).join('')}</ul>`;
  }
  function playlists() {
    return sec('sec-playlists', 'Playlists to pitch', 'Public playlists that already carry your sound, biggest audience first.', `Deezer public playlists, ${fmt(orSample('playlists').checked ?? 282)} checked. Found through French, Italian and Spanish searches; Deezer doesn’t publish a playlist’s country.`,
      `${tabs('pl', CC.map(c => [c, CNAME[c]]), 'FR')}<div data-pane="pl">${playlistsPane('FR')}</div>`, paid('playlists'));
  }
  function pitch() {
    return sec('sec-pitch', 'Your pitch, written', 'Built from your analysis. Pick who it’s for, copy it, make it yours.', 'Written from the sections above.',
      `${tabs('pitch', [['curator', 'Playlist curator'], ['editorial', 'Spotify editorial'], ['press', 'Press and blogs']], 'curator')}
       <div class="pitchtext" data-pane="pitch">${esc(orSample('pitch').curator)}</div>
       <div><button class="btn sm line" data-copy>Copy pitch</button></div>`, paid('pitch'));
  }
  function plan() {
    const P = orSample('plan');
    return sec('sec-plan', 'Release plan', 'Four weeks, from first pitch to the week after release.', `Budget split follows your market fit; posting times follow when MusicDude listeners listen (${orSample('fan').peaksFrom ?? B().livePeople} people).`,
      `<div class="figs" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)"><div class="fig"><dt>Release</dt><dd>${esc(P.releaseDay.split(',')[0])}</dd><small>${esc((P.releaseDay.split(',')[1] || '').trim())}, when new-music lists refresh</small></div>
         <div class="fig"><dt>Ad budget</dt><div class="split" style="margin:14px 0 10px">${P.budget.map(([, v]) => `<i style="flex:${v}"></i>`).join('')}</div>
           <small>${P.budget.map(([c, v]) => `${CNAME[c]} ${v}%`).join(', ')}</small></div></div>
       <ol class="timeline">${P.weeks.map(([w, items]) => `<li><b>${w}</b><ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></li>`).join('')}</ol>`, paid('plan'));
  }

  /* Vertical frames */
  function cardXY([a, b]) { const [ux, uy] = MAP.you; return [50 + (a - ux) * 190, 60 + (b - uy) * 190]; }
  // The sound card's four lines (shared by the card on the page and the PNG).
  function cardLines() {
    const p = S.profile, c = S.card || {};
    const st = c.strongest;
    return [['Tempo', `${p.bpm} BPM, ${tempoWord(p.tempoPct)}`], ['Brighter than', `${p.brightnessPct}% of tracks`],
      ['Sounds like', (c.soundsLike || []).slice(0, 2).join(', ') || '–'], ['Strongest market', st ? `${CNAME[st.cc]}, ${x1(st.index)}` : 'Too early to say']];
  }
  function stars() {
    const [cx, cy] = cardXY(MAP.you);
    let seed = 3; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return `<svg class="stars" viewBox="0 0 100 178" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${MAP.near.map(p => { const [a, b] = cardXY(p); return `<circle cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="${(.3 + r() * .5).toFixed(2)}" fill="#59C7FF" fill-opacity=".7"/>`; }).join('')}<circle cx="${cx}" cy="${cy}" r="1.8" fill="#F2C46D"/></svg>`;
  }
  function cardInner() {
    const p = S.profile, t = S.track;
    return `${stars()}<div class="t">${esc(t.title)}</div><div class="a">${esc(t.artist)}</div><div class="big">${esc(p.mood)}.</div>
      ${cardLines().map(([l, v]) => `<div class="kv"><span>${l}</span><b>${esc(v)}</b></div>`).join('')}
      <div class="foot"><img src="${LOGO}" alt="">MusicDude for Artists</div>`;
  }
  function teaser(pro) {
    // A real report says it: { locked: 'pro' } (not on Pro) or { locked: 'upload' } (Pro, but the hook needs the file).
    const lk = real ? lockOf('teaser') : null;
    if (real) pro = lk !== 'pro';
    const mine = real && !lk && S.teaser && S.teaser.audioUrl;
    const h = mine ? S.teaser : lk || lockOf('hook') ? SAMPLE.hook : S.hook;
    const LOST = { file_deleted: 'We delete uploaded files 30 days after the scan. Upload it again with “Update version” to make a teaser.',
      unavailable: 'We couldn’t load your file just now. Reload the page in a minute.' };
    return sec('sec-teaser', 'Teaser video', `A 9:16 clip of your hook (${mmss(h.start)}–${mmss(h.end)}) in your sound card’s look, ready to post.`, 'Pro.',
      `<div class="frames"><div class="vframe${pro ? '' : ' locked-frame'}" id="teaser">${stars()}<div class="t">${esc(S.track.title)}</div><div class="a">${esc(S.track.artist)}</div>
         <div class="big" style="font-size:2rem">${mmssR(h.start)}</div><div class="prog"><i></i></div><div class="foot"><img src="${LOGO}" alt="">MusicDude for Artists</div></div>
       <div class="side-note">${mine ? `<div><button class="btn" data-teaser-make>Make the video</button></div><p class="slate">We play the hook and record it with this animation, in your browser: it takes as long as the hook (${Math.round(h.end - h.start)} s). Keep this tab open.</p><p class="micro" data-teaser-status></p>`
         : LOST[lk] ? `<p class="slate">${LOST[lk]}</p>`
         : lk === 'upload' ? `<p class="slate">Your teaser is cut from the hook, so it needs the uploaded file.</p>`
         : pro ? `<button class="btn" data-play>Play preview</button>` : `<p><b>Teaser videos come with Pro.</b></p><p class="slate">You get one for every track you scan, cut to your hook, with your title and sound.</p><div><a class="btn" href="#plan">See Pro</a></div>`}</div></div>`,
      lk === 'upload' ? 'upload' : false);
  }
  function soundCard() {
    return sec('sec-card', 'Your sound card', 'A vertical card for Stories, Reels and TikTok.', '1080 × 1920 PNG. Free, with MusicDude branding.',
      `<div class="frames"><div class="vframe" id="soundcard">${cardInner()}</div>
       <div class="side-note"><div><button class="btn" data-download-card>Download card</button></div>
         <p class="slate">Post it with a paid-partnership or #ad label and you can apply to be an Ambassador: Pro, free for life.</p>
         <div><a class="textlink" href="#sec-ambassador">About Ambassadors</a></div></div></div>`);
  }

  /* ── Keeps updating (Pro) ── */
  function watchSvg() {
    const W = 600, H = 220, P = 32, w = orSample('watch'), n = w.months.length;
    const x = i => n < 2 ? (W - 30) / 2 : P + i * (W - 2 * P - 30) / (n - 1), y = v => H - P - (Math.max(.3, Math.min(2.3, v)) - .3) / 2 * (H - 2 * P);
    const pts = c => (w.fit[c] || []).map((v, i) => [i, v]).filter(([, v]) => typeof v === 'number');
    const last = c => { const p = pts(c); return p.length ? p[p.length - 1] : null; };
    const col = { FR: '#59C7FF', ES: '#3781FC', IT: '#7F91AE' };
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Market fit per country over ${real ? n : 'six'} ${real && n === 1 ? 'month' : 'months'}">
      <line x1="${P}" x2="${W - P - 30}" y1="${y(1)}" y2="${y(1)}" stroke="#2D3A50" stroke-dasharray="3 5"/><text x="${P}" y="${y(1) - 8}" fill="#7F91AE" font-size="11" font-family="Inter">average</text>
      ${CC.filter(last).map(c => `${pts(c).length > 1 ? `<polyline fill="none" stroke="${col[c]}" stroke-width="2" stroke-linejoin="round" points="${pts(c).map(([i, v]) => `${x(i)},${y(v)}`).join(' ')}"/>` : `<circle cx="${x(last(c)[0])}" cy="${y(last(c)[1])}" r="4" fill="${col[c]}"/>`}
        <text x="${x(last(c)[0]) + 8}" y="${y(last(c)[1]) + 4}" fill="${col[c]}" font-size="12" font-family="Inter">${CNAME[c]}</text>`).join('')}
      ${w.months.map((m, i) => `<text x="${x(i)}" y="${H - 6}" fill="#7F91AE" font-size="11" text-anchor="middle" font-family="Inter">${m}</text>`).join('')}</svg>`;
  }
  function watch() {
    const w = orSample('watch'), mine = real && !lockOf('watch');
    // Alerts: the API sends { kind, dir, cc, artist, from, to, since, title, text }; the sample keeps [icon, title, text].
    const alerts = (w.alerts || []).map(a => Array.isArray(a) ? { title: a[1], text: a[2] } : a);
    return sec('sec-watch', 'Market watch', 'Your reports keep updating. Every month we re-scan and tell you what moved.', mine ? `Pro. ${w.months.length} ${w.months.length === 1 ? 'month' : 'months'} so far; we re-scan every month and a redo updates this month.` : `Pro. ${ph('trend and alerts')}`,
      `${watchSvg()}${alerts.length ? `<ul class="rows">${alerts.map(a => `<li><span class="grow"><span class="t1">${esc(a.title)}</span><div class="small slate">${esc(a.text)}</div></span></li>`).join('')}</ul>`
        : '<p class="slate">No alerts yet. We tell you here when your fit or your sound’s crowding moves.</p>'}`, lockOf('watch'));
  }

  /* ── Grows with our listeners ── */
  function fan() {
    const f = orSample('fan'), lead = 'Not a made-up persona: what the people who keep your sound have in common.';
    if (!f.country) return sec('sec-fan', 'Meet your future fan', lead, 'France, Italy and Spain.',
      `${thin('any of our three countries')}<p class="micro">We don’t collect age or gender, so we don’t guess them.</p>`, paid('fan'));
    const also = f.alsoPlays.map(esc);
    return sec('sec-fan', 'Meet your future fan', lead, `${f.segment} people in ${esc(f.country)}${f.peaks ? `; listening times from ${f.peaksFrom ?? 24} people` : ''}.`,
      `<p style="font:700 clamp(1.5rem,2.6vw,2rem)/1.3 var(--display);letter-spacing:-.02em;max-width:36rem">Lives in ${esc(f.country)}.${also.length ? ` Already keeps ${also.slice(0, 3).join(', ')} in the same library.` : ''}${f.hears.length ? ` Hears this sound as ${f.hears.map(esc).join(' and ')}.` : ''}</p>
       <dl class="figs"><div class="fig"><dt>Listens most</dt>${f.peaks ? `<dd style="font-size:1.25rem">Weekdays ${esc(f.peaks.weekday)}</dd><small>weekends around ${esc(f.peaks.weekend)}</small>` : `<dd style="font-size:1.25rem">–</dd><small>not enough plays yet</small>`}</div>
         ${also[3] ? `<div class="fig"><dt>Also plays</dt><dd style="font-size:1.25rem">${also[3]}</dd><small>and the three above</small></div>` : ''}
         <div class="fig"><dt>Keeps your sound</dt><dd class="num" style="font-size:1.25rem">${f.keeps}%</dd><small>of people in ${esc(f.country)} with libraries here</small></div></dl>
       <p class="micro">We don’t collect age or gender, so we don’t guess them.</p>`, paid('fan'));
  }
  function heatGrid(vals) {
    const max = Math.max(...vals), days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    let h = '<div class="lbl"></div>' + Array.from({ length: 24 }, (_, i) => `<div class="hr">${i % 6 === 0 ? i : ''}</div>`).join('');
    days.forEach((d, di) => { h += `<div class="lbl">${d}</div>`; for (let hr = 0; hr < 24; hr++) { const v = vals[di * 24 + hr] / max; h += `<div title="${d} ${hr}:00" style="background:${v < .02 ? '#111722' : `rgba(89,199,255,${(.08 + v * .85).toFixed(2)})`}"></div>`; } });
    return `<div class="heat" role="img" aria-label="Listening by weekday and hour">${h}</div>`;
  }
  function timesPane(k) {
    if (k === 'ALL') return `<div class="pane">${heatGrid(orSample('listening').heatLive)}<p class="micro" style="margin-top:12px">All live listening on MusicDude, any music: ${B().livePeople} people, ${fmt(B().livePlays)} plays, in each person’s local time. Context until your sound has enough listeners of its own.</p></div>`;
    const grid = orSample('listening').countries && orSample('listening').countries[k];
    if (Array.isArray(grid) && grid.length === 168) return `<div class="pane">${heatGrid(grid)}<p class="micro" style="margin-top:12px">Plays of tracks that sound like yours by people in ${CNAME[k]}, in their local time.</p></div>`;
    return thin(CNAME[k], `${orSample('listening').soundAlikePeople} people across all countries have played sound-alike tracks so far.`);
  }
  function listening() {
    return sec('sec-times', 'When people listen to this kind of music', 'Real plays of tracks like yours, by hour and weekday.', `${orSample('listening').soundAlikePeople} people so far.`,
      `${tabs('times', [...CC.map(c => [c, CNAME[c]]), ['ALL', 'All live listening']], 'FR')}<div data-pane="times">${timesPane('FR')}</div>`, paid('listening'));
  }
  function moods() {
    const M = orSample('moods'), top = [...M.split].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([m]) => esc(m.toLowerCase()));
    const lead = 'Mood votes from real listeners on tracks that sound like yours.';
    if (!M.split.length) return sec('sec-moods', 'How people hear it', lead, `${M.votes} votes from ${M.people} people so far.`,
      `<div class="thin"><strong>Not enough mood votes on your sound yet.</strong> This grows as MusicDude grows. We show the split once at least ${MIN} people have voted.</div>`, paid('moods'));
    return sec('sec-moods', 'How people hear it', lead, `${M.votes} votes from ${M.people} people on ${M.tracks} tracks. Not enough per country yet.`,
      `<div class="bars">${M.split.map(([m, n]) => bar(m, n / M.votes * 100, Math.round(n / M.votes * 100) + '%', 2.5)).join('')}</div>
       <p style="max-width:36rem">Our audio model hears your track as <span class="you">${esc(S.profile.mood.toLowerCase())}</span>. People hear this sound as ${top.join(' and ')} first. Lean on that in captions.</p>`, paid('moods'));
  }

  /* ── Trivia + coming soon ── */
  const TRIVIA_WHY = {
    not_pro: 'Featured spots come with Pro.',
    no_clip_or_mood: 'Trivia needs a playable 30-second clip and a mood for the track, and we don’t have both for this one yet.',
    top_artist: 'Featured spots are for new artists, and this artist has more Deezer fans than our top-artist cutoff',
    fans_unknown: 'Deezer hasn’t given us this artist’s fan count yet. We check again every night.',
    cutoff_pending: 'We’re still working out today’s top-artist cutoff. We check again every night.',
  };
  function triviaReal(T) {
    const why = r => r === 'top_artist' ? `${TRIVIA_WHY.top_artist}${typeof T.topCutoff === 'number' ? ` (${fmt(T.topCutoff)})` : ''}.` : TRIVIA_WHY[r] || '';
    const days = T.firstDay ? `${pretty(T.firstDay)}${T.lastDay && T.lastDay !== T.firstDay ? ` to ${pretty(T.lastDay)}` : ''}` : '';
    const head = {
      waiting: `<p><b>In the queue.</b> One track is featured a day, first come, first served, for ${T.days} days each.</p>`,
      live: `<p><b>Featured now:</b> day ${T.daysFeatured} of ${T.days}${days ? ` (${days})` : ''}.</p>`,
      done: `<p><b>Featured ${T.daysFeatured} ${T.daysFeatured === 1 ? 'day' : 'days'}</b>${days ? ` (${days})` : ''}.${T.reason ? ' ' + why(T.reason) : ''}</p>`,
      unavailable: `<p><b>Not featured.</b> ${why(T.reason)}</p>`,
    }[T.state] || '';
    const enough = T.players >= MIN && T.moodGuess && T.moodGuess.length;
    const stats_ = T.state === 'live' || T.state === 'done' ? (enough
      ? `<dl class="figs"><div class="fig"><dt>Players who heard it</dt><dd class="num">${fmt(T.players)}</dd><small>${fmt(T.rounds)} answers</small></div>
         <div class="fig"><dt>Knew it already</dt><dd class="num">${T.recognised ?? '–'}${T.recognised == null ? '' : '%'}</dd><small>had it in their library or played it before</small></div>
         <div class="fig"><dt>Guessed its mood</dt><dd class="num">${T.correctPct ?? '–'}${T.correctPct == null ? '' : '%'}</dd><small>matched how most people hear it</small></div></dl>
       <div class="bars">${T.moodGuess.map(([m, n]) => bar(m, n, n + '%', 2)).join('')}</div>`
      : `<div class="thin"><strong>${fmt(T.players || 0)} ${T.players === 1 ? 'player' : 'players'} so far.</strong> We show the results once at least ${MIN} people have played your round.</div>`) : '';
    return sec('sec-trivia', 'Featured in MusicDude trivia', `For ${T.days} days your track plays in the Daily Drop, always labelled “Featured new artist”. Only people who chose to play hear it.`, 'Pro. Real players, counted once each.',
      `${head}${stats_}<p class="micro">So far ${fmt(stats.triviaPlayers)} people have finished ${fmt(stats.triviaGames)} trivia games on MusicDude.</p>`);
  }
  function trivia() {
    if (real && S.trivia && S.trivia.real && S.trivia.state) return triviaReal(S.trivia);
    const T = orSample('trivia');
    return sec('sec-trivia', 'Featured in MusicDude trivia', `For ${T.days} days your track plays in daily trivia rounds, always labelled “Featured new artist”. Only people who chose to play hear it.`, `Pro. Results are ${ph('placeholders')}`,
      `<dl class="figs"><div class="fig"><dt>Players who heard it</dt><dd class="num">${fmt(T.players)}</dd><small>${fmt(T.rounds)} rounds</small></div>
         <div class="fig"><dt>Knew it already</dt><dd class="num">${T.recognised}%</dd><small>you’re new to most of them</small></div>
         <div class="fig"><dt>Guessed warm</dt><dd class="num">${T.moodGuess[0][1]}%</dd><small>then euphoric, ${T.moodGuess[1][1]}%</small></div></dl>
       <div class="bars">${T.moodGuess.map(([m, n]) => bar(m, n, n + '%', 2)).join('')}</div>
       <p class="micro">So far ${fmt(stats.triviaPlayers)} people have finished ${fmt(stats.triviaGames)} trivia games on MusicDude.</p>`, lockOf('trivia'));
  }
  function collab() {
    return sec('sec-collab', 'Collab finder', 'Artists near your size and sound who’d make a good feature or a shared show.', 'Coming soon.',
      `<p class="slate" style="max-width:34rem">We’re building this next. It will use the same sound map, so the matches are about how you sound, not how you’re tagged.</p>`);
  }

  /* ── Assemble ── */
  const GROUPS = [
    ['What it sounds like', 'Your sound, where it sits, and who sits next to you.', [profile, market, soundsLike, idols]],
    ['What to do with it', 'From the mix to release week.', [mix, hook, single, playlists, pitch, plan, o => teaser(o.pro), soundCard]],
    ['Keeps updating', 'For Pro: your reports move with the market.', [watch]],
    ['Grows with our listeners', 'Real people’s listening. Thin today, and every section says how many people it’s based on.', [fan, listening, moods]],
    ['Extras', '', [trivia, collab]],
  ];
  const PLAN_OF = { 'sec-profile': 'Free', 'sec-market': 'Free (summary)', 'sec-card': 'Free', 'sec-watch': 'Pro', 'sec-teaser': 'Pro', 'sec-trivia': 'Pro', 'sec-collab': 'Coming soon' };

  function render(el, opts = {}) {
    const R = opts.report;
    real = !!R;
    S = R || SAMPLE; MAP = (R && R.soundMap) || SOUND_MAP; MIN = (R && R.minPeople) || MIN_PEOPLE;
    if (opts.preview) {
      const rest = [soundsLike, idols, mix, hook, single, playlists, pitch, plan, o => teaser(false), soundCard, watch, fan, listening, moods, trivia]
        .map(f => { const h = document.createElement('div'); h.innerHTML = f({}); const s = h.firstElementChild; return [s.id, s.querySelector('h3').textContent]; });
      el.innerHTML = profile() + market({ summary: true }) + `<section class="rs"><div class="rs-side"><h3>The rest of the report</h3><p>Next to each part: the plan that includes it. A release report is €12 for one track; Pro is €8 a month.</p>
        <div><a class="btn" href="/login">Join early access</a></div></div><div class="rs-body"><ul class="rows">${rest.map(([id, t]) =>
        `<li><span class="grow">${esc(t)}</span><span class="end small">${PLAN_OF[id] || 'Release report, Pro'}</span></li>`).join('')}</ul></div></section>`;
    } else {
      el.innerHTML = GROUPS.map(([t, l, fns]) => `<div class="group"><header><h2>${t}</h2>${l ? `<p>${l}</p>` : ''}</header>${fns.map(f => f(opts)).join('')}</div>`).join('');
    }
    wire(el);
  }

  function placeInk(tb) {
    const b = tb.querySelector('[aria-selected="true"]'), ink = tb.querySelector('.ink');
    if (b && ink) { ink.style.left = b.offsetLeft + 'px'; ink.style.width = b.offsetWidth + 'px'; }
  }
  function wire(el) {
    const panes = { artists: countryPane, pl: playlistsPane, times: timesPane, pitch: k => esc(orSample('pitch')[k]) };
    el.querySelectorAll('[data-tabs]').forEach(tb => {
      placeInk(tb);
      tb.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        tb.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x === b));
        placeInk(tb);
        const pane = tb.closest('.rs').querySelector(`[data-pane="${tb.dataset.tabs}"]`);
        pane.innerHTML = panes[tb.dataset.tabs](b.dataset.k);
      });
    });
    addEventListener('resize', () => el.querySelectorAll('[data-tabs]').forEach(placeInk));
    document.fonts && document.fonts.ready.then(() => el.querySelectorAll('[data-tabs]').forEach(placeInk));
    el.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => {
      const t = b.closest('.rs').querySelector('[data-pane="pitch"]').textContent;
      try { await navigator.clipboard.writeText(t); toast('Pitch copied'); } catch { toast('Select the text to copy it'); }
    }));
    el.querySelectorAll('[data-toast]').forEach(b => b.addEventListener('click', () => toast(b.dataset.toast)));
    el.querySelectorAll('[data-download-card]').forEach(b => b.addEventListener('click', downloadCard));
    el.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', () => {
      const f = document.getElementById('teaser'); f.classList.remove('playing'); void f.offsetWidth; f.classList.add('playing');
    }));
  }

  /* 1080×1920 PNG of the sound card */
  async function downloadCard() {
    await document.fonts.ready;
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
    const g = c.getContext('2d'), p = S.profile, t = S.track, k = 1080 / 100;
    g.fillStyle = '#080B12'; g.fillRect(0, 0, 1080, 1920);
    let seed = 3; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.fillStyle = 'rgba(89,199,255,.7)';
    MAP.near.forEach(pt => { const [a, b] = cardXY(pt); g.beginPath(); g.arc(a * k, b * k, 3 + r() * 5, 0, 7); g.fill(); });
    const [ya, yb] = cardXY(MAP.you); g.fillStyle = '#F2C46D'; g.beginPath(); g.arc(ya * k, yb * k, 19, 0, 7); g.fill();
    const D = '"Wix Madefor Display", sans-serif', B = 'Inter, sans-serif';
    g.fillStyle = '#F4F7FF'; g.font = `700 104px ${D}`; g.fillText(t.title, 86, 220);
    g.fillStyle = '#A6B4CB'; g.font = `400 46px ${B}`; g.fillText(t.artist, 86, 292);
    g.fillStyle = '#F2C46D'; g.font = `700 230px ${D}`; g.fillText(p.mood + '.', 76, 1180);
    cardLines().forEach(([l, v], i) => {
      const y = 1290 + i * 110;
      g.fillStyle = 'rgba(166,180,203,.2)'; g.fillRect(86, y - 60, 908, 2);
      g.fillStyle = '#A6B4CB'; g.font = `400 38px ${B}`; g.fillText(l, 86, y);
      g.fillStyle = '#F4F7FF'; g.font = `600 40px ${B}`; g.textAlign = 'right'; g.fillText(v, 994, y); g.textAlign = 'left';
    });
    try { g.drawImage(document.querySelector('#soundcard .foot img'), 86, 1760, 68, 68); } catch { }
    g.fillStyle = '#A6B4CB'; g.font = `500 34px ${B}`; g.fillText('MusicDude for Artists', 174, 1806);
    const a = document.createElement('a'); a.download = 'my-sound-card.png';
    try { a.href = c.toDataURL('image/png'); a.click(); toast('Card downloaded'); }
    catch { toast('Open the page from a web server to download the card'); }
  }

  /* Count-up for live stats: once, when first seen */
  function countUp(root) {
    const els = root.querySelectorAll('[data-count]');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const run = e => {
      const end = +e.dataset.count, f = e.dataset.fmt === 'k' ? fmtK : fmt;
      if (reduce) { e.textContent = f(end); return; }
      const t0 = performance.now(), dur = 1100;
      const step = now => { const q = Math.min(1, (now - t0) / dur), v = Math.round(end * (1 - Math.pow(1 - q, 3))); e.textContent = f(v); if (q < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { run(x.target); io.unobserve(x.target); } }), { threshold: .6 });
    els.forEach(e => { e.textContent = '0'; io.observe(e); });
  }

  /* Pricing (owner, 2026-12-02). No "was" prices: EU Omnibus. */
  // cta: where the buttons go (+ ?plan=<tier>). Public pages send sign-ups ('/login?mode=register') with the start labels.
  function pricing(cta, { start = false } = {}) {
    return `<div class="price-grid">${PRICING.tiers.map(t => `<div class="tier${t.id === 'pro' ? ' pro' : ''}"><h4>${t.name}</h4>
      <div class="amt"><b data-price="${t.id}">${t.price}</b><span data-per="${t.id}">${t.per}</span></div>
      ${t.yearly ? `<div class="billing" role="group" aria-label="Billing"><button type="button" aria-pressed="true" data-bill="m">Monthly</button><button type="button" aria-pressed="false" data-bill="y">Yearly, €69</button></div>` : ''}
      <ul>${t.items.map(i => `<li>${i}</li>`).join('')}</ul><a class="btn${t.id === 'pro' ? '' : ' line'}" href="${cta}${cta.includes('?') ? '&' : '?'}plan=${t.id}">${start && t.start || t.cta}</a></div>`).join('')}</div>
      <div style="display:grid;gap:8px;margin-top:24px;max-width:44rem">
        <p><b>Founding members.</b> The first ${PRICING.founding} Pro subscribers keep the launch price for as long as they stay subscribed. After that, the price goes up as our listener base grows.</p>
        <p class="micro">Prices include VAT. For artists aged 18 and over. Payments handled by Paddle.com, our Merchant of Record.</p></div>`;
  }
  function wirePricing(root) {
    root.querySelectorAll('[data-bill]').forEach(b => b.addEventListener('click', () => {
      const y = b.dataset.bill === 'y';
      root.querySelectorAll('[data-bill]').forEach(x => x.setAttribute('aria-pressed', x === b));
      root.querySelector('[data-price="pro"]').textContent = y ? '€69' : '€8';
      root.querySelector('[data-per="pro"]').textContent = y ? 'a year, about 2 months free' : 'a month';
    }));
  }
  function ambassador() {
    return `<div style="display:grid;gap:12px;max-width:44rem"><h3>Ambassadors get Pro free, for life</h3>
      <p class="slate">Post about MusicDude for Artists on your socials (your sound card is a good start) and we’ll give you Pro for free: the same 3 tracks a month.</p>
      <p class="micro">Your post must be labelled as a paid partnership or #ad, because you get something in return. We approve every Ambassador by hand and may say no. “For life” means for as long as we run MusicDude for Artists. 18+ only.</p></div>`;
  }

  function toast(msg) {
    let t = document.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2400);
  }
  window.Report = { render, toast, pricing, wirePricing, ambassador, countUp, soundMap, mapLegend, fmtK };
})();
