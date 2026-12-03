// @ts-nocheck  (plain browser script with globals from data.js; not part of the TS build)
/* Renders a report — shared by / (preview), /sample (the sample in data.js) and /app (a real report from the API,
 * same shape: see musicdude/.superpowers/sdd/artists-web/stage2-contract.md). render(el, { report }) switches the
 * data; without `report` it draws the sample. */
(function () {
  let S = SAMPLE, MAP = SOUND_MAP, MIN = MIN_PEOPLE, real = false; // real = a customer's report, not the sample
  // Languages: the page sets window.mdT (t), MD_LOC and MD_BASE (ArtistsLayout.astro). English text is the key.
  const t = (s, v) => (window.mdT ? window.mdT(s, v) : v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s);
  const tx = s => t(String(s)); // text from the data: translated when the dictionary knows it (the sample), else as sent
  const LOC = window.MD_LOC || 'en-GB', BASE = window.MD_BASE || '';
  const nf = (v, d) => v.toLocaleString(LOC, { minimumFractionDigits: d, maximumFractionDigits: d });
  const CC = ['FR', 'IT', 'ES'];
  const CNAME = { FR: t('France'), IT: t('Italy'), ES: t('Spain') };
  const MONTHS = { Jan: t('Jan'), Feb: t('Feb'), Mar: t('Mar'), Apr: t('Apr'), May: t('May'), Jun: t('Jun'), Jul: t('Jul'), Aug: t('Aug'), Sep: t('Sep'), Oct: t('Oct'), Nov: t('Nov'), Dec: t('Dec') };
  const fmt = n => n.toLocaleString(LOC);
  const EN = !window.MD_LANG || window.MD_LANG === 'en';
  // API labels built in English: "G major" (note names: Do Re Mi… outside English), "2–7 pm" / "11 am and 6 pm" (24-hour).
  const keyLabel = k => {
    const m = /^([A-G])([#b]?) (major|minor)$/.exec(k);
    return EN || !m ? tx(k) : `${t('note ' + m[1])}${m[2] === '#' ? '♯' : m[2] === 'b' ? '♭' : ''} ${t(m[3])}`;
  };
  const h24 = (h, ap) => (+h % 12) + (ap === 'pm' ? 12 : 0);
  const hours = str => EN ? str : String(str).split(' and ').map(part => {
    const r = /^(\d+)(?:\s*(am|pm))?–(\d+)\s*(am|pm)$/.exec(part.trim()), one = /^(\d+)\s*(am|pm)$/.exec(part.trim());
    const u = window.MD_LANG === 'fr' ? ' h' : '';
    if (r) return `${h24(r[1], r[2] || r[4])}–${h24(r[3], r[4])}${u}`;
    if (one) return `${h24(one[1], one[2])}${u}`;
    return tx(part);
  }).join(' ' + t('and') + ' ');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pretty = d => new Date(d + (d.length === 10 ? 'T12:00:00Z' : '')).toLocaleDateString(LOC, { day: 'numeric', month: 'long' });
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const fmtK = n => nf(n / 1000, 1) + 'k'; // 39804 -> "39.8k"
  const ph = w => `<span class="ph" title="${t('Illustrative, not measured for this track')}">${w || t('example')}</span>`;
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
  const LOCK_TEXT = { paid: t('Unlock with a Release report (€12) or Pro'), upload: t('Upload the file to unlock'), pro: t('Comes with Pro'), soon: t('Coming soon') };
  const tempoWord = pct => pct < 35 ? t('laid-back') : pct > 65 ? t('driving') : t('mid-tempo');
  const x1 = v => typeof v === 'number' ? nf(v, 1) + '×' : '–';

  /* A report section: title column + content column. locked: true / 'paid' | 'upload' | 'pro' | 'soon'. */
  function sec(id, title, lead, meta, body, locked, side) {
    const lock = locked === true ? LOCK_TEXT.upload : LOCK_TEXT[locked];
    return `<section class="rs${locked ? ' locked' : ''}" id="${id}"><div class="rs-side"><h3>${title}</h3>${lead ? `<p>${lead}</p>` : ''}
      ${meta ? `<div class="rs-meta">${meta}</div>` : ''}${side || ''}${locked ? `<p class="lock">${lock}</p>` : ''}${locked === 'paid' ? `<div><a class="btn sm" href="#plan">${t('See plans')}</a></div>` : ''}</div>
      <div class="rs-body"${locked ? ' aria-disabled="true"' : ''}>${body}</div></section>`;
  }
  const thin = (where, extra) => `<div class="thin"><strong>${t('Not enough listeners yet in {where}.', { where })}</strong>
    ${t('This grows as MusicDude grows. We show a group once it has at least {n} people.', { n: MIN })}${extra ? ' ' + extra : ''}</div>`;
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
      s += `<text x="${yx}" y="${yy + 34}" fill="#F2C46D" font-size="14" font-weight="600" text-anchor="middle" font-family="Inter, sans-serif" paint-order="stroke" stroke="#080B12" stroke-width="5">${t('Your track')}</text>`;
    }
    return `<svg class="chart${ripple ? ' ripple' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('Sound map: your track sits in a dense cluster of similar-sounding tracks')}${marks.length ? t(', next to {names}', { names: esc(marks.map(m => m[1]).join(', ').replace(/, ([^,]*)$/, ' ' + t('and') + ' $1')) }) : ''}">${s}</svg>`;
  }
  const mapLegend = `<div class="legend"><span><i style="background:#F2C46D"></i>${t('Your track')}</span><span><i style="background:#59C7FF"></i>${t('Its 300 closest sound-alikes')}</span><span><i style="background:#2D3A50"></i>${t('A sample of everything else')}</span></div>`;

  /* ── Core ── */
  function profile() {
    const p = S.profile, era = (p.era && p.era.split && p.era.split[0]) || null;
    const energyNote = { High: t('a full, driving mix'), Medium: t('a balanced mix'), Low: t('a sparse, gentle mix') }[p.energy] || '';
    const tempoNote = p.tempoPct < 35 ? t('laid-back; faster than only {pct}%', { pct: p.tempoPct }) : t('{feel}; faster than {pct}%', { feel: tempoWord(p.tempoPct), pct: p.tempoPct });
    const figs = [[t('Mood'), esc(tx(p.mood)), esc(tx(p.moodNote || ''))], [t('Energy'), esc(tx(p.energy)), energyNote], [t('Brightness'), nf(p.brightness, 2), t('brighter than {pct}% of tracks', { pct: p.brightnessPct })],
      [t('Tempo'), `${p.bpm} BPM`, tempoNote], [t('Era feel'), era ? esc(tx(era[0])) : '–', era ? (era[0] === 'older' ? t('{pct}% of its closest sound-alikes are older than 2000', { pct: era[1] }) : t('{pct}% of its closest sound-alikes are from the {era}', { pct: era[1], era: esc(tx(era[0])) })) : t('not enough dated sound-alikes')],
      [t('Key'), p.key ? esc(keyLabel(p.key)) : '–', p.key ? t('from the preview') : t('not clear in the preview')]];
    return sec('sec-profile', t('Sound profile'), t('Read from the audio itself, not from tags or playlists.'), t('Compared with {n} analysed tracks. Free.', { n: fmtK(analysed()) }),
      `<dl class="figs">${figs.map(([l, v, n]) => `<div class="fig"><dt>${l}</dt><dd class="num">${v}</dd><small>${n}</small></div>`).join('')}</dl>
       ${p.tags.length ? `<div><p class="small slate" style="margin-bottom:12px">${t('How its closest sound-alikes are tagged')}</p>
         <div class="bars">${p.tags.map(([tag, n]) => bar(tag, n / p.neighbours * 100, Math.round(n / p.neighbours * 100) + '%', 4)).join('')}</div></div>` : ''}`);
  }
  function market(opts = {}) {
    // On Free the API sends a summary: crowding and fit, no closest list and no lanes.
    const m = S.market, full = !!(m.closest && m.lanes);
    const lanes = (m.lanes || []).map(([g, , , i]) => {
      const w = Math.min(Math.abs(i - 1) * 50, 50);
      return `<div class="lane"><span>${esc(g)}</span><span class="axis"><i class="${i >= 1 ? 'open' : 'crowd'}" style="width:${w}%"></i></span><span class="v">${nf(i, 2)}×</span></div>`;
    }).join('');
    const expected = nf(m.expectedPct ?? 5, 1);
    const crowd = `<div class="fig"><dt>${t('Crowding')}</dt><dd>${t('Busier than {pct}%', { pct: m.crowdPct })}</dd>
         <small>${t('Many tracks already sound like yours. Stand out with the story and the visuals.')}</small></div>`;
    return sec('sec-market', t('Market position'), t('Where your track sits, how busy that spot is, and how it fits what people in France, Italy and Spain keep.'),
      t('{n} tracks; libraries of {people} people in FR, IT and ES. Summary free, details in the full report.', { n: fmtK(analysed()), people: totalLib() }),
      `${opts.summary ? `<p class="slate">${t('Your track on the sound map is at the top of this page.')}</p>` : `<div>${soundMap({ annotate: true })}${mapLegend}</div>`}
       <div class="fitrow">${(m.fit || []).map(f => `<div><div class="x${f.index === null || f.index < .8 ? ' lo' : ''}">${x1(f.index)}</div><div class="c">${CNAME[f.cc]}</div>
         <p>${f.index === null ? t('Not enough listeners yet: {of} people, we need {min}.', { of: f.of, min: MIN }) : t('{share}% of their tracks sound like yours, against {expected}% expected. {of} people.', { share: nf(f.share, 1).replace(/[.,]0$/, ''), expected, of: f.of })}</p></div>`).join('')}</div>
       ${opts.summary ? '' : full ? `<div><h4 style="margin-bottom:12px">${t('Closest by sound')}</h4><ul class="rows">${m.closest.slice(0, 6).map(([a, ttl, s]) =>
         `<li><span class="grow"><span class="t1">${esc(a)}</span> <span class="t2">${esc(ttl)}</span></span><span class="end">${t('{pct}% alike', { pct: Math.round(s * 100) })}</span></li>`).join('')}</ul></div>
       <div class="figs" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)">${crowd}
         <div class="fig"><dt>${t('Open and crowded lanes nearby')}</dt><small style="margin:4px 0 12px">${t('Right of the line: listeners keep more of it than exists.')}</small><div class="lanes">${lanes}</div></div></div>`
       : `${typeof m.crowdPct === 'number' ? `<div class="figs" style="grid-template-columns:minmax(0,1fr)">${crowd}</div>` : ''}
       <p class="slate" style="max-width:40rem">${t('The tracks closest to yours and the open lanes nearby come with a Release report or Pro.')} <a href="#plan">${t('See plans')}</a></p>`}`);
  }

  // "Include top artists / No top artists" (a real report's topArtists: { mode, cutoff, hidden }). The dashboard saves
  // the choice and re-fetches the report: it listens for the 'md-top-artists' event.
  function topToggle() {
    const ta = real && S.topArtists;
    if (!ta || !ta.mode) return '';
    const note = ta.mode === 'exclude' && typeof ta.cutoff === 'number'
      ? (ta.hidden ? t('Hiding artists with more than {n} Deezer fans ({hidden} in this report).', { n: fmt(ta.cutoff), hidden: ta.hidden }) : t('Hiding artists with more than {n} Deezer fans.', { n: fmt(ta.cutoff) })) : '';
    return `<div class="toptabs"><div class="tabs" role="tablist" aria-label="${t('Top artists')}" data-toptabs>${[['include', t('Include top artists')], ['exclude', t('No top artists')]].map(([k, l]) =>
      `<button role="tab" aria-selected="${k === ta.mode}" data-top="${k}">${l}</button>`).join('')}<span class="ink"></span></div>
      ${note ? `<p class="micro">${note}</p>` : ''}<p class="micro">${t('Also applies to closest tracks, peers, idols and your pitch.')}</p></div>`;
  }
  function countryPane(cc) {
    const c = orSample('countries')[cc];
    // The API says why a list is empty (reason): segment_under_min (< MIN people keep the sound there), no_artist_with_3
    // (MIN+ people, but no sound-alike artist played by 3+ of them), top_artists_hidden (the switch emptied it).
    const reason = c.reason !== undefined ? c.reason : c.segment < MIN ? 'segment_under_min' : !c.artists.length ? 'no_artist_with_3' : null;
    if (reason === 'segment_under_min') return `<div class="thin"><strong>${t('Not enough listeners yet in {where}.', { where: CNAME[cc] })}</strong>
      ${t('{n} people there keep your sound so far; we show their artists once there are at least {min}.', { n: c.segment, min: MIN })}</div>`;
    if (reason === 'top_artists_hidden') return `<div class="thin"><strong>${t('All the sound-alike artists in {country} are top artists, and they’re hidden.', { country: CNAME[cc] })}</strong>
      ${t('Pick “Include top artists” to see them.')}</div>`;
    if (reason === 'no_artist_with_3' || !c.artists.length) return `<div class="thin"><strong>${t('None of the artists with your sound is played by 3 or more of these {n} people in {country} yet.', { n: c.segment, country: CNAME[cc] })}</strong>
      ${t('This grows as MusicDude grows.')}</div>`;
    return `<div class="pane"><div class="bars">${c.artists.map(([a, n]) => bar(a, n / c.segment * 100, Math.round(n / c.segment * 100) + '%', 3)).join('')}</div>
      <p class="micro" style="margin-top:12px">${t('Share of the {n} people in {country} who keep your sound and play each artist. Artists with fewer than 3 are left out.', { n: c.segment, country: CNAME[cc] })}</p></div>`;
  }
  function soundsLike() {
    const ints = [...new Set(CC.flatMap(cc => orSample('countries')[cc].artists.slice(0, 5).map(a => a[0])))];
    return sec('sec-artists', t('Sounds-like artists, by country'), t('Artists with your sound that people in each country already play. Use them as ad interests and as your pitch list.'),
      t('France {fr}, Italy {it}, Spain {es} people.', { fr: orSample('countries').FR.segment, it: orSample('countries').IT.segment, es: orSample('countries').ES.segment }),
      `${tabs('artists', CC.map(c => [c, CNAME[c]]), 'FR')}<div data-pane="artists">${countryPane('FR')}</div>
       <div class="figs" style="grid-template-columns:1fr 1fr"><div class="fig"><dt>${t('Ad interests')}</dt><dd style="font:400 1rem/1.6 var(--body)">${ints.map(esc).join(', ')}</dd></div>
         <div class="fig"><dt>${t('Peers to pitch alongside')}</dt><dd style="font:400 1rem/1.6 var(--body)">${orSample('peers').map(esc).join(', ')}</dd><small>${t('Closest by sound and nearer your size.')}</small></div></div>`, paid('countries', 'peers'), topToggle());
  }
  function idols() {
    const diff = r => {
      const d = S.profile.bpm - r.bpm, b = -r.dBright;
      const tempo = Math.abs(d) < 3 ? t('same tempo') : t(d > 0 ? '{n} BPM faster' : '{n} BPM slower', { n: Math.abs(d) });
      const bright = Math.abs(b) < .05 ? t('just as bright') : b > 0 ? t('brighter') : t('darker');
      const mood = !r.mood ? '' : r.mood === S.profile.mood ? t(', same {mood} mood', { mood: esc(tx(r.mood).toLowerCase()) }) : t('; theirs is {mood}', { mood: esc(tx(r.mood).toLowerCase()) });
      return t('Yours is {tempo}, {bright}{mood}.', { tempo, bright, mood });
    };
    const refs = orSample('idols').refs;
    return sec('sec-idols', t('Sound like your idols?'), real ? t('The best-known tracks closest to yours. We say how close you are and what differs.') : t('Add up to 3 reference tracks. We say how close you are and what differs.'), t('Closeness, tempo and brightness from the audio.'),
      `${refs.length ? `<ul class="rows">${refs.map(r => `<li style="align-items:center"><span class="grow"><span class="t1">${esc(r.artist)}</span> <span class="t2">${esc(r.title)}</span>
        <div class="small slate">${diff(r)}</div></span><span style="font:700 1.75rem/1 var(--display)" class="num">${Math.round(r.sim * 100)}%</span></li>`).join('')}</ul>` : `<p class="slate">${t('No well-known track is close enough to compare yet.')}</p>`}
       <div><button class="textlink" data-toast="${real ? t('Picking your own reference tracks comes soon.') : t('Not in the sample: with your own scan you can pick them.')}">${t('Change reference tracks')}</button></div>`, paid('idols'));
  }

  /* ── Actions ── */
  const linkScan = () => S.track.source === 'link';
  // Real mix check (an upload): { lufs, truePeak, lra, plr, centroidHz, platforms, loudness|null, brightness|null }.
  function mixReal(m) {
    const sp = (m.platforms || []).find(p => p.name === 'Spotify'), L = m.loudness, Br = m.brightness;
    const tp = m.truePeak > -1 ? t('above −1 dBTP: it may clip after encoding') : t('enough headroom for encoding');
    const say = !sp ? '' : sp.turnDown > 0
      ? t('Spotify will turn you down by about <b class="num">{db} dB</b>.', { db: nf(sp.turnDown, 1) }) + (L && L.pct >= 50 ? ' ' + t('You’re already louder than most tracks that sound like yours, so no need to push the master harder.') : '')
      : t('Spotify won’t turn you down: you’re at or under its −14 LUFS target.');
    return sec('sec-mix', t('Mix check'), t('Loudness, dynamics and brightness against the tracks that sound like yours.'), t('Measured on your uploaded file.'),
      `<dl class="figs">
        <div class="fig"><dt>${t('Loudness')}</dt><dd class="num">${nf(m.lufs, 1)} LUFS</dd><small>${L ? t('louder than {pct}% of {n} sound-alikes (first 12 s)', { pct: L.pct, n: L.n }) : t('integrated, the whole song')}</small></div>
        <div class="fig"><dt>${t('True peak')}</dt><dd class="num">${nf(m.truePeak, 1)} dBTP</dd><small>${tp}</small></div>
        <div class="fig"><dt>${t('Dynamics')}</dt><dd class="num">${nf(m.lra, 1)} LU</dd><small>${m.lra < 5 ? t('loudness range, quite squashed; peak to loudness {db} dB', { db: nf(m.plr, 1) }) : t('loudness range; peak to loudness {db} dB', { db: nf(m.plr, 1) })}</small></div>
        <div class="fig"><dt>${t('Brightness')}</dt><dd class="num">${nf(m.centroidHz / 1000, 1)} kHz</dd><small>${Br ? t('brighter than {pct}% of {n} sound-alikes', { pct: Br.pct, n: Br.n }) : t('spectral centre of the whole song')}</small></div></dl>
       ${say ? `<p style="max-width:38rem">${say}</p>` : ''}
       <ul class="rows">${(m.platforms || []).map(p => `<li><span class="grow">${esc(p.name)}</span><span class="end">${p.turnDown > 0 ? t('plays at {target} LUFS, turns you down {db} dB', { target: p.target, db: nf(p.turnDown, 1) }) : t('plays at {target} LUFS, no change', { target: p.target })}</span></li>`).join('')}</ul>
       ${L && Br ? '' : `<p class="micro">${t('We compare with your sound-alikes once at least {n} of them have the measure.', { n: MIN })}</p>`}`);
  }
  function mix() {
    if (real && S.mix && S.mix.real && typeof S.mix.lufs === 'number') return mixReal(S.mix);
    const m = orSample('mix'), sp = m.targets[0];
    return sec('sec-mix', t('Mix check'), t('Loudness, dynamics and brightness against the tracks that sound like yours.'), `${t('Needs an uploaded file.')} ${ph()}`,
      `<dl class="figs">
        <div class="fig"><dt>${t('Loudness')}</dt><dd class="num">${nf(m.lufs, 1)} LUFS</dd><small>${t('sound-alikes: {v} LUFS', { v: nf(m.alikeLufs, 1) })}</small></div>
        <div class="fig"><dt>${t('Dynamics')}</dt><dd class="num">${nf(m.plr, 1)} dB</dd><small>${t('sound-alikes: {v} dB; you have more room to breathe', { v: nf(m.alikePlr, 1) })}</small></div>
        <div class="fig"><dt>${t('Brightness')}</dt><dd class="num">${nf(m.centroid, 1)} kHz</dd><small>${t('sound-alikes: {v} kHz; a touch darker', { v: nf(m.alikeCentroid, 1) })}</small></div></dl>
       <p style="max-width:38rem">${t('Spotify will turn you down by about <b class="num">{db} dB</b>, and your sound-alikes by more, so you won’t sound quieter next to them. No need to push the master harder.', { db: Math.round(sp[1] - m.lufs) * -1 })}</p>
       <ul class="rows">${m.targets.map(([n, tg]) => `<li><span class="grow">${n}</span><span class="end">${t('plays at {target} LUFS, turns you down {db} dB', { target: tg, db: nf(m.lufs - tg, 1) })}</span></li>`).join('')}</ul>`, lockOf('mix') || linkScan());
  }
  // The sample's loudness over time (its waveform and the generated demo sound follow it).
  const sampleEnv = sec => sec < 10 ? .3 : sec < 38 ? .5 : sec < 55 ? .8 : sec < 72 ? .55 : sec < 91 ? .95 : sec < 110 ? .45 : sec < 128 ? .55 : sec < 146 ? .9 : .6 - (sec - 146) / 26 * .4;
  const sampleD = () => lockOf('hook') ? SAMPLE.durationSec : S.durationSec;
  function waveSvg() {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const h = orSample('hook'), D = sampleD(), W = 860, H = 140, bw = W / D;
    let s = '';
    for (let sec = 0; sec < D; sec++) {
      const a = Math.max(.06, sampleEnv(sec) * (.7 + rnd() * .3)), bh = a * (H - 30);
      const inHook = sec >= h.start && sec < h.end;
      s += `<rect data-at="${sec + .5}" x="${(sec * bw).toFixed(1)}" y="${((H - 30 - bh) / 2).toFixed(1)}" width="${(bw * .62).toFixed(1)}" height="${bh.toFixed(1)}" rx="1" fill="${inHook ? '#F2C46D' : '#3A4A63'}"/>`;
    }
    h.alt.forEach(([a, b]) => s += `<line x1="${a * bw}" x2="${b * bw}" y1="${H - 22}" y2="${H - 22}" stroke="#7F91AE" stroke-width="2"/>`);
    s += `<line class="hp-line" x1="${h.start * bw}" x2="${h.end * bw}" y1="${H - 22}" y2="${H - 22}" stroke="#F2C46D" stroke-width="2"/>`;
    for (let sec = 0; sec <= D; sec += 30) s += `<text x="${sec * bw}" y="${H - 4}" fill="#7F91AE" font-size="12" font-family="Inter">${mmss(sec)}</text>`;
    return `<svg class="wave" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('Waveform with the hook from {a} to {b} highlighted', { a: mmss(h.start), b: mmss(h.end) })}">${s}</svg>`;
  }
  // Real hook finder (an upload): { start, end, durationSec, waveform[400], curve[400] }.
  const mmssR = v => mmss(Math.round(v));
  function hookSvg(h) {
    const W = 860, H = 140, wf = h.waveform || [], n = wf.length || 1, bw = W / n, D = h.durationSec || S.durationSec;
    let s = '';
    wf.forEach((v, i) => {
      const sec = (i + .5) / n * D, bh = Math.max(.04, v) * (H - 30), inHook = sec >= h.start && sec < h.end;
      s += `<rect data-at="${sec.toFixed(2)}" x="${(i * bw).toFixed(1)}" y="${((H - 30 - bh) / 2).toFixed(1)}" width="${Math.max(1, bw * .62).toFixed(1)}" height="${bh.toFixed(1)}" rx="1" fill="${inHook ? '#F2C46D' : '#3A4A63'}"/>`;
    });
    if ((h.curve || []).length) s += `<polyline fill="none" stroke="#59C7FF" stroke-opacity=".7" stroke-width="1.5" points="${h.curve.map((v, i) => `${(i * W / (h.curve.length - 1 || 1)).toFixed(1)},${((1 - v) * (H - 34) + 2).toFixed(1)}`).join(' ')}"/>`;
    s += `<line class="hp-line" x1="${h.start / D * W}" x2="${h.end / D * W}" y1="${H - 22}" y2="${H - 22}" stroke="#F2C46D" stroke-width="2"/>`;
    const step = D > 300 ? 60 : 30;
    for (let sec = 0; sec <= D; sec += step) s += `<text x="${sec / D * W}" y="${H - 4}" fill="#7F91AE" font-size="12" font-family="Inter">${mmss(sec)}</text>`;
    return `<svg class="wave" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('Waveform with the hook from {a} to {b} highlighted; the blue line is the hook score', { a: mmssR(h.start), b: mmssR(h.end) })}">${s}</svg>`;
  }
  /* ── Hook player: the waveform plays (the owner's own upload, or a generated demo sound on the sample), with the
   * hook window's edges draggable (15–30 s, snapping to the suggested hook). The chosen window is kept per suggested
   * hook (hookWin.key) and the teaser (Pro) uses it: Report.hookWindow(). */
  let hookWin = null, hookKey = null, demoSrc = null, audios = []; // audios: stopped when the report is drawn again
  const winKey = (D, h) => `${D}:${h.start}:${h.end}`;
  const chosen = () => hookWin && hookWin.key === hookKey ? hookWin : null;
  const ICONS = `<svg class="i-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg><svg class="i-pause" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" fill="currentColor"/></svg>`;
  const AUDIO_LOST = { file_deleted: t('We delete uploaded files 30 days after the scan. Upload it again with “Update version” to play it here.'),
    unavailable: t('We couldn’t load your file just now. Reload the page in a minute.') };
  function playerHtml(o) {
    const pc = v => (v / o.D * 100).toFixed(3) + '%', off = !o.src && !o.demo;
    return `<div class="hp" data-hp data-d="${o.D}" data-s="${o.start}" data-e="${o.end}"${o.src ? ` data-src="${esc(o.src)}"` : ''}${o.demo ? ' data-demo' : ''}>
      <div class="hp-wave" role="slider" tabindex="0" aria-label="${t('Position in the track')}" aria-valuemin="0" aria-valuemax="${Math.round(o.D)}" aria-valuenow="0" aria-valuetext="${t('{a} of {b}', { a: '0:00', b: mmssR(o.D) })}">
        ${o.svg}<div class="hp-win" style="left:${pc(o.start)};width:${pc(o.end - o.start)}">
          <span class="hp-h" data-h="s" role="slider" tabindex="0" aria-label="${t('Hook start')}" aria-valuemin="0" aria-valuemax="${Math.round(o.D)}"></span>
          <span class="hp-h" data-h="e" role="slider" tabindex="0" aria-label="${t('Hook end')}" aria-valuemin="0" aria-valuemax="${Math.round(o.D)}"></span></div>
        <i class="hp-head" aria-hidden="true"></i></div>
      <div class="hp-bar"><button class="btn hp-play" type="button" data-hp-play aria-label="${t('Play')}"${off ? ' disabled' : ''}>${ICONS}</button>
        <button class="btn sm line" type="button" data-hp-hook${off ? ' disabled' : ''}>${t('Play hook')}</button>
        <label class="check"><input type="checkbox" data-hp-loop> ${t('Loop')}</label>
        <span class="hp-time num"><span data-hp-cur>0:00</span> / ${mmssR(o.D)}</span>
        <button class="textlink" type="button" data-hp-reset aria-hidden="true" tabindex="-1">${t('Reset to suggested')}</button></div>
      <p class="micro" data-hp-msg>${o.note ? o.note + ' ' : ''}${t('Drag the edges of the hook to choose your own 15–30 seconds.')}</p></div>`;
  }
  // The sample's demo sound, made here (no real artist audio on public pages): a chord loop and a kick, as loud over
  // time as the sample's waveform. 16 kHz mono WAV, built on the first play.
  function demoUrl(D) {
    if (demoSrc) return demoSrc;
    const R = 16000, n = Math.floor(D * R), v = new DataView(new ArrayBuffer(44 + n * 2));
    const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, R, true); v.setUint32(28, R * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
    const beat = .6, bar = beat * 4, chords = [[220, 277.18, 329.63], [185, 233.08, 277.18], [146.83, 185, 220], [164.81, 207.65, 246.94]];
    for (let i = 0; i < n; i++) {
      const s = i / R, b = s % beat, inBar = s % bar, ch = chords[Math.floor(s / bar) % 4];
      let x = 0;
      for (const f of ch) x += Math.sin(6.2832 * f * s) + .3 * Math.sin(12.5664 * f * s);
      x = x * .07 * Math.min(1, inBar * 20, (bar - inBar) * 20) + Math.sin(6.2832 * (45 * b + 3 * (1 - Math.exp(-b * 25)))) * Math.exp(-b * 10) * .5;
      v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x * sampleEnv(s))) * 26000, true);
    }
    return (demoSrc = URL.createObjectURL(new Blob([v], { type: 'audio/wav' })));
  }
  // A signed link expired (or Storage hiccuped): the dashboard fetches the scan again and answers with a fresh URL.
  function freshUrl(kind, cb) {
    let answered = false;
    document.dispatchEvent(new CustomEvent('md-audio-expired', { detail: { kind, done: url => { answered = true; cb(url || null); } } }));
    if (!answered && !real) cb(null);
  }
  function wirePlayer(box) {
    const D = +box.dataset.d, sug = [+box.dataset.s, +box.dataset.e], key = winKey(D, { start: sug[0], end: sug[1] }), demo = box.hasAttribute('data-demo');
    const wave = box.querySelector('.hp-wave'), winEl = box.querySelector('.hp-win'), head = box.querySelector('.hp-head');
    const q = s => box.querySelector(s), playBtn = q('[data-hp-play]'), cur = q('[data-hp-cur]'), loopCb = q('[data-hp-loop]'), reset = q('[data-hp-reset]'), msg = q('[data-hp-msg]');
    const handles = [...box.querySelectorAll('.hp-h')], bars = [...wave.querySelectorAll('rect[data-at]')].map(r => [r, +r.dataset.at]);
    const line = wave.querySelector('.hp-line'), VW = (wave.querySelector('svg').viewBox.baseVal || {}).width || 860;
    const sec_ = box.closest('.rs'), stamp = sec_ && sec_.querySelector('.stamp'), use = sec_ && sec_.querySelector('[data-hp-use]');
    const c0 = chosen();
    let win = c0 && c0.key === key ? [c0.start, c0.end] : [...sug], audio = null, pos = 0, lastCT = 0, lastT = 0, raf = 0, hookMode = false, want = false, refreshedAt = 0, ww = wave.clientWidth, shownSec = -1;
    let pending = null; // a seek made before the audio knows its length: applied on loadedmetadata
    let firstPaint = true; // "Why this part" asks for the opening window at once, for later drags after a pause
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    function paintWin() {
      const [s, e] = win;
      winEl.style.left = (s / D * 100).toFixed(3) + '%'; winEl.style.width = ((e - s) / D * 100).toFixed(3) + '%';
      handles.forEach(hd => { const v = hd.dataset.h === 's' ? s : e; hd.setAttribute('aria-valuenow', Math.round(v)); hd.setAttribute('aria-valuetext', mmssR(v)); });
      bars.forEach(([r, at]) => { const f = at >= s && at < e ? '#F2C46D' : '#3A4A63'; if (r.getAttribute('fill') !== f) r.setAttribute('fill', f); });
      if (line) { line.setAttribute('x1', (s / D * VW).toFixed(1)); line.setAttribute('x2', (e / D * VW).toFixed(1)); }
      const ab = { a: mmssR(s), b: mmssR(e) };
      if (stamp) stamp.textContent = `${ab.a}–${ab.b}`;
      if (use) use.textContent = t('Use {a}–{b} for TikTok and Reels.', ab);
      const same = Math.abs(s - sug[0]) < .05 && Math.abs(e - sug[1]) < .05;
      reset.setAttribute('aria-hidden', same); reset.tabIndex = same ? -1 : 0;
      hookWin = same ? null : { key, start: s, end: e };
      teaserWindow(s, e);
      whyWindow(s, e, firstPaint); firstPaint = false;
    }
    // An edge, dragged (snap: within a second of the suggested edge it sticks there) or moved with the arrow keys.
    function edge(which, x, snap) {
      const minL = Math.min(15, D), maxL = 30, i = which === 's' ? 0 : 1;
      x = Math.round((snap && Math.abs(x - sug[i]) < 1 ? sug[i] : x) * 10) / 10;
      win = i === 0 ? [clamp(x, Math.max(0, win[1] - maxL), win[1] - minL), win[1]] : [win[0], clamp(x, win[0] + minL, Math.min(D, win[0] + maxL))];
      paintWin();
    }
    function draw() {
      if (audio && !audio.paused && pending === null) {
        const now = performance.now();
        if (audio.currentTime !== lastCT) { lastCT = audio.currentTime; lastT = now; }
        pos = Math.min(D, lastCT + (now - lastT) / 1000);
        if (hookMode && pos >= win[1]) { if (loopCb.checked) seek(win[0]); else { hookMode = want = false; audio.pause(); seek(win[1]); } }
      }
      head.style.transform = `translateX(${(pos / D * ww).toFixed(1)}px)`;
      const whole = Math.floor(pos);
      if (whole !== shownSec) {
        shownSec = whole; cur.textContent = mmss(whole);
        wave.setAttribute('aria-valuenow', whole); wave.setAttribute('aria-valuetext', t('{a} of {b}', { a: mmss(whole), b: mmssR(D) }));
      }
    }
    const tick = () => { draw(); raf = audio && !audio.paused ? requestAnimationFrame(tick) : 0; };
    function seek(x) {
      pos = clamp(x, 0, D); box.classList.add('started');
      if (hookMode && (pos < win[0] - .05 || pos > win[1])) hookMode = false;
      if (audio && audio.readyState > 0) { try { audio.currentTime = pos; } catch { } } else pending = pos;
      lastCT = pos; lastT = performance.now();
      draw();
    }
    function ensure() {
      if (audio) return audio;
      const src = demo ? demoUrl(D) : box.dataset.src;
      if (!src) return null;
      audio = new Audio(); audio.preload = 'auto'; audios.push(audio);
      audio.addEventListener('loadedmetadata', () => { if (pending !== null) { try { audio.currentTime = pending; } catch { } lastCT = pending; lastT = performance.now(); pending = null; } });
      audio.addEventListener('play', () => { box.classList.add('on', 'started'); playBtn.setAttribute('aria-label', t('Pause')); lastCT = audio.currentTime; lastT = performance.now(); if (!raf) raf = requestAnimationFrame(tick); });
      audio.addEventListener('pause', () => { box.classList.remove('on'); playBtn.setAttribute('aria-label', t('Play')); draw(); });
      audio.addEventListener('ended', () => { want = hookMode = false; pos = D; draw(); });
      audio.addEventListener('error', () => {
        if (demo || Date.now() - refreshedAt < 60e3) { msg.textContent = AUDIO_LOST.unavailable; return; }
        refreshedAt = Date.now();
        freshUrl('hook', url => {
          if (!url) { msg.textContent = AUDIO_LOST.unavailable; return; }
          box.dataset.src = url; pending = pos; audio.src = url;
          if (want) audio.play().catch(() => { });
        });
      });
      if (pos > 0) pending = pos;
      audio.src = src;
      return audio;
    }
    function play() { const a = ensure(); if (!a) return; want = true; a.play().catch(() => { }); }
    function toggle() {
      const a = ensure(); if (!a) return;
      if (a.paused) { if (pos >= D - .1) seek(0); play(); } else { want = false; a.pause(); }
    }
    function playHook() { if (!ensure()) return; seek(win[0]); hookMode = true; play(); }
    const secAt = x => { const r = wave.getBoundingClientRect(); return clamp((x - r.left) / r.width * D, 0, D); };

    wave.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      const hd = e.target.closest('.hp-h'), which = hd ? hd.dataset.h : null;
      try { wave.setPointerCapture(e.pointerId); } catch { }
      if (hd) { hd.classList.add('drag'); e.preventDefault(); hd.focus(); }
      const move = ev => which ? edge(which, secAt(ev.clientX), true) : seek(secAt(ev.clientX));
      if (!which) move(e);
      const up = () => { if (hd) hd.classList.remove('drag'); wave.removeEventListener('pointermove', move); wave.removeEventListener('pointerup', up); wave.removeEventListener('pointercancel', up); };
      wave.addEventListener('pointermove', move); wave.addEventListener('pointerup', up); wave.addEventListener('pointercancel', up);
    });
    box.addEventListener('keydown', e => {
      const hd = e.target.closest('.hp-h'), dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (hd && dir) { e.preventDefault(); edge(hd.dataset.h, win[hd.dataset.h === 's' ? 0 : 1] + dir, false); return; }
      if (dir && e.target.tagName !== 'INPUT') { e.preventDefault(); seek(pos + dir * 5); return; }
      if (e.key === ' ' && !/^(BUTTON|INPUT)$/.test(e.target.tagName)) { e.preventDefault(); if (!playBtn.disabled) toggle(); }
    });
    playBtn.addEventListener('click', toggle);
    q('[data-hp-hook]').addEventListener('click', playHook);
    reset.addEventListener('click', () => { win = [...sug]; paintWin(); wave.focus(); });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { ww = wave.clientWidth; draw(); }).observe(wave);
    paintWin(); draw();
  }
  // The teaser section follows the chosen window: its lead, its frame's start time, its length.
  function teaserWindow(s, e) {
    const ts = document.getElementById('sec-teaser');
    if (!ts || (real && !ts.querySelector('[data-teaser-make]'))) return; // only the teaser this window makes
    const lead = ts.querySelector('.rs-side > p');
    if (lead) lead.textContent = teaserLead('upload', { start: s, end: e });
    if (tzPlayer) tzPlayer.set(teaserScene());
    ts.querySelector('#teaser video')?.remove(); // a made video is out of date once the window moves
  }
  /* ── Why this part (an upload's hook finder): facts measured on the song for the chosen window (ML
   * artist_audio.window_reasons), and the catalogue tracks whose 30-s store previews sound closest to it
   * (POST /artists/scans/:id/hook-matches, asked through the dashboard's 'md-hook-matches' event). A drag asks
   * again after a pause; one request at a time, answers kept per window. */
  function reasonText(r) {
    if (r.kind === 'lift') return t('Energy jumps <b>+{db} dB</b> at {at}, against the 8 seconds before it.', { db: nf(r.db, 1), at: mmssR(r.at) });
    if (r.kind === 'repeats') return t('This part plays <b>{n} times</b> in the song.', { n: r.count });
    if (r.kind === 'loudest') return t('Louder than <b>{pct}%</b> of the song’s other stretches this long.', { pct: r.pct });
    if (r.kind === 'brightest') return t('Brighter than <b>{pct}%</b> of the song’s other stretches this long.', { pct: r.pct });
    if (r.kind === 'section') return t('Starts where a new section of the song begins, at {at}.', { at: mmssR(r.at) });
    return '';
  }
  const reasonsHtml = rs => !rs ? `<p class="slate">${t('Measuring this part…')}</p>`
    : rs.length ? `<ul class="hw-why">${rs.map(r => `<li>${reasonText(r)}</li>`).join('')}</ul>`
    : `<p class="slate">${t('By our measures, nothing in this part stands out from the rest of the song.')}</p>`;
  const compact = n => n.toLocaleString(LOC, { notation: 'compact', maximumFractionDigits: 1 });
  function matchesHtml(res) {
    if (!res.matches.length) return `<p class="slate">${t('No catalogue preview sounds close to this part.')}</p>`;
    const min = res.minPeople || MIN;
    return `<ul class="rows">${res.matches.map(m => {
      const meta = [
        m.fans !== null ? t('{n} Deezer fans', { n: compact(m.fans) }) : null,
        m.artistListeners !== null ? t('{n} MusicDude listeners have the artist', { n: m.artistListeners }) : t('Fewer than {min} MusicDude listeners have the artist', { min }),
        m.trackListeners !== null ? t('{n} have this track', { n: m.trackListeners }) : null,
      ].filter(Boolean).join(' · ');
      return `<li><span class="grow"><span class="t1">${esc(m.artist)}</span> <span class="t2">${esc(m.title)}</span><span class="micro hw-meta">${meta}</span></span><span class="end">${t('{pct}% alike', { pct: Math.round(m.sim * 100) })}</span></li>`;
    }).join('')}</ul>${res.hiddenTop ? `<p class="micro">${t(res.hiddenTop === 1 ? '1 top artist hidden (your “No top artists” choice).' : '{n} top artists hidden (your “No top artists” choice).', { n: res.hiddenTop })}</p>` : ''}`;
  }
  function whyHtml(reasons, list, live) {
    return `<div class="hw"${live ? ' data-hw' : ''}>
      <div><h4>${t('Why this part')}${live ? '' : ' ' + ph()}</h4><div data-hw-why>${reasonsHtml(reasons)}</div></div>
      <div><h4>${t('Sounds like these hooks')}${live ? '' : ' ' + ph()}</h4><p class="micro">${t('Catalogue tracks whose 30-second store previews sound closest to this part. Stores often pick the chorus for the preview, but a preview is not a measured hook.')}</p>
        <p class="micro" data-hw-status aria-live="polite"></p><div data-hw-list>${list}</div></div></div>`;
  }
  const HW_ERR = { window_limit: t('That’s enough windows for today. Try again tomorrow.'), file_deleted: AUDIO_LOST.file_deleted };
  const hwCache = new Map();
  let hwWant = null, hwBusy = false, hwTimer = 0;
  function whyWindow(s, e, now) {
    const box = real && document.querySelector('[data-hw]');
    if (!box) return;
    const half = x => Math.round(x * 2) / 2, ws = half(s), we = half(e);
    const key = `${hookKey}|${(S.topArtists && S.topArtists.mode) || ''}|${ws}|${we}`;
    if (hwWant && hwWant.key === key) return;
    hwWant = { key, s: ws, e: we };
    clearTimeout(hwTimer);
    if (hwCache.has(key)) return showWhy(hwCache.get(key));
    box.classList.add('busy');
    box.querySelector('[data-hw-status]').textContent = t('Listening to {a}–{b}…', { a: mmssR(ws), b: mmssR(we) });
    hwTimer = setTimeout(sendWhy, now ? 0 : 700);
  }
  function sendWhy() {
    if (hwBusy || !hwWant) return; // the answer in flight sends the latest window after it
    const w = hwWant;
    hwBusy = true;
    document.dispatchEvent(new CustomEvent('md-hook-matches', { detail: { start: w.s, end: w.e, done: (res, code) => {
      hwBusy = false;
      if (res) hwCache.set(w.key, res);
      if (!hwWant) return;
      if (hwWant.key === w.key) showWhy(res || { error: code || 'unavailable' });
      else if (hwCache.has(hwWant.key)) showWhy(hwCache.get(hwWant.key));
      else sendWhy();
    } } }));
  }
  function showWhy(res) {
    const box = document.querySelector('[data-hw]');
    if (!box) return;
    box.classList.remove('busy');
    const status = box.querySelector('[data-hw-status]');
    if (res.error) { status.textContent = HW_ERR[res.error] || t('We couldn’t listen to this part just now. Move the window or try again in a minute.'); return; }
    status.textContent = '';
    box.querySelector('[data-hw-why]').innerHTML = reasonsHtml(res.reasons);
    box.querySelector('[data-hw-list]').innerHTML = matchesHtml(res);
  }
  // A link scan's locked hook: its 30-s preview, labelled as the preview (it isn't the hook).
  function previewHtml(pv) {
    return `<div class="hp-pv" data-pv data-src="${esc(pv.url)}"><button class="btn sm line" type="button" data-pv-play aria-pressed="false">${ICONS}${t('Play the 30-s preview')}</button>
      <span class="micro num" data-pv-time>0:00 / 0:30</span>
      <div class="micro">${pv.source === 'itunes' ? t('The 30-second preview from Apple Music, not your hook.') : t('The 30-second preview from Deezer, not your hook.')}</div></div>`;
  }
  function wirePreview(box) {
    const btn = box.querySelector('[data-pv-play]'), time = box.querySelector('[data-pv-time]');
    let audio = null, want = false, refreshedAt = 0;
    const show = () => { time.textContent = `${mmss(Math.floor(audio.currentTime || 0))} / ${mmss(isFinite(audio.duration) && Math.round(audio.duration) || 30)}`; };
    btn.addEventListener('click', () => {
      if (!audio) {
        audio = new Audio(box.dataset.src); audio.preload = 'auto'; audios.push(audio);
        audio.addEventListener('play', () => { box.classList.add('on'); btn.setAttribute('aria-pressed', 'true'); });
        audio.addEventListener('pause', () => { box.classList.remove('on'); btn.setAttribute('aria-pressed', 'false'); });
        audio.addEventListener('timeupdate', show); audio.addEventListener('loadedmetadata', show);
        audio.addEventListener('error', () => {
          if (Date.now() - refreshedAt < 60e3) { time.textContent = t('We couldn’t load the preview just now.'); return; }
          refreshedAt = Date.now();
          freshUrl('preview', url => { if (!url) { time.textContent = t('We couldn’t load the preview just now.'); return; } box.dataset.src = url; audio.src = url; if (want) audio.play().catch(() => { }); });
        });
      }
      if (audio.paused) { want = true; audio.play().catch(() => { }); } else { want = false; audio.pause(); }
    });
  }
  function hook() {
    hookKey = null; hwWant = null;
    if (real && S.hook && S.hook.real && S.hook.waveform) {
      const h = S.hook, D = h.durationSec || S.durationSec;
      hookKey = winKey(D, h);
      const w = chosen() || h;
      return sec('sec-hook', t('Hook finder'), t('The most distinctive 15–30 seconds of your track, ready for TikTok and Reels.'), t('From your uploaded file, the whole song.'),
        `<div><div class="stamp">${mmssR(w.start)}–${mmssR(w.end)}</div><p class="slate" style="margin-top:8px;max-width:36rem">${t('The part that scores highest: loud, full, and the one that comes back most in the song.')}</p></div>
         ${playerHtml({ D, start: h.start, end: h.end, svg: hookSvg(h), src: h.audioUrl, note: AUDIO_LOST[h.audioLost] })}
         <p class="small slate"><span data-hp-use>${t('Use {a}–{b} for TikTok and Reels.', { a: mmssR(w.start), b: mmssR(w.end) })}</span> ${t('<span style="color:#59C7FF">Blue line</span>: the hook score across the song.')}</p>
         ${whyHtml(w === h ? h.reasons : undefined, '', true)}`);
    }
    const h = orSample('hook');
    // The sample plays a generated demo sound; a real link scan stays locked (it has only the preview: offered beside).
    const locked = real ? lockOf('hook') || linkScan() : lockOf('hook');
    const pv = real && lockOf('hook') === 'upload' && S.hook.preview && S.hook.preview.url ? S.hook.preview : null;
    if (!locked) hookKey = winKey(sampleD(), h);
    const w = chosen() || h;
    return sec('sec-hook', t('Hook finder'), t('The most distinctive 15–30 seconds of your track, ready for TikTok and Reels.'), `${t('A link gives us the 30-second preview; an upload gives the full track.')} ${ph(t('timestamps'))}`,
      `<div><div class="stamp">${mmssR(w.start)}–${mmssR(w.end)}</div><p class="slate" style="margin-top:8px;max-width:36rem">${tx(h.why)}</p></div>
       ${locked ? waveSvg() : playerHtml({ D: sampleD(), start: h.start, end: h.end, svg: waveSvg(), demo: true, note: t('Demo sound, made up for the sample: not a real track.') })}
       <p class="small slate"><span data-hp-use>${t('Use {a}–{b} for TikTok and Reels.', { a: mmssR(w.start), b: mmssR(w.end) })}</span> ${t('Second choices: {list}.', { list: h.alt.map(([a, b]) => `${mmss(a)}–${mmss(b)}`).join(' ' + t('and') + ' ') })}</p>
       ${locked ? '' : whyHtml(SAMPLE.hook.reasons, `<ul class="rows">${SAMPLE.market.closest.slice(0, 4).map(([a, ttl, sim]) => `<li><span class="grow"><span class="t1">${esc(a)}</span> <span class="t2">${esc(ttl)}</span></span><span class="end">${t('{pct}% alike', { pct: Math.round(sim * 100) })}</span></li>`).join('')}</ul>`, false)}`, locked,
      (pv ? previewHtml(pv) : '') + (locked ? `<p class="hw-tease">${locked === 'paid' ? t('A Release report or Pro also shows why this part works, measured on your song, and which catalogue hooks it sounds like.') : t('Upload the file and we also show why this part works, measured on your song, and which catalogue hooks it sounds like.')}</p>` : ''));
  }
  function single() {
    if (real && S.single && S.single.real) return sec('sec-single', t('Which song should be my single?'), t('Pick 2–5 of your scans, links or uploads. We compare them market by market. It uses no tracks.'), t('Pro.'),
      `<div data-single-picker><p class="slate">${t('Loading your scans…')}</p></div>`);
    const rows = orSample('single'), score = r => CC.reduce((a, c) => a + r.fit[c], 0) - r.crowd / 100;
    const best = rows.reduce((b, r) => score(r) > score(b) ? r : b, rows[0]);
    const cell = v => `<span class="${v >= 1.2 ? 'hi' : v < .8 ? 'lo' : ''}">${nf(v, 1)}×</span>`;
    return sec('sec-single', t('Which song should be my single?'), t('Upload 2–5 demos. Each uses one track from your plan. We compare them market by market.'), lockOf('single') ? `${t('Needs uploaded files.')} ${ph()}` : t('Demo 1 is the real scan; the other two are placeholders.'),
      `<div class="tablewrap"><table class="cmp"><thead><tr><th>${t('Track')}</th><th>${t('Mood')}</th><th>BPM</th><th>${CNAME.FR}</th><th>${CNAME.IT}</th><th>${CNAME.ES}</th><th>${t('Crowding')}</th></tr></thead><tbody>
       ${rows.map(r => `<tr class="${r === best ? 'pick' : ''}"><td><b>${esc(tx(r.name))}</b> <span class="muted small">${tx(r.note)}</span>${r.real ? '' : ' ' + ph()}</td><td>${tx(r.mood)}</td><td>${r.bpm}</td>
         ${CC.map(c => `<td>${cell(r.fit[c])}</td>`).join('')}<td>${r.crowd}%</td></tr>`).join('')}</tbody></table></div>
       <p style="max-width:40rem">${t('Lead with <b>{name}</b>: twice the expected pull in France and solid in Spain. Keep <b>Night Bus</b> for Italy, where it fits best and its spot is least crowded.', { name: esc(tx(best.name)) })}</p>
       <div><button class="textlink" data-toast="${t('Not in the sample: with your own scans you can compare them.')}">${t('Upload demos')}</button></div>`, lockOf('single'));
  }
  function playlistsPane(cc) {
    if (!orSample('playlists')[cc] || !orSample('playlists')[cc].length) return `<div class="thin pane"><strong>${t('No public playlist in {country} carries this sound yet.', { country: CNAME[cc] })}</strong> ${t('We look again every time you redo the report.')}</div>`;
    return `<ul class="rows pane">${orSample('playlists')[cc].map(p => `<li><span class="grow"><a class="t1" href="https://www.deezer.com/playlist/${p.id}" target="_blank" rel="noopener">${esc(p.title)}</a>
      <div class="t2">${esc(tx(p.by))}. ${t('{match} of its {of} tracks share your sound.', { match: p.match, of: p.of })}</div></span><span class="end">${t('{n} fans', { n: fmt(p.fans) })}</span></li>`).join('')}</ul>`;
  }
  function playlists() {
    return sec('sec-playlists', t('Playlists to pitch'), t('Public playlists that already carry your sound, biggest audience first.'), t('Deezer public playlists, {n} checked. Found through French, Italian and Spanish searches; Deezer doesn’t publish a playlist’s country.', { n: fmt(orSample('playlists').checked ?? 282) }),
      `${tabs('pl', CC.map(c => [c, CNAME[c]]), 'FR')}<div data-pane="pl">${playlistsPane('FR')}</div>`, paid('playlists'));
  }
  function pitch() {
    return sec('sec-pitch', t('Your pitch, written'), t('Built from your analysis. Pick who it’s for, copy it, make it yours.'), t('Written from the sections above.'),
      `${tabs('pitch', [['curator', t('Playlist curator')], ['editorial', t('Spotify editorial')], ['press', t('Press and blogs')]], 'curator')}
       <div class="pitchtext" data-pane="pitch">${esc(tx(orSample('pitch').curator))}</div>
       <div><button class="btn sm line" data-copy>${t('Copy pitch')}</button></div>`, paid('pitch'));
  }
  function plan() {
    const P = orSample('plan');
    const day = tx(P.releaseDay);
    return sec('sec-plan', t('Release plan'), t('Four weeks, from first pitch to the week after release.'), t('Budget split follows your market fit; posting times follow when MusicDude listeners listen ({n} people).', { n: orSample('fan').peaksFrom ?? B().livePeople }),
      `<div class="figs" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)"><div class="fig"><dt>${t('Release')}</dt><dd>${esc(day.split(',')[0])}</dd><small>${t('{time}, when new-music lists refresh', { time: esc((day.split(',')[1] || '').trim()) })}</small></div>
         <div class="fig"><dt>${t('Ad budget')}</dt><div class="split" style="margin:14px 0 10px">${P.budget.map(([, v]) => `<i style="flex:${v}"></i>`).join('')}</div>
           <small>${P.budget.map(([c, v]) => `${CNAME[c]} ${v}%`).join(', ')}</small></div></div>
       <ol class="timeline">${P.weeks.map(([w, items]) => `<li><b>${esc(tx(w))}</b><ul>${items.map(i => `<li>${esc(tx(i))}</li>`).join('')}</ul></li>`).join('')}</ol>`, paid('plan'));
  }

  /* Vertical frames: the sound card (the teaser's frame is a canvas, drawn by teaser.js). 252 × 448 on screen; the PNG is the same layout × 1080/252.
   * Top to bottom: title (2 lines max), artist, the sound map (takes the room left), the mood, four rows, the footer.
   * Text lines are broken here with canvas measureText, one element per line, so nothing is clipped by CSS and the
   * PNG (downloadCard) redraws exactly the lines the page shows. */
  const MAP_W = 216, MAP_H = 150;
  const CARD_CW = 214; // content width: 252 − 2 × (1 px border + 18 px padding)
  const FONT_D = '"Wix Madefor Display", "Segoe UI", system-ui, sans-serif', FONT_B = 'Inter, "Segoe UI", system-ui, sans-serif';
  // [canvas font, letter spacing in px]: the same as .vframe in styles.css
  const CF = { title: [`700 24px ${FONT_D}`, -.24], artist: [`400 14px ${FONT_B}`, 0], label: [`400 12px ${FONT_B}`, 0], value: [`600 12px ${FONT_B}`, 0] };
  const moodFont = px => [`700 ${px}px ${FONT_D}`, -.02 * px], MOOD_MAX = 44, MOOD_MIN = 24;
  let measureCtx;
  function textW([font, ls], s) {
    const g = measureCtx || (measureCtx = document.createElement('canvas').getContext('2d'));
    g.font = font;
    if ('letterSpacing' in g) g.letterSpacing = ls + 'px';
    return g.measureText(s).width;
  }
  // Greedy lines over tokens (joined by spaces). A token wider than the line is split by letters (split: true).
  // Past `max` lines the last kept line ends in "…", cut at a word (cut: true).
  function breakLines(f, tokens, width, max) {
    const lines = [];
    let line = '', split = false;
    for (let tok of tokens.filter(Boolean)) {
      while (textW(f, tok) > width && tok.length > 1) {
        let n = tok.length - 1;
        while (n > 1 && textW(f, tok.slice(0, n)) > width) n--;
        if (line) { lines.push(line); line = ''; }
        lines.push(tok.slice(0, n)); tok = tok.slice(n); split = true;
      }
      const next = line ? line + ' ' + tok : tok;
      if (!line || textW(f, next) <= width) line = next; else { lines.push(line); line = tok; }
    }
    if (line) lines.push(line);
    if (lines.length <= max) return { lines, split, cut: false };
    let last = lines[max - 1];
    const fits = s => textW(f, s.replace(/[\s,;:(\[–-]+$/, '') + '…') <= width;
    while (last.length > 1 && !fits(last)) last = last.includes(' ') ? last.slice(0, last.lastIndexOf(' ')) : last.slice(0, -1);
    return { lines: [...lines.slice(0, max - 1), last.replace(/[\s,;:(\[–-]+$/, '') + '…'], split, cut: true };
  }
  // "Sounds like": up to 3 names on 2 lines. Drops whole names, keeping each name on one line if it can.
  function soundsLikeLines(names, width) {
    if (!names.length) return ['–'];
    for (const loose of [false, true]) for (let k = names.length; k > 0; k--) {
      const shown = names.slice(0, k), tokens = loose ? shown.join(', ').split(' ') : shown.map((n, i) => (i < k - 1 ? n + ',' : n));
      const r = breakLines(CF.value, tokens, width, 2);
      if (!r.cut && !r.split) return r.lines;
    }
    return breakLines(CF.value, names[0].split(' '), width, 2).lines;
  }
  function cardLayout() {
    const p = S.profile, tr = S.track, c = S.card || {}, st = c.strongest;
    const mood = tx(p.mood) + '.';
    // the mood word shrinks to fit one line (24 px at least; past that it ends in "…")
    const px = Math.max(MOOD_MIN, Math.min(MOOD_MAX, Math.floor(MOOD_MAX * (CARD_CW - 2) / textW(moodFont(MOOD_MAX), mood))));
    const rows = [[t('Tempo'), `${p.bpm} BPM, ${tempoWord(p.tempoPct)}`], [t('Brighter than'), t('{pct}% of tracks', { pct: p.brightnessPct })],
      [t('Sounds like'), null], [t('Strongest market'), st ? `${CNAME[st.cc]}, ${x1(st.index)}` : t('Too early to say')]].map(([l, v]) => {
      const vw = CARD_CW - Math.ceil(textW(CF.label, l)) - 8 - 1; // 8 = the row's gap
      return { l, v: v === null ? soundsLikeLines((c.soundsLike || []).slice(0, 3), vw) : breakLines(CF.value, String(v).split(' '), vw, 2).lines };
    });
    return { title: breakLines(CF.title, tx(tr.title).split(/\s+/), CARD_CW, 2).lines, artist: breakLines(CF.artist, tx(tr.artist).split(/\s+/), CARD_CW, 1).lines[0] || '',
      mood: { text: breakLines(moodFont(px), mood.split(' '), CARD_CW, 1).lines[0], px }, rows };
  }
  const cardHead = L => `<div class="t">${L.title.map(s => `<span>${esc(s)}</span>`).join('')}</div><div class="a">${esc(L.artist)}</div>`;
  // The web fonts for the card's text (Cyrillic etc. come in their own files); the lines are measured again once loaded.
  function cardFonts() {
    const c = S.card || {}, text = [tx(S.track.title), tx(S.track.artist), tx(S.profile.mood), ...(c.soundsLike || [])].join(' ');
    return document.fonts ? Promise.all([CF.title[0], CF.artist[0], CF.label[0], CF.value[0], moodFont(MOOD_MAX)[0]].map(f => document.fonts.load(f, text))).catch(() => { }) : Promise.resolve();
  }
  function refitCards(root) {
    cardFonts().then(() => {
      const card = root.querySelector('#soundcard');
      if (card) card.innerHTML = cardInner();
    });
  }
  // The 300 closest sound-alikes around the track, stretched to fill the box on both axes (outliers trimmed).
  function cardPoints(w, h, pad) {
    const near = MAP.near || [], you = MAP.you;
    const q = (arr, f) => arr.length ? arr[Math.min(arr.length - 1, Math.max(0, Math.round(f * (arr.length - 1))))] : 0;
    const xs = near.map(p => p[0]).sort((a, b) => a - b), ys = near.map(p => p[1]).sort((a, b) => a - b);
    let x0 = Math.min(q(xs, .04), you[0]), x1 = Math.max(q(xs, .96), you[0]), y0 = Math.min(q(ys, .04), you[1]), y1 = Math.max(q(ys, .96), you[1]);
    if (x1 - x0 < 1e-6) { x0 -= .05; x1 += .05; }
    if (y1 - y0 < 1e-6) { y0 -= .05; y1 += .05; }
    const sx = v => pad + (v - x0) / (x1 - x0) * (w - 2 * pad), sy = v => pad + (v - y0) / (y1 - y0) * (h - 2 * pad);
    return { pts: near.filter(p => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1).map(p => [sx(p[0]), sy(p[1])]), you: [sx(you[0]), sy(you[1])] };
  }
  function cardMap() {
    const { pts, you } = cardPoints(MAP_W, MAP_H, 12), [cx, cy] = you;
    return `<svg class="cmap" viewBox="0 0 ${MAP_W} ${MAP_H}" aria-hidden="true"><defs><radialGradient id="mdHalo"><stop offset="0" stop-color="#F2C46D" stop-opacity=".45"/><stop offset="1" stop-color="#F2C46D" stop-opacity="0"/></radialGradient></defs>
      ${pts.map(([a, b]) => `<circle cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="1.6" fill="#59C7FF" fill-opacity=".38"/>`).join('')}
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="18" fill="url(#mdHalo)"/><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7" fill="none" stroke="#F2C46D" stroke-width="1.2"/><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.6" fill="#F2C46D"/></svg>`;
  }
  // The sound card: shared by the page and the PNG. "Sounds like": the card's own list, 3 max.
  function cardInner() {
    const L = cardLayout();
    return `${cardHead(L)}${cardMap()}<div class="big" style="font-size:${L.mood.px}px">${esc(L.mood.text)}</div>
      ${L.rows.map(r => `<div class="kv"><span>${esc(r.l)}</span><b>${r.v.map(s => `<span>${esc(s)}</span>`).join('')}</b></div>`).join('')}
      <div class="foot"><img src="${LOGO}" alt=""><span>MusicDude for Artists</span></div>`;
  }
  /* Teaser video v2 (Pro; owner 2026-12-03): 15 s, 1080 × 1920, drawn by teaser.js (window.MDTeaser): a flight
   * across the sound map to the track's star, then the cover (the picture box: kept in this browser only), title,
   * artist, hook (uploads), BPM · mood and brightness. An upload plays its hook window (the one dragged in the hook
   * finder, else the suggested one); a link scan on Pro plays its 30-s preview. */
  let tzPlayer = null, tzPic = null, tzKey = null;
  const teaserKind = () => !real ? null : S.teaser && S.teaser.audioUrl ? 'upload'
    : lockOf('teaser') === 'upload' && S.hook && S.hook.preview && S.hook.preview.url ? 'link' : null;
  function teaserScene() {
    const p = S.profile || {}, tr = S.track || {}, upload = !real || tr.source === 'upload';
    const w = upload ? chosen() || (S.teaser && S.teaser.audioUrl ? S.teaser : S.hook && typeof S.hook.start === 'number' ? S.hook : null) : null;
    const m = p.mood ? String(p.mood) : '', ml = tx(m.toLowerCase()), mood = ml !== m.toLowerCase() || EN ? ml : tx(m).toLocaleLowerCase(LOC);
    return {
      map: window.MDTeaser ? MDTeaser.mapXY(p) : { x: 0, y: 0 }, title: tx(tr.title || ''), artist: tx(tr.artist || ''),
      hook: w ? t('hook {a}–{b}', { a: mmssR(w.start), b: mmssR(w.end) }) : null,
      fact: [p.bpm ? `${p.bpm} BPM` : null, mood || null].filter(Boolean).join(' · ') || null,
      bright: typeof p.brightnessPct === 'number' ? t('brighter than {pct}% of the tracks we know', { pct: p.brightnessPct }) : null,
      labels: { calm: t('calm'), energetic: t('energetic'), bright: t('bright'), dark: t('dark') }, pic: tzPic,
    };
  }
  // What the dashboard records (artists-teaser.ts): the audio's kind and start, and the scene.
  function teaserInput() {
    const kind = teaserKind();
    if (!kind) return null;
    const w = chosen() || S.teaser;
    return { kind, start: kind === 'upload' ? w.start : 3, scene: teaserScene() };
  }
  const teaserLead = (kind, h) => kind === 'link' ? t('A 15-second 9:16 video from your track’s 30-second preview: a flight across the sound map to your track, then your cover and title.')
    : t('A 15-second 9:16 video from your hook ({a}–{b}): a flight across the sound map to your track, then your cover and title.', { a: mmssR(h.start), b: mmssR(h.end) });
  function teaser(pro) {
    // A real report says it: { locked: 'pro' } (not on Pro) or { locked: 'upload' } (Pro, a link scan: its preview, if any).
    const lk = real ? lockOf('teaser') : null;
    if (real) pro = lk !== 'pro';
    const kind = teaserKind(), mine = !!kind;
    const h0 = kind === 'upload' ? S.teaser : lk || lockOf('hook') ? SAMPLE.hook : S.hook, h = (kind === 'upload' || !real) && chosen() || h0;
    const LOST = { file_deleted: t('We delete uploaded files 30 days after the scan. Upload it again with “Update version” to make a teaser.'),
      unavailable: t('We couldn’t load your file just now. Reload the page in a minute.') };
    return sec('sec-teaser', t('Teaser video'), teaserLead(kind, h), t('Pro.'),
      `<div class="frames"><div class="vframe tz${pro ? '' : ' locked-frame'}" id="teaser"><canvas width="504" height="896" role="img" aria-label="${t('Teaser video preview')}"></canvas></div>
       <div class="side-note">${mine ? `${window.MDTeaser ? MDTeaser.boxHtml() : ''}<div class="tz-btns"><button class="btn" data-teaser-make>${t('Make the video')}</button><button class="btn line" type="button" data-play>${t('Play preview')}</button></div><p class="slate" data-teaser-note>${t('We play the music and record the video in your browser: it takes 15 seconds. Keep this tab open.')}</p><p class="micro" data-teaser-status></p>`
         : LOST[lk] ? `<p class="slate">${LOST[lk]}</p>`
         : lk === 'upload' ? `<p class="slate">${t('Your teaser is cut from the hook, so it needs the uploaded file.')}</p>`
         : pro ? `<div><button class="btn" data-play>${t('Play preview')}</button></div>` : `<p><b>${t('Teaser videos come with Pro.')}</b></p><p class="slate">${t('A 15-second flight across the sound map to your track, then your cover, title and hook, ready to post.')}</p><div><a class="btn" href="#plan">${t('See Pro')}</a></div>`}</div></div>`,
      lk === 'upload' && !mine ? 'upload' : false);
  }
  function wireTeaser(el) {
    const cv = el.querySelector('#teaser canvas');
    if (!cv || !window.MDTeaser) return;
    tzPlayer = MDTeaser.player(cv);
    tzPlayer.set(teaserScene());
    const box = el.querySelector('[data-pic]'), cover = real && S.track && S.track.cover;
    if (box) MDTeaser.box(box, { key: tzKey, coverUrl: cover || null, audioUrl: teaserKind() === 'upload' ? S.teaser.audioUrl : null, onChange: p => { tzPic = p; tzPlayer.set(teaserScene()); } });
    else if (cover) MDTeaser.readImage(cover).then(img => { tzPic = { img, cx: .5, cy: .5, zoom: 1 }; tzPlayer.set(teaserScene()); }).catch(() => { });
  }
  function soundCard() {
    return sec('sec-card', t('Your sound card'), t('A vertical card for Stories, Reels and TikTok.'), t('1080 × 1920 PNG. Free, with MusicDude branding.'),
      `<div class="frames"><div class="vframe" id="soundcard">${cardInner()}</div>
       <div class="side-note"><div><button class="btn" data-download-card>${t('Download card')}</button></div>
         <p class="slate">${t('Share it with your followers. Post about MusicDude to them too and you can become an Ambassador: Pro, free for life.')}</p>
         <div><a class="textlink" href="#sec-ambassador">${t('About Ambassadors')}</a></div></div></div>`);
  }

  /* ── Keeps updating (Pro) ── */
  function watchSvg() {
    const W = 600, H = 220, P = 32, w = orSample('watch'), n = w.months.length;
    const x = i => n < 2 ? (W - 30) / 2 : P + i * (W - 2 * P - 30) / (n - 1), y = v => H - P - (Math.max(.3, Math.min(2.3, v)) - .3) / 2 * (H - 2 * P);
    const pts = c => (w.fit[c] || []).map((v, i) => [i, v]).filter(([, v]) => typeof v === 'number');
    const last = c => { const p = pts(c); return p.length ? p[p.length - 1] : null; };
    const col = { FR: '#59C7FF', ES: '#3781FC', IT: '#7F91AE' };
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${real ? (n === 1 ? t('Market fit per country, 1 month') : t('Market fit per country over {n} months', { n })) : t('Market fit per country over six months')}">
      <line x1="${P}" x2="${W - P - 30}" y1="${y(1)}" y2="${y(1)}" stroke="#2D3A50" stroke-dasharray="3 5"/><text x="${P}" y="${y(1) - 8}" fill="#7F91AE" font-size="11" font-family="Inter">${t('average')}</text>
      ${CC.filter(last).map(c => `${pts(c).length > 1 ? `<polyline fill="none" stroke="${col[c]}" stroke-width="2" stroke-linejoin="round" points="${pts(c).map(([i, v]) => `${x(i)},${y(v)}`).join(' ')}"/>` : `<circle cx="${x(last(c)[0])}" cy="${y(last(c)[1])}" r="4" fill="${col[c]}"/>`}
        <text x="${x(last(c)[0]) + 8}" y="${y(last(c)[1]) + 4}" fill="${col[c]}" font-size="12" font-family="Inter">${CNAME[c]}</text>`).join('')}
      ${w.months.map((m, i) => `<text x="${x(i)}" y="${H - 6}" fill="#7F91AE" font-size="11" text-anchor="middle" font-family="Inter">${MONTHS[m] || esc(m)}</text>`).join('')}</svg>`;
  }
  function watch() {
    const w = orSample('watch'), mine = real && !lockOf('watch');
    // Alerts: the API sends { kind, dir, cc, artist, from, to, since, title, text }; the sample keeps [icon, title, text].
    const alerts = (w.alerts || []).map(a => Array.isArray(a) ? { title: a[1], text: a[2] } : a);
    return sec('sec-watch', t('Market watch'), t('Your reports keep updating. Every month we re-scan and tell you what moved.'), mine ? (w.months.length === 1 ? t('Pro. 1 month so far; we re-scan every month and a redo updates this month.') : t('Pro. {n} months so far; we re-scan every month and a redo updates this month.', { n: w.months.length })) : `${t('Pro.')} ${ph(t('trend and alerts'))}`,
      `${watchSvg()}${alerts.length ? `<ul class="rows">${alerts.map(a => `<li><span class="grow"><span class="t1">${esc(tx(a.title))}</span><div class="small slate">${esc(tx(a.text))}</div></span></li>`).join('')}</ul>`
        : `<p class="slate">${t('No alerts yet. We tell you here when your fit or your sound’s crowding moves.')}</p>`}`, lockOf('watch'));
  }

  /* ── Grows with our listeners ── */
  // The future fan (listener-brief.md): 1 their world (Deezer related artists), 2 the playlist contexts the sound lives
  // in, 3 the scene, all from public data; 4 listener types and 5 our own listeners, shown only with MIN people (*).
  const CTX = { late_night: t('late night'), study: t('study'), workout: t('workout'), road_trip: t('road trip'), chill: t('chill'), party: t('party'),
    rainy_day: t('rainy day'), summer: t('summer'), sad: t('sad songs'), love: t('love songs'), morning: t('morning'), sleep: t('sleep') };
  const CTX_HINT = { late_night: t('in the late evening, after 9 pm.'), study: t('on weekday afternoons, when people settle in to work.'),
    workout: t('early in the morning or right after work.'), road_trip: t('on Friday afternoons, before the weekend’s trips.'),
    chill: t('on Sunday afternoons and quiet evenings.'), party: t('on Friday and Saturday evenings.'), rainy_day: t('on grey, rainy days.'),
    summer: t('from late spring into summer.'), sad: t('late in the evening, when people turn inward.'),
    love: t('in the evening; Valentine’s week is your moment.'), morning: t('early, between 7 and 9 am.'), sleep: t('late in the evening, before bedtime.') };
  const SCENE = { italian: tags => t('Italian {tags}', { tags }), french: tags => t('French {tags}', { tags }), spanish: tags => t('Spanish {tags}', { tags }),
    latin: tags => t('Latin {tags}', { tags }), portuguese: tags => t('Portuguese-language {tags}', { tags }), brazilian: tags => t('Brazilian {tags}', { tags }),
    german: tags => t('German-language {tags}', { tags }), american: tags => t('American {tags}', { tags }), english: tags => t('English-language {tags}', { tags }) };
  // The app's listening traits (apps/mobile/src/onboarding/listenerType.ts), same words.
  const TYPE_NAME = {
    devoted: { now: t('Loyal to the new'), traveller: t('Loyal across the decades'), rooted: t('Loyal to one era'), none: t('A loyal ear') },
    open: { now: t('Curious about the new'), traveller: t('Curious across the decades'), rooted: t('Curious within one era'), none: t('A curious ear') },
    restless: { now: t('Hungry for the new'), traveller: t('Wandering the decades'), rooted: t('Wandering one era'), none: t('A restless ear') },
  };
  const andList = xs => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${t('and')} ${xs[xs.length - 1]}`;
  function fanWorld(W, ex) {
    if (!W || !W.artists || !W.artists.length) return '';
    const names = W.artists.map(([a]) => esc(a));
    return `<div class="fpart"><h4>${t('Their listener’s world')}${ex}</h4>
      <p class="fbig">${t('People who like your sound also listen to {artists}.', { artists: names.slice(0, 5).join(', ') })}</p>
      ${W.links && W.links.length ? `<ul class="rows">${W.links.map(([seed, ns]) => `<li><span class="grow"><span class="t1">${esc(seed)}</span> <span class="t2">${t('sits next to {artists}', { artists: ns.map(esc).join(', ') })}</span></span></li>`).join('')}</ul>` : ''}
      <div class="fig"><dt>${t('Ad interests')}</dt><dd style="font:400 1rem/1.6 var(--body)">${names.join(', ')}</dd><small>${t('Use these names as interests when you target ads.')}</small></div>
      <p class="micro">${t('From Deezer’s related artists of the {n} artists closest to your sound.', { n: W.seeds })}</p></div>`;
  }
  function fanContexts(C, ex) {
    if (!C || !C.split || !C.split.length) return '';
    const max = C.split[0][1], name = k => CTX[k] || k;
    return `<div class="fpart"><h4>${t('When and where they listen')}${ex}</h4>
      <p class="fbig">${t('Your kind of sound lives in {contexts} playlists.', { contexts: esc(andList(C.split.slice(0, 2).map(([k]) => name(k)))) })}</p>
      <div class="bars">${C.split.map(([k, n]) => bar(name(k).charAt(0).toUpperCase() + name(k).slice(1), n / max * 100, String(n))).join('')}</div>
      ${CTX_HINT[C.split[0][0]] ? `<p>${t('Post when people are in that mood:')} ${CTX_HINT[C.split[0][0]]}</p>` : ''}
      <p class="micro">${t('How many public Deezer playlists of each kind carry tracks like yours, from {n} we checked.', { n: fmt(C.checked) })}</p></div>`;
  }
  function fanScene(sc, ex) {
    if (!sc || !sc.tags || !sc.tags.length) return '';
    const tags = sc.tags.map(esc).join(' / '), scene = SCENE[sc.kind] ? SCENE[sc.kind](tags) : tags, era = sc.era ? esc(tx(sc.era)) : '';
    const label = !era ? scene : sc.near ? t('{scene}, close to the {era} {tag} sound', { scene, era, tag: esc(sc.near) }) : t('{scene}, close to the sound of the {era}', { scene, era });
    return `<div class="fpart"><h4>${t('Their scene')}${ex}</h4><p class="fbig">${label}</p>
      <p class="micro">${t('From the genre tags, lyric languages and years of your 300 closest sound-alikes.')}</p></div>`;
  }
  function fanTypes(T) {
    if (!T) return '';
    const body = T.split && T.split.length
      ? `<div class="bars">${T.split.map(([l, tm, n]) => bar(TYPE_NAME[l] ? TYPE_NAME[l][tm || 'none'] : l, n / T.people * 100, Math.round(n / T.people * 100) + '%', 2)).join('')}</div>`
      : `<div class="thin"><strong>${t('Not enough listeners yet.')}</strong> ${t('{n} MusicDude listeners keep your sound so far; we show their types once there are at least {min}.', { n: T.people, min: MIN })}</div>`;
    return `<div class="fpart"><h4>${t('Listener types')}*</h4>${body}<p class="micro">${t('The listening trait MusicDude gives each library, for the {n} people whose libraries keep your sound.', { n: T.people })}</p></div>`;
  }
  function fanOurs(f) {
    const head = `<h4>${t('Our listeners')}*</h4>`;
    if (!f.country) return `<div class="fpart">${head}${thin(t('any of our three countries'))}</div>`;
    const also = f.alsoPlays.map(esc), country = esc(tx(f.country));
    return `<div class="fpart">${head}<p class="fbig">${t('Lives in {country}.', { country })}${also.length ? ' ' + t('Already keeps {artists} in the same library.', { artists: also.slice(0, 3).join(', ') }) : ''}${f.hears.length ? ' ' + t('Hears this sound as {moods}.', { moods: f.hears.map(h => esc(tx(h))).join(' ' + t('and') + ' ') }) : ''}</p>
       <dl class="figs"><div class="fig"><dt>${t('Listens most')}</dt>${f.peaks ? `<dd style="font-size:1.25rem">${t('Weekdays {time}', { time: esc(hours(f.peaks.weekday)) })}</dd><small>${t('weekends around {time}', { time: esc(hours(f.peaks.weekend)) })}</small>` : `<dd style="font-size:1.25rem">–</dd><small>${t('not enough plays yet')}</small>`}</div>
         ${also[3] ? `<div class="fig"><dt>${t('Also plays')}</dt><dd style="font-size:1.25rem">${also[3]}</dd><small>${t('and the three above')}</small></div>` : ''}
         <div class="fig"><dt>${t('Keeps your sound')}</dt><dd class="num" style="font-size:1.25rem">${f.keeps}%</dd><small>${t('of people in {country} with libraries here', { country })}</small></div></dl>
       <p class="micro">${f.peaks ? t('{n} people in {country}; listening times from {m} people.', { n: f.segment, country, m: f.peaksFrom ?? 24 }) : t('{n} people in {country}.', { n: f.segment, country })}</p></div>`;
  }
  function fan() {
    const f = orSample('fan'), ex = real ? '' : ' ' + ph();
    // Free: a one-line taste of the listener's world (the API's fan.taste), the rest locked.
    const taste = lockOf('fan') && S.fan.taste && S.fan.taste.length
      ? `<div class="taste">${t('People who like your sound also listen to {artists}…', { artists: S.fan.taste.slice(0, 3).map(esc).join(', ') })}</div>` : '';
    return sec('sec-fan', t('Meet your future fan'), t('Not a made-up persona: what people who like your sound also play, where they listen, and the scene you belong to.'),
      t('Deezer public data and MusicDude listeners in France, Italy and Spain.'),
      `${fanWorld(f.world, ex)}${fanContexts(f.contexts, ex)}${fanScene(f.scene, ex)}${fanTypes(f.types)}${fanOurs(f)}
       <p class="micro">* ${t('Based on MusicDude listeners — confidence grows with our user base.')} ${t('We don’t collect age or gender, so we don’t guess them.')}</p>`, paid('fan'), taste);
  }
  // A heat cell's colour: its plays over the busiest hour's. The colour key under the grid draws the same scale.
  const heatColor = v => v < .02 ? '#111722' : `rgba(89,199,255,${(.08 + v * .85).toFixed(2)})`;
  const DAY_NAMES = () => [t('Mon'), t('Tue'), t('Wed'), t('Thu'), t('Fri'), t('Sat'), t('Sun')];
  /* The busiest one or two 2-hour windows, with the days that share them: "weekdays 10–12 and Thu/Sat 18–20". */
  function busiest(vals) {
    const days = DAY_NAMES(), two = (d, h) => vals[d * 24 + h] + vals[d * 24 + h + 1], used = new Set();
    const free = (d, h) => !used.has(d * 24 + h) && !used.has(d * 24 + h + 1);
    const found = [];
    for (let k = 0; k < 2; k++) {
      let best = null;
      for (let d = 0; d < 7; d++) for (let h = 0; h < 23; h++) if (free(d, h) && (!best || two(d, h) > two(best[0], best[1]))) best = [d, h];
      if (!best || !two(best[0], best[1]) || (found.length && two(best[0], best[1]) < found[0][2] * .5)) break;
      const [, h] = best, top = two(best[0], h), ds = [0, 1, 2, 3, 4, 5, 6].filter(d => free(d, h) && two(d, h) >= top * .75);
      // Keep the next window apart: the hour before and after are taken too.
      ds.forEach(d => { for (let x = h - 1; x <= h + 2; x++) if (x >= 0 && x < 24) used.add(d * 24 + x); });
      found.push([ds, h, top]);
    }
    const dayWord = ds => ds.length === 7 ? t('every day') : ds.join() === '0,1,2,3,4' ? t('weekdays') : ds.join() === '5,6' ? t('weekends') : ds.map(d => days[d]).join('/');
    return found.map(([ds, h]) => `${dayWord(ds)} ${h}–${h + 2}`);
  }
  function heatGrid(vals) {
    const max = Math.max(...vals), total = vals.reduce((a, b) => a + b, 0), days = DAY_NAMES();
    let h = '<div class="lbl"></div>' + Array.from({ length: 24 }, (_, i) => `<div class="hr">${i % 6 === 0 ? i : ''}</div>`).join('');
    days.forEach((d, di) => {
      h += `<div class="lbl">${d}</div>`;
      for (let hr = 0; hr < 24; hr++) {
        const n = vals[di * 24 + hr], tip = `${d} ${hr}:00–${hr + 1}:00 · ${t('{n} plays ({pct}%)', { n: fmt(n), pct: total ? nf(n / total * 100, 1) : 0 })}`;
        h += `<div data-tip="${esc(tip)}" aria-label="${esc(tip)}" role="img" tabindex="${di + hr ? -1 : 0}" style="background:${heatColor(max ? n / max : 0)}"></div>`;
      }
    });
    const when = total ? busiest(vals) : [];
    return `${when.length ? `<p style="margin-bottom:12px">${t('Busiest: {when}.', { when: esc(andList(when)) })}</p>` : ''}
      <div class="heat" role="group" aria-label="${t('Listening by weekday and hour. Arrow keys move between hours and days.')}">${h}<div class="tip" hidden></div></div>
      <div class="heatkey"><span>${t('fewer plays')}</span><i style="background:linear-gradient(90deg,${heatColor(.02)},${heatColor(.5)},${heatColor(1)})"></i><span>${t('more plays')}</span></div>
      <p class="micro" style="margin-top:6px">${t('Colour: plays in that hour compared with the busiest hour. Hover or tap a square for its number.')}</p>`;
  }
  function timesPane(k) {
    if (k === 'ALL') return `<div class="pane">${heatGrid(orSample('listening').heatLive)}<p class="micro" style="margin-top:12px">${t('Everyone on MusicDude, any music, not only your sound: {people} people, {plays} plays, in each person’s local time. Context until your sound has enough listeners of its own.', { people: B().livePeople, plays: fmt(B().livePlays) })}</p></div>`;
    const grid = orSample('listening').countries && orSample('listening').countries[k];
    if (Array.isArray(grid) && grid.length === 168) return `<div class="pane">${heatGrid(grid)}<p class="micro" style="margin-top:12px">${t('Plays of tracks that sound like yours by people in {country}, in their local time.', { country: CNAME[k] })}</p></div>`;
    return thin(CNAME[k], t('{n} people across all countries have played sound-alike tracks so far.', { n: orSample('listening').soundAlikePeople }));
  }
  function listening() {
    return sec('sec-times', t('When people listen to this kind of music'), t('Real plays of tracks like yours, by hour and weekday.'),
      t('Your sound: {n} people have played tracks like yours so far. “All live listening” shows everyone on MusicDude.', { n: orSample('listening').soundAlikePeople }),
      `${tabs('times', [...CC.map(c => [c, CNAME[c]]), ['ALL', t('All live listening')]], 'FR')}<div data-pane="times">${timesPane('FR')}</div>`, paid('listening'));
  }
  function moods() {
    const M = orSample('moods'), top = [...M.split].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([m]) => esc(tx(m).toLowerCase()));
    const lead = t('Mood votes from real listeners on tracks that sound like yours.');
    if (!M.split.length) return sec('sec-moods', t('How people hear it'), lead, t('{votes} votes from {people} people so far.', { votes: M.votes, people: M.people }),
      `<div class="thin"><strong>${t('Not enough mood votes on your sound yet.')}</strong> ${t('This grows as MusicDude grows. We show the split once at least {n} people have voted.', { n: MIN })}</div>`, paid('moods'));
    return sec('sec-moods', t('How people hear it'), lead, t('{votes} votes from {people} people on {tracks} tracks. Not enough per country yet.', { votes: M.votes, people: M.people, tracks: M.tracks }),
      `<div class="bars">${M.split.map(([m, n]) => bar(tx(m), n / M.votes * 100, Math.round(n / M.votes * 100) + '%', 2.5)).join('')}</div>
       <p style="max-width:36rem">${t('Our audio model hears your track as <span class="you">{mood}</span>. People hear this sound as {top} first. Lean on that in captions.', { mood: esc(tx(S.profile.mood).toLowerCase()), top: top.join(' ' + t('and') + ' ') })}</p>`, paid('moods'));
  }

  /* ── Trivia + coming soon ── */
  const TRIVIA_WHY = {
    not_pro: () => t('Featured spots come with Pro.'),
    no_clip_or_mood: () => t('Trivia needs a playable 30-second clip and a mood for the track, and we don’t have both for this one yet.'),
    fans_unknown: () => t('Deezer hasn’t given us this artist’s fan count yet. We check again every night.'),
    cutoff_pending: () => t('We’re still working out today’s top-artist cutoff. We check again every night.'),
  };
  function triviaReal(T) {
    const why = r => r === 'top_artist'
      ? (typeof T.topCutoff === 'number' ? t('Featured spots are for new artists, and this artist has more Deezer fans than our top-artist cutoff ({n}).', { n: fmt(T.topCutoff) })
        : t('Featured spots are for new artists, and this artist has more Deezer fans than our top-artist cutoff.'))
      : TRIVIA_WHY[r] ? TRIVIA_WHY[r]() : '';
    const days = T.firstDay ? (T.lastDay && T.lastDay !== T.firstDay ? t('{a} to {b}', { a: pretty(T.firstDay), b: pretty(T.lastDay) }) : pretty(T.firstDay)) : '';
    const when = days ? ` (${days})` : '';
    const head = {
      waiting: `<p>${t('<b>In the queue.</b> One track is featured a day, first come, first served, for {n} days each.', { n: T.days })}</p>`,
      live: `<p>${t('<b>Featured now:</b> day {d} of {n}', { d: T.daysFeatured, n: T.days })}${when}.</p>`,
      done: `<p><b>${T.daysFeatured === 1 ? t('Featured 1 day') : t('Featured {n} days', { n: T.daysFeatured })}</b>${when}.${T.reason ? ' ' + why(T.reason) : ''}</p>`,
      unavailable: `<p><b>${t('Not featured.')}</b> ${why(T.reason)}</p>`,
    }[T.state] || '';
    const enough = T.players >= MIN && T.moodGuess && T.moodGuess.length;
    const stats_ = T.state === 'live' || T.state === 'done' ? (enough
      ? `<dl class="figs"><div class="fig"><dt>${t('Players who heard it')}</dt><dd class="num">${fmt(T.players)}</dd><small>${t('{n} answers', { n: fmt(T.rounds) })}</small></div>
         <div class="fig"><dt>${t('Knew it already')}</dt><dd class="num">${T.recognised ?? '–'}${T.recognised == null ? '' : '%'}</dd><small>${t('had it in their library or played it before')}</small></div>
         <div class="fig"><dt>${t('Guessed its mood')}</dt><dd class="num">${T.correctPct ?? '–'}${T.correctPct == null ? '' : '%'}</dd><small>${t('matched how most people hear it')}</small></div></dl>
       <div class="bars">${T.moodGuess.map(([m, n]) => bar(tx(m), n, n + '%', 2)).join('')}</div>`
      : `<div class="thin"><strong>${T.players === 1 ? t('1 player so far.') : t('{n} players so far.', { n: fmt(T.players || 0) })}</strong> ${t('We show the results once at least {n} people have played your round.', { n: MIN })}</div>`) : '';
    return sec('sec-trivia', t('Featured in MusicDude trivia'), t('For {n} days your track plays in the Daily Drop, always labelled “Featured new artist”. Only people who chose to play hear it.', { n: T.days }), t('Pro. Real players, counted once each.'),
      `${head}${stats_}<p class="micro">${t('So far {people} people have finished {games} trivia games on MusicDude.', { people: fmt(stats.triviaPlayers), games: fmt(stats.triviaGames) })}</p>`);
  }
  function trivia() {
    if (real && S.trivia && S.trivia.real && S.trivia.state) return triviaReal(S.trivia);
    const T = orSample('trivia');
    return sec('sec-trivia', t('Featured in MusicDude trivia'), t('For {n} days your track plays in daily trivia rounds, always labelled “Featured new artist”. Only people who chose to play hear it.', { n: T.days }), `${t('Pro. Results are')} ${ph(t('placeholders'))}`,
      `<dl class="figs"><div class="fig"><dt>${t('Players who heard it')}</dt><dd class="num">${fmt(T.players)}</dd><small>${t('{n} rounds', { n: fmt(T.rounds) })}</small></div>
         <div class="fig"><dt>${t('Knew it already')}</dt><dd class="num">${T.recognised}%</dd><small>${t('you’re new to most of them')}</small></div>
         <div class="fig"><dt>${t('Guessed {mood}', { mood: tx(T.moodGuess[0][0]).toLowerCase() })}</dt><dd class="num">${T.moodGuess[0][1]}%</dd><small>${t('then {mood}, {pct}%', { mood: tx(T.moodGuess[1][0]).toLowerCase(), pct: T.moodGuess[1][1] })}</small></div></dl>
       <div class="bars">${T.moodGuess.map(([m, n]) => bar(tx(m), n, n + '%', 2)).join('')}</div>
       <p class="micro">${t('So far {people} people have finished {games} trivia games on MusicDude.', { people: fmt(stats.triviaPlayers), games: fmt(stats.triviaGames) })}</p>`, lockOf('trivia'));
  }
  function collab() {
    return sec('sec-collab', t('Collab finder'), t('Artists near your size and sound who’d make a good feature or a shared show.'), t('Coming soon.'),
      `<p class="slate" style="max-width:34rem">${t('We’re building this next. It will use the same sound map, so the matches are about how you sound, not how you’re tagged.')}</p>`);
  }

  /* ── Assemble ── */
  const GROUPS = [
    [t('What it sounds like'), t('Your sound, where it sits, and who sits next to you.'), [profile, market, soundsLike, idols]],
    [t('What to do with it'), t('From the mix to release week.'), [mix, hook, single, playlists, pitch, plan, o => teaser(o.pro), soundCard]],
    [t('Keeps updating'), t('For Pro: your reports move with the market.'), [watch]],
    [t('Grows with our listeners'), t('Real people’s listening. Thin today, and every section says how many people it’s based on.'), [fan, listening, moods]],
    [t('Extras'), '', [trivia, collab]],
  ];
  const PLAN_OF = { 'sec-profile': t('Free'), 'sec-market': t('Free (summary)'), 'sec-card': t('Free'), 'sec-watch': t('Pro'), 'sec-teaser': t('Pro'), 'sec-trivia': t('Pro'), 'sec-collab': t('Coming soon') };

  function render(el, opts = {}) {
    const R = opts.report;
    audios.forEach(a => a.pause()); audios = [];
    real = !!R; tzPlayer = tzPic = null; tzKey = opts.key || null;
    S = R || SAMPLE; MAP = (R && R.soundMap) || SOUND_MAP; MIN = (R && R.minPeople) || MIN_PEOPLE;
    if (opts.preview) {
      const rest = [soundsLike, idols, mix, hook, single, playlists, pitch, plan, o => teaser(false), soundCard, watch, fan, listening, moods, trivia]
        .map(f => { const h = document.createElement('div'); h.innerHTML = f({}); const s = h.firstElementChild; return [s.id, s.querySelector('h3').textContent]; });
      el.innerHTML = profile() + market({ summary: true }) + `<section class="rs"><div class="rs-side"><h3>${t('The rest of the report')}</h3><p>${t('Next to each part: the plan that includes it. A release report is €12 for one track; Pro is €8 a month.')}</p>
        <div><a class="btn" href="${BASE}/login?mode=register">${t('Start free')}</a></div></div><div class="rs-body"><ul class="rows">${rest.map(([id, title]) =>
        `<li><span class="grow">${esc(title)}</span><span class="end small">${PLAN_OF[id] || t('Release report, Pro')}</span></li>`).join('')}</ul></div></section>`;
    } else {
      el.innerHTML = GROUPS.map(([g, l, fns]) => `<div class="group"><header><h2>${g}</h2>${l ? `<p>${l}</p>` : ''}</header>${fns.map(f => f(opts)).join('')}</div>`).join('');
    }
    wire(el);
  }

  function placeInk(tb) {
    const b = tb.querySelector('[aria-selected="true"]'), ink = tb.querySelector('.ink');
    if (b && ink) { ink.style.left = b.offsetLeft + 'px'; ink.style.width = b.offsetWidth + 'px'; }
  }
  function wire(el) {
    const panes = { artists: countryPane, pl: playlistsPane, times: timesPane, pitch: k => esc(tx(orSample('pitch')[k])) };
    el.querySelectorAll('[data-toptabs]').forEach(tb => {
      placeInk(tb);
      tb.addEventListener('click', e => {
        const b = e.target.closest('button[data-top]'); if (!b || b.getAttribute('aria-selected') === 'true') return;
        tb.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x === b)); placeInk(tb);
        document.dispatchEvent(new CustomEvent('md-top-artists', { detail: b.dataset.top }));
      });
    });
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
    // Heatmap cells: the number on hover, focus or tap; arrow keys move between hours (left/right) and days (up/down).
    const showTip = c => {
      const g = c.closest('.heat'), tip = g && g.querySelector('.tip'); if (!tip) return;
      tip.textContent = c.dataset.tip; tip.hidden = false;
      const x = c.offsetLeft + c.offsetWidth / 2, w = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(g.clientWidth - w, x - w / 2)) + 'px'; tip.style.top = (c.offsetTop - tip.offsetHeight - 6) + 'px';
    };
    const cellOf = e => e.target.closest && e.target.closest('.heat [data-tip]');
    ['mouseover', 'focusin', 'click'].forEach(ev => el.addEventListener(ev, e => { const c = cellOf(e); if (c) showTip(c); }));
    el.addEventListener('mouseout', e => { const g = e.target.closest && e.target.closest('.heat'); if (g && !g.contains(e.relatedTarget) && !g.contains(document.activeElement)) g.querySelector('.tip').hidden = true; });
    el.addEventListener('focusout', e => { const g = e.target.closest && e.target.closest('.heat'); if (g && !g.contains(e.relatedTarget)) g.querySelector('.tip').hidden = true; });
    el.addEventListener('keydown', e => {
      const c = cellOf(e), step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -24, ArrowDown: 24 }[e.key]; if (!c || !step) return;
      const cells = [...c.closest('.heat').querySelectorAll('[data-tip]')], next = cells[cells.indexOf(c) + step]; if (!next) return;
      e.preventDefault(); c.tabIndex = -1; next.tabIndex = 0; next.focus();
    });
    addEventListener('resize', () => el.querySelectorAll('[data-tabs],[data-toptabs]').forEach(placeInk));
    document.fonts && document.fonts.ready.then(() => el.querySelectorAll('[data-tabs],[data-toptabs]').forEach(placeInk));
    el.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => {
      const text = b.closest('.rs').querySelector('[data-pane="pitch"]').textContent;
      try { await navigator.clipboard.writeText(text); toast(t('Pitch copied')); } catch { toast(t('Select the text to copy it')); }
    }));
    el.querySelectorAll('[data-toast]').forEach(b => b.addEventListener('click', () => toast(b.dataset.toast)));
    el.querySelectorAll('[data-download-card]').forEach(b => b.addEventListener('click', downloadCard));
    refitCards(el);
    el.querySelectorAll('[data-hp]').forEach(wirePlayer);
    el.querySelectorAll('[data-pv]').forEach(wirePreview);
    wireTeaser(el);
    el.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', () => tzPlayer && tzPlayer.play()));
  }

  /* 1080×1920 PNG of the sound card: the card on the page, redrawn × 1080/252. Every box comes from the page's own
   * layout and every text line is its own element there (cardInner), drawn with its computed font, colour and line box. */
  async function downloadCard() {
    await cardFonts();
    const card = document.getElementById('soundcard');
    card.innerHTML = cardInner(); // measured with the loaded fonts
    await card.querySelector('.foot img').decode().catch(() => { });
    const R = card.getBoundingClientRect(), k = 1080 / R.width;
    const box = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e), pt = parseFloat(cs.paddingTop), pl = parseFloat(cs.paddingLeft);
      return { x: r.left - R.left + pl, y: r.top - R.top + pt, w: r.width - pl - parseFloat(cs.paddingRight), h: r.height - pt - parseFloat(cs.paddingBottom), cs }; };
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
    const g = c.getContext('2d');
    g.scale(k, k);
    g.fillStyle = getComputedStyle(card).backgroundColor; g.fillRect(0, 0, R.width, R.height);
    // the sound map: its 216 × 150 drawing centred in the box the page gives it
    const m = box(card.querySelector('.cmap')), s = Math.min(m.w / MAP_W, m.h / MAP_H), { pts, you } = cardPoints(MAP_W, MAP_H, 12);
    g.save(); g.translate(m.x + (m.w - MAP_W * s) / 2, m.y + (m.h - MAP_H * s) / 2); g.scale(s, s);
    g.fillStyle = 'rgba(89,199,255,.38)';
    pts.forEach(([a, b]) => { g.beginPath(); g.arc(a, b, 1.6, 0, 7); g.fill(); });
    const [cx, cy] = you;
    const halo = g.createRadialGradient(cx, cy, 0, cx, cy, 18); halo.addColorStop(0, 'rgba(242,196,109,.45)'); halo.addColorStop(1, 'rgba(242,196,109,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, 18, 0, 7); g.fill();
    g.strokeStyle = '#F2C46D'; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, 7, 0, 7); g.stroke();
    g.fillStyle = '#F2C46D'; g.beginPath(); g.arc(cx, cy, 3.6, 0, 7); g.fill();
    g.restore();
    // the rows' rules and the logo
    card.querySelectorAll('.kv').forEach(e => { const r = e.getBoundingClientRect(); g.fillStyle = getComputedStyle(e).borderTopColor; g.fillRect(r.left - R.left, r.top - R.top, r.width, 1); });
    const img = card.querySelector('.foot img'), ib = box(img);
    try { g.save(); g.beginPath(); g.roundRect ? g.roundRect(ib.x, ib.y, ib.w, ib.h, 5) : g.rect(ib.x, ib.y, ib.w, ib.h); g.clip(); g.drawImage(img, ib.x, ib.y, ib.w, ib.h); g.restore(); } catch { g.restore(); }
    // the text, line by line: baseline placed in the line box as CSS does (half-leading above the font's ascent)
    card.querySelectorAll('.t span, .a, .big, .kv > span, .kv b span, .foot span').forEach(e => {
      const b = box(e), cs = b.cs, line = e.textContent, right = cs.textAlign === 'right' || cs.textAlign === 'end';
      g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if ('letterSpacing' in g) g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
      g.fillStyle = cs.color; g.textAlign = right ? 'right' : 'left';
      const mt = g.measureText(line), px = parseFloat(cs.fontSize);
      const asc = mt.fontBoundingBoxAscent ?? px * .97, desc = mt.fontBoundingBoxDescent ?? px * .24;
      g.fillText(line, right ? b.x + b.w : b.x, b.y + (b.h - asc - desc) / 2 + asc);
    });
    const a = document.createElement('a'); a.download = 'my-sound-card.png';
    try { a.href = c.toDataURL('image/png'); a.click(); toast(t('Card downloaded')); }
    catch { toast(t('Open the page from a web server to download the card')); }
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

  /* Pricing: the plans are server-rendered (src/components/ArtistsPricing.astro); this wires Monthly / Yearly. */
  function wirePricing(root) {
    root.querySelectorAll('[data-bill]').forEach(b => b.addEventListener('click', () => {
      const y = b.dataset.bill === 'y';
      root.querySelectorAll('[data-bill]').forEach(x => x.setAttribute('aria-pressed', x === b));
      root.querySelector('[data-price="pro"]').textContent = y ? '€69' : '€8';
      root.querySelector('[data-per="pro"]').textContent = y ? t('a year, about 2 months free') : t('a month');
    }));
  }
  function toast(msg) {
    let el = document.querySelector('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('on'); clearTimeout(el._h); el._h = setTimeout(() => el.classList.remove('on'), 2400);
  }
  // The hook window the artist chose on the current report, when it differs from the suggested one (else null).
  const hookWindow = () => { const c = chosen(); return c ? { start: c.start, end: c.end } : null; };
  window.Report = { render, toast, wirePricing, countUp, soundMap, mapLegend, fmtK, hookWindow, teaserInput };
})();
