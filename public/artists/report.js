// @ts-nocheck  (plain browser script with globals from data.js; not part of the TS build)
/* Renders the sample report from data.js — shared by / (preview) and /sample on artists.somedudes.xyz. */
(function () {
  const S = SAMPLE;
  const CC = ['FR', 'IT', 'ES'];
  const CNAME = { FR: 'France', IT: 'Italy', ES: 'Spain' };
  const fmt = n => n.toLocaleString('en-GB');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const fmtK = n => (n / 1000).toFixed(1) + 'k'; // 39804 -> "39.8k"
  const ph = t => `<span class="ph" title="Illustrative, not measured for this track">${t || 'example'}</span>`;
  const LOGO = '/artists/logo.png';
  const totalLib = CC.reduce((a, c) => a + S.base.libraries[c], 0);

  /* A report section: title column + content column. plan = which plan includes it. */
  function sec(id, title, lead, meta, body, locked) {
    return `<section class="rs${locked ? ' locked' : ''}" id="${id}"><div class="rs-side"><h3>${title}</h3>${lead ? `<p>${lead}</p>` : ''}
      ${meta ? `<div class="rs-meta">${meta}</div>` : ''}${locked ? '<p class="lock">Upload the file to unlock</p>' : ''}</div>
      <div class="rs-body"${locked ? ' aria-disabled="true"' : ''}>${body}</div></section>`;
  }
  const thin = (where, extra) => `<div class="thin"><strong>Not enough listeners yet in ${where}.</strong>
    This grows as MusicDude grows. We show a group once it has at least ${MIN_PEOPLE} people${extra ? '. ' + extra : '.'}</div>`;
  const tabs = (id, items, sel) => `<div class="tabs" role="tablist" data-tabs="${id}">${items.map(([k, l]) =>
    `<button role="tab" aria-selected="${k === sel}" data-k="${k}">${l}</button>`).join('')}<span class="ink"></span></div>`;
  const bar = (label, share, shown, scale = 1) => `<div class="bar"><span class="t">${esc(label)}</span><span class="track"><i style="width:${Math.min(100, share * scale)}%"></i></span><span class="v">${shown}</span></div>`;

  /* ── Sound map (real: PCA of the audio vectors) ── */
  function soundMap({ annotate = false, ripple = false, W = 600, H = 400 } = {}) {
    const M = SOUND_MAP, P = 12, [ux, uy] = M.you;
    const x = v => P + v * (W - 2 * P), y = v => P + v * (H - 2 * P);
    const d = ([a, b]) => Math.hypot(a - ux, b - uy);
    const dot = (p, r, fill, op) => `<circle cx="${x(p[0]).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="${r}" fill="${fill}"${op ? ` fill-opacity="${op}"` : ''}${ripple ? ` style="animation-delay:${(d(p) * 1.6).toFixed(2)}s"` : ''}/>`;
    let s = M.tracks.map(p => dot(p, 2.2, '#2D3A50')).join('') + M.near.map(p => dot(p, 2.6, '#59C7FF', .65)).join('');
    const yx = x(ux), yy = y(uy);
    s += `<circle cx="${yx}" cy="${yy}" r="12" fill="none" stroke="#F2C46D" stroke-width="1.5"${ripple ? ' class="me" style="animation-delay:0s"' : ''}/><circle cx="${yx}" cy="${yy}" r="5" fill="#F2C46D"/>`;
    if (annotate) {
      const marks = [[0, 'Annalisa'], [10, 'Aitana'], [9, 'Alice et Moi'], [3, 'Chlöe Howl']];
      const lx = yx + 150;
      marks.forEach(([i, name], k) => {
        const p = M.near[i], px = x(p[0]), py = y(p[1]), ly = yy - 120 + k * 30;
        s += `<line x1="${px}" y1="${py}" x2="${lx - 6}" y2="${ly - 4}" stroke="#7F91AE" stroke-width=".75"/><circle cx="${px}" cy="${py}" r="3.2" fill="#59C7FF"/>
          <text x="${lx}" y="${ly}" fill="#A6B4CB" font-size="13" font-family="Inter, sans-serif" paint-order="stroke" stroke="#080B12" stroke-width="4">${esc(name)}</text>`;
      });
      s += `<text x="${yx}" y="${yy + 34}" fill="#F2C46D" font-size="14" font-weight="600" text-anchor="middle" font-family="Inter, sans-serif" paint-order="stroke" stroke="#080B12" stroke-width="5">Your track</text>`;
    }
    return `<svg class="chart${ripple ? ' ripple' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sound map: your track sits in a dense cluster of similar-sounding tracks, next to Annalisa, Aitana, Alice et Moi and Chlöe Howl">${s}</svg>`;
  }
  const mapLegend = `<div class="legend"><span><i style="background:#F2C46D"></i>Your track</span><span><i style="background:#59C7FF"></i>Its 300 closest sound-alikes</span><span><i style="background:#2D3A50"></i>A sample of everything else</span></div>`;

  /* ── Core ── */
  function profile() {
    const p = S.profile;
    const figs = [['Mood', p.mood, p.moodNote], ['Energy', p.energy, 'a full, driving mix'], ['Brightness', p.brightness.toFixed(2), `brighter than ${p.brightnessPct}% of tracks`],
      ['Tempo', `${p.bpm} BPM`, `laid-back; faster than only ${p.tempoPct}%`], ['Era feel', '2020s', `${p.era.split[0][1]}% of its closest sound-alikes are from the 2020s`], ['Key', p.key, 'from the preview']];
    return sec('sec-profile', 'Sound profile', 'Read from the audio itself, not from tags or playlists.', `Compared with ${fmtK(stats.tracksAnalysed)} analysed tracks. Free.`,
      `<dl class="figs">${figs.map(([l, v, n]) => `<div class="fig"><dt>${l}</dt><dd class="num">${v}</dd><small>${n}</small></div>`).join('')}</dl>
       <div><p class="small slate" style="margin-bottom:12px">How its closest sound-alikes are tagged</p>
         <div class="bars">${p.tags.map(([t, n]) => bar(t, n / p.neighbours * 100, Math.round(n / p.neighbours * 100) + '%', 4)).join('')}</div></div>`);
  }
  function market(opts = {}) {
    const m = S.market;
    const lanes = m.lanes.map(([g, , , i]) => {
      const w = Math.min(Math.abs(i - 1) * 50, 50);
      return `<div class="lane"><span>${g}</span><span class="axis"><i class="${i >= 1 ? 'open' : 'crowd'}" style="width:${w}%"></i></span><span class="v">${i.toFixed(2)}×</span></div>`;
    }).join('');
    return sec('sec-market', 'Market position', 'Where your track sits, how busy that spot is, and how it fits what people in France, Italy and Spain keep.',
      `${fmtK(stats.tracksAnalysed)} tracks; libraries of ${totalLib} people in FR, IT and ES. Summary free, details in the full report.`,
      `${opts.summary ? '<p class="slate">Your track on the sound map is at the top of this page.</p>' : `<div>${soundMap({ annotate: true })}${mapLegend}</div>`}
       <div class="fitrow">${m.fit.map(f => `<div><div class="x${f.index < .8 ? ' lo' : ''}">${f.index.toFixed(1)}×</div><div class="c">${CNAME[f.cc]}</div>
         <p>${f.share}% of their tracks sound like yours, against 5.0% expected. ${f.of} people.</p></div>`).join('')}</div>
       ${opts.summary ? '' : `<div><h4 style="margin-bottom:12px">Closest by sound</h4><ul class="rows">${m.closest.slice(0, 6).map(([a, t, s]) =>
         `<li><span class="grow"><span class="t1">${esc(a)}</span> <span class="t2">${esc(t)}</span></span><span class="end">${Math.round(s * 100)}% alike</span></li>`).join('')}</ul></div>
       <div class="figs" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)"><div class="fig"><dt>Crowding</dt><dd>Busier than ${m.crowdPct}%</dd>
         <small>Many tracks already sound like yours. Stand out with the story and the visuals.</small></div>
         <div class="fig"><dt>Open and crowded lanes nearby</dt><small style="margin:4px 0 12px">Right of the line: listeners keep more of it than exists.</small><div class="lanes">${lanes}</div></div></div>`}`);
  }
  function countryPane(cc) {
    const c = S.countries[cc];
    if (c.segment < MIN_PEOPLE) return thin(c.name);
    return `<div class="pane"><div class="bars">${c.artists.map(([a, n]) => bar(a, n / c.segment * 100, Math.round(n / c.segment * 100) + '%', 3)).join('')}</div>
      <p class="micro" style="margin-top:12px">Share of the ${c.segment} people in ${c.name} who keep your sound and play each artist. Artists with fewer than 3 are left out.</p></div>`;
  }
  function soundsLike() {
    const ints = [...new Set(CC.flatMap(cc => S.countries[cc].artists.slice(0, 5).map(a => a[0])))];
    return sec('sec-artists', 'Sounds-like artists, by country', 'Artists with your sound that people in each country already play. Use them as ad interests and as your pitch list.',
      `France ${S.countries.FR.segment}, Italy ${S.countries.IT.segment}, Spain ${S.countries.ES.segment} people.`,
      `${tabs('artists', CC.map(c => [c, CNAME[c]]), 'FR')}<div data-pane="artists">${countryPane('FR')}</div>
       <div class="figs" style="grid-template-columns:1fr 1fr"><div class="fig"><dt>Ad interests</dt><dd style="font:400 1rem/1.6 var(--body)">${ints.map(esc).join(', ')}</dd></div>
         <div class="fig"><dt>Peers to pitch alongside</dt><dd style="font:400 1rem/1.6 var(--body)">${S.peers.map(esc).join(', ')}</dd><small>Closest by sound and nearer your size.</small></div></div>`);
  }
  function idols() {
    const diff = r => {
      const t = S.profile.bpm - r.bpm, b = -r.dBright;
      const tempo = Math.abs(t) < 3 ? 'same tempo' : `${Math.abs(t)} BPM ${t > 0 ? 'faster' : 'slower'}`;
      const bright = Math.abs(b) < .05 ? 'just as bright' : b > 0 ? 'brighter' : 'darker';
      return `Yours is ${tempo}, ${bright}, same ${r.mood.toLowerCase()} mood.`;
    };
    return sec('sec-idols', 'Sound like your idols?', 'Add up to 3 reference tracks. We say how close you are and what differs.', 'Closeness, tempo and brightness from the audio.',
      `<ul class="rows">${S.idols.refs.map(r => `<li style="align-items:center"><span class="grow"><span class="t1">${esc(r.artist)}</span> <span class="t2">${esc(r.title)}</span>
        <div class="small slate">${diff(r)}</div></span><span style="font:700 1.75rem/1 var(--display)" class="num">${Math.round(r.sim * 100)}%</span></li>`).join('')}</ul>
       <div><button class="textlink" data-toast="Not in the sample. Available at launch.">Change reference tracks</button></div>`);
  }

  /* ── Actions ── */
  const linkScan = () => S.track.source === 'link';
  function mix() {
    const m = S.mix, sp = m.targets[0];
    return sec('sec-mix', 'Mix check', 'Loudness, dynamics and brightness against the tracks that sound like yours.', `Needs an uploaded file. ${ph()}`,
      `<dl class="figs">
        <div class="fig"><dt>Loudness</dt><dd class="num">${m.lufs} LUFS</dd><small>sound-alikes: ${m.alikeLufs} LUFS</small></div>
        <div class="fig"><dt>Dynamics</dt><dd class="num">${m.plr} dB</dd><small>sound-alikes: ${m.alikePlr} dB; you have more room to breathe</small></div>
        <div class="fig"><dt>Brightness</dt><dd class="num">${m.centroid} kHz</dd><small>sound-alikes: ${m.alikeCentroid} kHz; a touch darker</small></div></dl>
       <p style="max-width:38rem">Spotify will turn you down by about <b class="num">${Math.round(sp[1] - m.lufs) * -1} dB</b>, and your sound-alikes by more, so you won't sound quieter next to them. No need to push the master harder.</p>
       <ul class="rows">${m.targets.map(([n, t]) => `<li><span class="grow">${n}</span><span class="end">plays at ${t} LUFS, turns you down ${(m.lufs - t).toFixed(1)} dB</span></li>`).join('')}</ul>`, linkScan());
  }
  function waveSvg() {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const D = S.durationSec, h = S.hook, W = 860, H = 140, bw = W / D;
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
  function hook() {
    const h = S.hook;
    return sec('sec-hook', 'Hook finder', 'The most distinctive 15–30 seconds of your track, ready for TikTok and Reels.', `A link gives us the 30-second preview; an upload gives the full track. ${ph('timestamps')}`,
      `<div><div class="stamp">${mmss(h.start)}–${mmss(h.end)}</div><p class="slate" style="margin-top:8px;max-width:36rem">${h.why}</p></div>
       ${waveSvg()}
       <p class="small slate">Use ${mmss(h.start)}–${mmss(h.end)} for TikTok and Reels. Second choices: ${h.alt.map(([a, b]) => `${mmss(a)}–${mmss(b)}`).join(' and ')}.</p>`, linkScan());
  }
  function single() {
    const rows = S.single, score = r => CC.reduce((a, c) => a + r.fit[c], 0) - r.crowd / 100;
    const best = rows.reduce((b, r) => score(r) > score(b) ? r : b, rows[0]);
    const cell = v => `<span class="${v >= 1.2 ? 'hi' : v < .8 ? 'lo' : ''}">${v.toFixed(1)}×</span>`;
    return sec('sec-single', 'Which song should be my single?', 'Upload 2–5 demos. Each uses one track from your plan. We compare them market by market.', 'Demo 1 is the real scan; the other two are placeholders.',
      `<div class="tablewrap"><table class="cmp"><thead><tr><th>Track</th><th>Mood</th><th>BPM</th><th>France</th><th>Italy</th><th>Spain</th><th>Crowding</th></tr></thead><tbody>
       ${rows.map(r => `<tr class="${r === best ? 'pick' : ''}"><td><b>${esc(r.name)}</b> <span class="muted small">${r.note}</span>${r.real ? '' : ' ' + ph()}</td><td>${r.mood}</td><td>${r.bpm}</td>
         ${CC.map(c => `<td>${cell(r.fit[c])}</td>`).join('')}<td>${r.crowd}%</td></tr>`).join('')}</tbody></table></div>
       <p style="max-width:40rem">Lead with <b>${esc(best.name)}</b>: twice the expected pull in France and solid in Spain. Keep <b>Night Bus</b> for Italy, where it fits best and its spot is least crowded.</p>
       <div><button class="textlink" data-toast="Not in the sample. Available at launch.">Upload demos</button></div>`);
  }
  function playlistsPane(cc) {
    return `<ul class="rows pane">${S.playlists[cc].map(p => `<li><span class="grow"><a class="t1" href="https://www.deezer.com/playlist/${p.id}" target="_blank" rel="noopener">${esc(p.title)}</a>
      <div class="t2">${esc(p.by)}. ${p.match} of its ${p.of} tracks share your sound.</div></span><span class="end">${fmt(p.fans)} fans</span></li>`).join('')}</ul>`;
  }
  function playlists() {
    return sec('sec-playlists', 'Playlists to pitch', 'Public playlists that already carry your sound, biggest audience first.', 'Deezer public playlists, 282 checked. Found through French, Italian and Spanish searches; Deezer doesn’t publish a playlist’s country.',
      `${tabs('pl', CC.map(c => [c, CNAME[c]]), 'FR')}<div data-pane="pl">${playlistsPane('FR')}</div>`);
  }
  function pitch() {
    return sec('sec-pitch', 'Your pitch, written', 'Built from your analysis. Pick who it’s for, copy it, make it yours.', 'Written from the sections above.',
      `${tabs('pitch', [['curator', 'Playlist curator'], ['editorial', 'Spotify editorial'], ['press', 'Press and blogs']], 'curator')}
       <div class="pitchtext" data-pane="pitch">${esc(S.pitch.curator)}</div>
       <div><button class="btn sm line" data-copy>Copy pitch</button></div>`);
  }
  function plan() {
    const P = S.plan;
    return sec('sec-plan', 'Release plan', 'Four weeks, from first pitch to the week after release.', 'Budget split follows your market fit; posting times follow when MusicDude listeners listen (24 people).',
      `<div class="figs" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)"><div class="fig"><dt>Release</dt><dd>${P.releaseDay.split(',')[0]}</dd><small>${P.releaseDay.split(',')[1].trim()}, when new-music lists refresh</small></div>
         <div class="fig"><dt>Ad budget</dt><div class="split" style="margin:14px 0 10px">${P.budget.map(([, v]) => `<i style="flex:${v}"></i>`).join('')}</div>
           <small>${P.budget.map(([c, v]) => `${CNAME[c]} ${v}%`).join(', ')}</small></div></div>
       <ol class="timeline">${P.weeks.map(([w, items]) => `<li><b>${w}</b><ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></li>`).join('')}</ol>`);
  }

  /* Vertical frames */
  function cardXY([a, b]) { const [ux, uy] = SOUND_MAP.you; return [50 + (a - ux) * 190, 60 + (b - uy) * 190]; }
  function stars() {
    const [cx, cy] = cardXY(SOUND_MAP.you);
    let seed = 3; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return `<svg class="stars" viewBox="0 0 100 178" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SOUND_MAP.near.map(p => { const [a, b] = cardXY(p); return `<circle cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="${(.3 + r() * .5).toFixed(2)}" fill="#59C7FF" fill-opacity=".7"/>`; }).join('')}<circle cx="${cx}" cy="${cy}" r="1.8" fill="#F2C46D"/></svg>`;
  }
  function cardInner() {
    const p = S.profile, t = S.track;
    return `${stars()}<div class="t">${esc(t.title)}</div><div class="a">${esc(t.artist)}</div><div class="big">${p.mood}.</div>
      <div class="kv"><span>Tempo</span><b>${p.bpm} BPM, laid-back</b></div><div class="kv"><span>Brighter than</span><b>${p.brightnessPct}% of tracks</b></div>
      <div class="kv"><span>Sounds like</span><b>Annalisa, Alice et Moi</b></div><div class="kv"><span>Strongest market</span><b>France, 2.0×</b></div>
      <div class="foot"><img src="${LOGO}" alt="">MusicDude for Artists</div>`;
  }
  function teaser(pro) {
    const h = S.hook;
    return sec('sec-teaser', 'Teaser video', `A 9:16 clip of your hook (${mmss(h.start)}–${mmss(h.end)}) in your sound card’s look, ready to post.`, 'Pro.',
      `<div class="frames"><div class="vframe${pro ? '' : ' locked-frame'}" id="teaser">${stars()}<div class="t">${esc(S.track.title)}</div><div class="a">${esc(S.track.artist)}</div>
         <div class="big" style="font-size:2rem">${mmss(h.start)}</div><div class="prog"><i></i></div><div class="foot"><img src="${LOGO}" alt="">MusicDude for Artists</div></div>
       <div class="side-note">${pro ? `<button class="btn" data-play>Play preview</button>` : `<p><b>Teaser videos come with Pro.</b></p><p class="slate">You get one for every track you scan, cut to your hook, with your title and sound.</p><div><a class="btn" href="#plan">See Pro</a></div>`}</div></div>`);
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
    const W = 600, H = 220, P = 32, w = S.watch, n = w.months.length;
    const x = i => P + i * (W - 2 * P - 30) / (n - 1), y = v => H - P - (v - .3) / 2 * (H - 2 * P);
    const col = { FR: '#59C7FF', ES: '#3781FC', IT: '#7F91AE' };
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Market fit per country over six months">
      <line x1="${P}" x2="${W - P - 30}" y1="${y(1)}" y2="${y(1)}" stroke="#2D3A50" stroke-dasharray="3 5"/><text x="${P}" y="${y(1) - 8}" fill="#7F91AE" font-size="11" font-family="Inter">average</text>
      ${CC.map(c => `<polyline fill="none" stroke="${col[c]}" stroke-width="2" stroke-linejoin="round" points="${w.fit[c].map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>
        <text x="${x(n - 1) + 8}" y="${y(w.fit[c][n - 1]) + 4}" fill="${col[c]}" font-size="12" font-family="Inter">${CNAME[c]}</text>`).join('')}
      ${w.months.map((m, i) => `<text x="${x(i)}" y="${H - 6}" fill="#7F91AE" font-size="11" text-anchor="middle" font-family="Inter">${m}</text>`).join('')}</svg>`;
  }
  function watch() {
    return sec('sec-watch', 'Market watch', 'Your reports keep updating. Every month we re-scan and tell you what moved.', `Pro. ${ph('trend and alerts')}`,
      `${watchSvg()}<ul class="rows">${S.watch.alerts.map(([, t, d]) => `<li><span class="grow"><span class="t1">${t}</span><div class="small slate">${d}</div></span></li>`).join('')}</ul>`);
  }

  /* ── Grows with our listeners ── */
  function fan() {
    const f = S.fan;
    return sec('sec-fan', 'Meet your future fan', 'Not a made-up persona: what the people who keep your sound have in common.', `${f.segment} people in ${f.country}; listening times from 24 people.`,
      `<p style="font:700 clamp(1.5rem,2.6vw,2rem)/1.3 var(--display);letter-spacing:-.02em;max-width:36rem">Lives in ${f.country}. Already keeps ${f.alsoPlays.slice(0, 3).join(', ')} in the same library. Hears this sound as ${f.hears.join(' and ')}.</p>
       <dl class="figs"><div class="fig"><dt>Listens most</dt><dd style="font-size:1.25rem">Weekdays ${f.peaks.weekday}</dd><small>weekends around ${f.peaks.weekend}</small></div>
         <div class="fig"><dt>Also plays</dt><dd style="font-size:1.25rem">${f.alsoPlays[3]}</dd><small>and the three above</small></div>
         <div class="fig"><dt>Keeps your sound</dt><dd class="num" style="font-size:1.25rem">${f.keeps}%</dd><small>of people in ${f.country} with libraries here</small></div></dl>
       <p class="micro">We don’t collect age or gender, so we don’t guess them.</p>`);
  }
  function heatGrid(vals) {
    const max = Math.max(...vals), days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    let h = '<div class="lbl"></div>' + Array.from({ length: 24 }, (_, i) => `<div class="hr">${i % 6 === 0 ? i : ''}</div>`).join('');
    days.forEach((d, di) => { h += `<div class="lbl">${d}</div>`; for (let hr = 0; hr < 24; hr++) { const v = vals[di * 24 + hr] / max; h += `<div title="${d} ${hr}:00" style="background:${v < .02 ? '#111722' : `rgba(89,199,255,${(.08 + v * .85).toFixed(2)})`}"></div>`; } });
    return `<div class="heat" role="img" aria-label="Listening by weekday and hour">${h}</div>`;
  }
  function timesPane(k) {
    if (k === 'ALL') return `<div class="pane">${heatGrid(S.listening.heatLive)}<p class="micro" style="margin-top:12px">All live listening on MusicDude, any music: ${S.base.livePeople} people, ${fmt(S.base.livePlays)} plays, in each person’s local time. Context until your sound has enough listeners of its own.</p></div>`;
    return thin(CNAME[k], `${S.listening.soundAlikePeople} people across all countries have played sound-alike tracks so far.`);
  }
  function listening() {
    return sec('sec-times', 'When people listen to this kind of music', 'Real plays of tracks like yours, by hour and weekday.', `${S.listening.soundAlikePeople} people so far.`,
      `${tabs('times', [...CC.map(c => [c, CNAME[c]]), ['ALL', 'All live listening']], 'FR')}<div data-pane="times">${timesPane('FR')}</div>`);
  }
  function moods() {
    const M = S.moods;
    return sec('sec-moods', 'How people hear it', 'Mood votes from real listeners on tracks that sound like yours.', `${M.votes} votes from ${M.people} people on ${M.tracks} tracks. Not enough per country yet.`,
      `<div class="bars">${M.split.map(([m, n]) => bar(m, n / M.votes * 100, Math.round(n / M.votes * 100) + '%', 2.5)).join('')}</div>
       <p style="max-width:36rem">Our audio model hears your track as <span class="you">warm</span>. People hear this sound as euphoric and energetic first. Lean on that in captions.</p>`);
  }

  /* ── Trivia + coming soon ── */
  function trivia() {
    const T = S.trivia;
    return sec('sec-trivia', 'Featured in MusicDude trivia', `For ${T.days} days your track plays in daily trivia rounds, always labelled “Featured new artist”. Only people who chose to play hear it.`, `Pro. Results are ${ph('placeholders')}`,
      `<dl class="figs"><div class="fig"><dt>Players who heard it</dt><dd class="num">${fmt(T.players)}</dd><small>${fmt(T.rounds)} rounds</small></div>
         <div class="fig"><dt>Knew it already</dt><dd class="num">${T.recognised}%</dd><small>you’re new to most of them</small></div>
         <div class="fig"><dt>Guessed warm</dt><dd class="num">${T.moodGuess[0][1]}%</dd><small>then euphoric, ${T.moodGuess[1][1]}%</small></div></dl>
       <div class="bars">${T.moodGuess.map(([m, n]) => bar(m, n, n + '%', 2)).join('')}</div>
       <p class="micro">So far ${fmt(stats.triviaPlayers)} people have finished ${fmt(stats.triviaGames)} trivia games on MusicDude.</p>`);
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
    const panes = { artists: countryPane, pl: playlistsPane, times: timesPane, pitch: k => esc(S.pitch[k]) };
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
    SOUND_MAP.near.forEach(pt => { const [a, b] = cardXY(pt); g.beginPath(); g.arc(a * k, b * k, 3 + r() * 5, 0, 7); g.fill(); });
    const [ya, yb] = cardXY(SOUND_MAP.you); g.fillStyle = '#F2C46D'; g.beginPath(); g.arc(ya * k, yb * k, 19, 0, 7); g.fill();
    const D = '"Wix Madefor Display", sans-serif', B = 'Inter, sans-serif';
    g.fillStyle = '#F4F7FF'; g.font = `700 104px ${D}`; g.fillText(t.title, 86, 220);
    g.fillStyle = '#A6B4CB'; g.font = `400 46px ${B}`; g.fillText(t.artist, 86, 292);
    g.fillStyle = '#F2C46D'; g.font = `700 230px ${D}`; g.fillText(p.mood + '.', 76, 1180);
    [['Tempo', `${p.bpm} BPM, laid-back`], ['Brighter than', `${p.brightnessPct}% of tracks`], ['Sounds like', 'Annalisa, Alice et Moi'], ['Strongest market', 'France, 2.0×']].forEach(([l, v], i) => {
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
  function pricing(cta) {
    return `<div class="price-grid">${PRICING.tiers.map(t => `<div class="tier${t.id === 'pro' ? ' pro' : ''}"><h4>${t.name}</h4>
      <div class="amt"><b data-price="${t.id}">${t.price}</b><span data-per="${t.id}">${t.per}</span></div>
      ${t.yearly ? `<div class="billing" role="group" aria-label="Billing"><button type="button" aria-pressed="true" data-bill="m">Monthly</button><button type="button" aria-pressed="false" data-bill="y">Yearly, €69</button></div>` : ''}
      <ul>${t.items.map(i => `<li>${i}</li>`).join('')}</ul><a class="btn${t.id === 'pro' ? '' : ' line'}" href="${cta}?plan=${t.id}">${t.cta}</a></div>`).join('')}</div>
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
