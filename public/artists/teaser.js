// @ts-nocheck  (plain browser script, like report.js; not part of the TS build)
/* The Pro teaser video, v2 (owner approved 2026-12-03; the HyperFrames sample is in
 * musicdude-store-assets/teaser-sample/project). 1080 × 1920, 15 s:
 * - a flight from the centre of the galaxy (the sound map in 3D) to the track's amber star: energy sets left or
 *   right, brightness up or down; the star pulses once when the camera spots it. A compass bottom right shows the
 *   track (amber) and us (red) moving from the centre in step with the flight;
 * - the cover grows out of the star (no picture: an amber disc), then title, artist, hook, BPM · mood and
 *   brightness come in line by line, and the MusicDude for Artists mark ends it.
 * draw(g, sec, k) depends only on the time, so the report's preview and the recording draw the same frames.
 * Also here: the picture box (a cover or photo, kept per scan in this browser's IndexedDB, never uploaded) and the
 * cover art embedded in an uploaded file (ID3, FLAC, MP4, WAV). window.MDTeaser. */
(function () {
  const T = (s, v) => (window.mdT ? window.mdT(s, v) : v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s);
  const W = 1080, H = 1920, F = 1000, DUR = 15, K = 3600, D_END = 600, T_ARRIVE = 6.6, POSTER = 12.6;
  const FONT_D = '"Wix Madefor Display", "Segoe UI", system-ui, sans-serif', FONT_B = 'Inter, "Segoe UI", system-ui, sans-serif';
  const COVER = { x: 340, y: 520, size: 440, r: 32 }; // the cover's centre: where the camera frames the star
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const smoother = x => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
  const mix = (a, b, k) => a + (b - a) * k;
  const p2out = x => 1 - (1 - x) ** 3, p3out = x => 1 - (1 - x) ** 4, sineIO = x => -(Math.cos(Math.PI * x) - 1) / 2; // GSAP power2/3.out, sine.inOut
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  let blurOk = null; // canvas filter (not in every Safari): without it the lines only fade and rise
  const canBlur = () => {
    if (blurOk === null) { const g = canvas(1, 1).getContext('2d'); blurOk = 'filter' in g && ((g.filter = 'blur(2px)'), g.filter === 'blur(2px)'); }
    return blurOk;
  };
  function rrect(g, x, y, w, h, r) {
    g.beginPath();
    if (g.roundRect) { g.roundRect(x, y, w, h, r); return; }
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  /** The track on the sound map, -1…1 each way. x: energy (its percentile; an older report's label as the sample
   *  maps "energetic", 0.72), y: brightness (brighter than N% → (N/100 − 0.5) × 2). */
  function mapXY(p) {
    p = p || {};
    const pc = v => (typeof v === 'number' && isFinite(v) ? (clamp(v, 0, 100) / 100 - 0.5) * 2 : null);
    const label = { high: 0.72, medium: 0, low: -0.72 }[String(p.energy || '').toLowerCase()];
    const x = pc(p.energyPct) ?? label ?? 0, y = pc(p.brightnessPct) ?? 0;
    return { x: clamp(x, -0.92, 0.92), y: clamp(y, -0.92, 0.92) };
  }

  // ---- text: measured with the loaded web fonts, broken to fit, drawn once into its own canvas ----
  const mg = canvas(1, 1).getContext('2d');
  function textW(font, ls, s) { mg.font = font; if ('letterSpacing' in mg) mg.letterSpacing = ls + 'px'; return mg.measureText(s).width; }
  function ellipsize(font, ls, s, width) {
    if (textW(font, ls, s) <= width) return s;
    while (s.length > 1 && textW(font, ls, s.replace(/[\s,;:(\[–-]+$/, '') + '…') > width) s = s.slice(0, -1);
    return s.replace(/[\s,;:(\[–-]+$/, '') + '…';
  }
  function wrap(font, ls, s, width, max) {
    const lines = [];
    let line = '';
    for (const w of String(s).split(/\s+/).filter(Boolean)) {
      const next = line ? line + ' ' + w : w;
      if (!line || textW(font, ls, next) <= width) line = next; else { lines.push(line); line = w; }
    }
    if (line) lines.push(line);
    const fits = lines.length <= max && lines.every(l => textW(font, ls, l) <= width);
    const kept = lines.slice(0, max);
    if (lines.length > max) kept[max - 1] += '…';
    return { fits, lines: kept.map(l => ellipsize(font, ls, l, width)) };
  }
  // A block of lines: CSS-like line boxes (the glyphs centred in each line's height), padded for the blur.
  const PAD = 28;
  function textSprite(lines, font, ls, color, lh) {
    const w = Math.max(...lines.map(l => textW(font, ls, l)), 1), c = canvas(w + 2 * PAD, lines.length * lh + 2 * PAD), g = c.getContext('2d');
    g.font = font; if ('letterSpacing' in g) g.letterSpacing = ls + 'px';
    g.fillStyle = color; g.textBaseline = 'alphabetic';
    lines.forEach((l, i) => {
      const m = g.measureText(l), px = parseFloat(font.split(' ')[1]);
      const asc = m.fontBoundingBoxAscent ?? px * 0.97, desc = m.fontBoundingBoxDescent ?? px * 0.24;
      g.fillText(l, PAD, PAD + i * lh + (lh - asc - desc) / 2 + asc);
    });
    return { c, h: lines.length * lh };
  }
  const TEXT_W = 660, LEFT = 120;
  function titleSprite(s) {
    const f = px => [`700 ${px}px ${FONT_D}`, -0.03 * px];
    for (let px = 92; px >= 72; px -= 4) { const [font, ls] = f(px); if (textW(font, ls, s) <= TEXT_W) return textSprite([s], font, ls, '#F4F7FF', px * 1.05); }
    let r = null, px = 80;
    for (; px >= 56; px -= 4) { const [font, ls] = f(px); r = wrap(font, ls, s, TEXT_W, 2); if (r.fits) break; }
    px = Math.max(px, 56);
    const [font, ls] = f(px);
    return textSprite(r.lines, font, ls, '#F4F7FF', px * 1.05);
  }
  function lineSprite(s, weight, px0, color, lhK) {
    let px = px0;
    while (px > px0 * 0.8 && textW(`${weight} ${px}px ${FONT_B}`, 0, s) > TEXT_W) px -= 1;
    const font = `${weight} ${px}px ${FONT_B}`;
    return textSprite([ellipsize(font, 0, s, TEXT_W)], font, 0, color, px0 * lhK);
  }
  let logoP = null;
  const logo = () => (logoP ||= new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = '/artists/logo.png'; }));
  function markSprite(img) {
    const font = `700 30px ${FONT_D}`, ls = -0.3, a = 'MusicDude', b = ' for Artists';
    const wa = textW(font, ls, a), wb = textW(font, ls, b), c = canvas(52 + 16 + wa + wb + 2 * PAD, 52 + 2 * PAD), g = c.getContext('2d');
    if (img) { g.save(); rrect(g, PAD, PAD, 52, 52, 14); g.clip(); g.drawImage(img, PAD, PAD, 52, 52); g.restore(); }
    g.font = font; if ('letterSpacing' in g) g.letterSpacing = ls + 'px';
    const m = g.measureText(a), asc = m.fontBoundingBoxAscent ?? 29, desc = m.fontBoundingBoxDescent ?? 7, base = PAD + 26 + (asc - desc) / 2;
    g.fillStyle = '#F4F7FF'; g.fillText(a, PAD + 68, base);
    g.fillStyle = '#A6B4CB'; g.fillText(b, PAD + 68 + wa, base);
    return { c, h: 52 };
  }

  // ---- the picture: cover-fit in a square, moved by its centre (cx, cy: 0…1 of the picture) and zoomed ----
  function fitPic(img, pic, size) {
    const w = img.width, h = img.height, s = Math.max(size / w, size / h) * clamp(pic.zoom || 1, 1, 3);
    const vw = size / s, vh = size / s;
    const cx = clamp(pic.cx ?? 0.5, vw / w / 2, 1 - vw / w / 2), cy = clamp(pic.cy ?? 0.5, vh / h / 2, 1 - vh / h / 2);
    return { s, sx: cx * w - vw / 2, sy: cy * h - vh / 2, vw, vh, cx, cy };
  }
  function drawPic(g, pic, x, y, size, r) {
    const f = fitPic(pic.img, pic, size);
    g.save(); rrect(g, x, y, size, size, r); g.clip();
    g.drawImage(pic.img, f.sx, f.sy, f.vw, f.vh, x, y, size, size);
    g.restore();
  }
  // Only the shadow of a shape: the shape itself is drawn far off the canvas.
  function shadowOnly(g, color, blur, dy, path) {
    g.save(); g.shadowColor = color; g.shadowBlur = blur; g.shadowOffsetX = 10000; g.shadowOffsetY = dy;
    g.translate(-10000, 0); path(); g.fillStyle = '#000'; g.fill(); g.restore();
  }
  const CP = 170; // room around the cover for its glow and shadow
  function coverSprite(pic) {
    const S = COVER.size, c = canvas(S + 2 * CP, S + 2 * CP), g = c.getContext('2d');
    if (pic) {
      // the sample's box-shadow: a 1.5-px amber ring, an amber glow (70 px, spread 6), a soft drop shadow
      shadowOnly(g, 'rgba(0,0,0,.55)', 80, 30, () => rrect(g, CP, CP, S, S, COVER.r));
      shadowOnly(g, 'rgba(242,196,109,.26)', 70, 0, () => rrect(g, CP - 6, CP - 6, S + 12, S + 12, COVER.r + 6));
      g.fillStyle = '#080B12'; rrect(g, CP, CP, S, S, COVER.r); g.fill();
      drawPic(g, pic, CP, CP, S, COVER.r);
      g.strokeStyle = 'rgba(242,196,109,.42)'; g.lineWidth = 1.5; rrect(g, CP - 0.75, CP - 0.75, S + 1.5, S + 1.5, COVER.r + 0.75); g.stroke();
    } else discArt(g, CP + S / 2, CP + S / 2, 1);
    return c;
  }
  // No picture: the star itself becomes the visual, an amber disc with the report's "your track" ring.
  function discArt(g, cx, cy, k) {
    const R = 132 * k;
    let gr = g.createRadialGradient(cx, cy, 0, cx, cy, R * 2.4); // the halo, as the star's
    gr.addColorStop(0, 'rgba(242,196,109,.34)'); gr.addColorStop(0.45, 'rgba(242,196,109,.12)'); gr.addColorStop(1, 'rgba(242,196,109,0)');
    g.fillStyle = gr; g.fillRect(cx - R * 2.4, cy - R * 2.4, R * 4.8, R * 4.8);
    gr = g.createRadialGradient(cx, cy, 0, cx, cy, R); // the core: warm white to amber, a soft rim
    gr.addColorStop(0, '#FFF6E0'); gr.addColorStop(0.4, '#F9DFA6'); gr.addColorStop(0.85, '#F2C46D'); gr.addColorStop(1, 'rgba(242,196,109,.75)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(242,196,109,.38)'; g.lineWidth = 1.5 * k; g.beginPath(); g.arc(cx, cy, R + 44 * k, 0, Math.PI * 2); g.stroke();
  }

  /* ---- the scene ----
   * d: { map: {x, y}, title, artist, hook (or null: link scans), fact (BPM · mood), bright, labels: {calm, energetic,
   * bright, dark}, pic: { img, cx, cy, zoom } or null }. Returns { draw(g, sec, k) }: k = the canvas width / 1080. */
  async function build(d) {
    const text = [d.title, d.artist, d.hook, d.fact, d.bright, ...Object.values(d.labels || {}), 'MusicDude for Artists'].filter(Boolean).join(' ');
    if (document.fonts) await Promise.all([`700 92px ${FONT_D}`, `400 44px ${FONT_B}`, `700 34px ${FONT_B}`].map(f => document.fonts.load(f, text))).catch(() => { });
    const img = await logo();
    const MAP = d.map || { x: 0, y: 0 };
    const S = [MAP.x * K, MAP.y * K, 3000], SLEN = Math.hypot(S[0], S[1], S[2]), PEND = S.map(v => v * (1 - D_END / SLEN));
    const yaw0 = Math.atan2(S[0], S[2]) * 0.5, pitch0 = Math.atan2(S[1], Math.hypot(S[0], S[2])) * 0.5; // the star in view from the start

    // seeded points (mulberry32), as the sample
    let a = 5095;
    const R = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let q = Math.imul(a ^ (a >>> 15), 1 | a); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
    const gauss = () => { let u = 0, v = 0; while (u === 0) u = R(); while (v === 0) v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const COLORS = [[89, 199, 255], [55, 129, 252], [166, 180, 203]];
    const pts = [];
    const add = (x, y, z, kind) => {
      const c = R(), col = kind === 2 ? 0 : c < 0.58 ? 0 : c < 0.84 ? 1 : 2;
      pts.push({ x, y, z, kind, col, a: kind === 3 ? 0.28 + 0.3 * R() : 0.34 + 0.32 * R(), ph: R() * Math.PI * 2, ph2: R() * Math.PI * 2, sz: 0.7 + 0.6 * R() });
    };
    for (let i = 0; i < 900; i++) add(gauss() * 1100, gauss() * 800, gauss() * 1100 + 500, 0); // the dense core where we start
    for (let i = 0; i < 1500; i++) { const u = -0.1 + R() * 1.35; add(S[0] * u + gauss() * 750, S[1] * u + gauss() * 650, S[2] * u + gauss() * 750, 1); } // the band along the flight
    for (let i = 0; i < 150; i++) { // the track's sound neighbours: they light up on arrival
      let dx, dy, dz;
      do { dx = gauss() * 300; dy = gauss() * 300; dz = gauss() * 300; } while (Math.hypot(dx, dy, dz) < 140);
      add(S[0] + dx, S[1] + dy, S[2] + dz, 2);
    }
    for (let i = 0; i < 700; i++) { const th = R() * Math.PI * 2, ph = Math.acos(2 * R() - 1), r = 9000 + R() * 5000; add(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.6, r * Math.sin(ph) * Math.sin(th), 3); }
    const SPR = COLORS.map(([r, gg, b]) => {
      const c = canvas(64, 64), g2 = c.getContext('2d'), gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, `rgba(${r},${gg},${b},1)`); gr.addColorStop(0.35, `rgba(${r},${gg},${b},.85)`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
      g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64); return c;
    });

    function camera(sec) {
      const s = smoother((sec - 0.15) / (T_ARRIVE - 0.15));
      let C = [PEND[0] * s, PEND[1] * s, PEND[2] * s];
      const orb = 0.14 * sstep(T_ARRIVE - 0.6, 15, sec); // after arrival: a slow orbit around the star
      if (orb > 0) {
        const rx = C[0] - S[0], rz = C[2] - S[2], co = Math.cos(orb), si = Math.sin(orb);
        C = [S[0] + rx * co - rz * si, C[1] - (60 * orb) / 0.14, S[2] + rx * si + rz * co];
      }
      const rx = S[0] - C[0], ry = S[1] - C[1], rz = S[2] - C[2];
      const e1 = sstep(0.9, 3.6, sec);
      const kf = sstep(2.8, T_ARRIVE + 0.2, sec); // frame the star where the cover will sit
      return {
        C, yaw: mix(yaw0, Math.atan2(rx, rz), e1), pitch: mix(pitch0, Math.atan2(ry, Math.hypot(rx, rz)), e1),
        roll: 0.03 * Math.sin((2 * Math.PI * sec) / 16 + 0.4), cx: mix(540, COVER.x, kf), cy: mix(960, COVER.y, kf),
      };
    }
    function project(cam, x, y, z) {
      const rx = x - cam.C[0], ry = y - cam.C[1], rz = z - cam.C[2];
      const cyw = Math.cos(cam.yaw), syw = Math.sin(cam.yaw), x1 = rx * cyw - rz * syw, z1 = rx * syw + rz * cyw;
      const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), y2 = ry * cp - z1 * sp, z2 = ry * sp + z1 * cp;
      if (z2 <= 1) return null;
      const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll), x3 = x1 * cr - y2 * sr, y3 = x1 * sr + y2 * cr;
      return { x: cam.cx + (F * x3) / z2, y: cam.cy - (F * y3) / z2, z: z2 };
    }
    const NEB = [[-4000, 1500, 9000, 1500, [16, 59, 143], 0.2], [9000, -800, 7000, 1700, [25, 81, 252], 0.1], [3000, 3200, 12000, 1900, [7, 29, 73], 0.35], [12000, 2000, 4000, 1400, [16, 59, 143], 0.16]];

    // the reveal's pieces, laid out top to bottom as the sample (a missing line closes up)
    const cover = coverSprite(d.pic);
    const items = [];
    let top = 784;
    const put = (spr, at, gap, kind) => { if (items.length) top += gap; items.push({ spr, x: LEFT - PAD, y: top - PAD, at, kind }); top += spr.h; };
    put(titleSprite(String(d.title || '')), 7.2, 0, 'line');
    if (d.artist) put(lineSprite(String(d.artist), 400, 44, '#A6B4CB', 1.2), 7.7, 15, 'line');
    if (d.hook) put(lineSprite(d.hook, 700, 34, '#F2C46D', 1.2), 8.4, 27, 'line');
    if (d.fact) put(lineSprite(d.fact, 400, 34, '#F4F7FF', 1.2), 9.2, d.hook ? 23 : 27, 'line');
    if (d.bright) put(lineSprite(d.bright, 400, 30, '#A6B4CB', 1.25), 9.6, 7, 'line');
    put(markSprite(img), 11.2, 50, 'mark');
    const L = d.labels || {};

    function compass(g, cam) {
      g.save(); g.translate(784, 1548);
      g.fillStyle = 'rgba(8,11,18,.55)'; g.strokeStyle = '#2D3A50'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(116, 116, 100, 0, Math.PI * 2); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(166,180,203,.14)'; g.lineWidth = 1; g.beginPath(); g.arc(116, 116, 50, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(166,180,203,.24)'; g.beginPath(); g.moveTo(16, 116); g.lineTo(216, 116); g.moveTo(116, 16); g.lineTo(116, 216); g.stroke();
      g.font = `400 17px ${FONT_B}`; if ('letterSpacing' in g) g.letterSpacing = '0.34px';
      g.fillStyle = '#7F91AE'; g.textBaseline = 'alphabetic';
      g.textAlign = 'left'; g.fillText(L.calm || '', 26, 104); g.fillText(L.bright || '', 124, 38); g.fillText(L.dark || '', 124, 206);
      g.textAlign = 'right'; g.fillText(L.energetic || '', 206, 100);
      if ('letterSpacing' in g) g.letterSpacing = '0px';
      const CR = 84, sx = 116 + MAP.x * CR, sy = 116 - MAP.y * CR;
      g.strokeStyle = '#F2C46D'; g.lineWidth = 1.2; g.beginPath(); g.arc(sx, sy, 7, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#F2C46D'; g.beginPath(); g.arc(sx, sy, 3.2, 0, Math.PI * 2); g.fill();
      const ux = 116 + (cam.C[0] / K) * CR, uy = 116 - (cam.C[1] / K) * CR; // us, from the centre towards the star
      g.strokeStyle = 'rgba(255,77,77,.45)'; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(116, 116); g.lineTo(ux, uy); g.stroke();
      g.fillStyle = '#FF4D4D'; g.beginPath(); g.arc(ux, uy, 4.5, 0, Math.PI * 2); g.fill();
      g.restore();
    }

    function draw(g, sec, k) {
      k = k || 1;
      sec = clamp(sec, 0, DUR);
      const cam = camera(sec);
      g.setTransform(k, 0, 0, k, 0, 0);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.filter = 'none';
      g.fillStyle = '#080B12'; g.fillRect(0, 0, W, H);
      // nebula: very large, very faint blue haze far away (moves with the camera's turn only)
      g.globalCompositeOperation = 'lighter';
      const camFar = { ...cam, C: [cam.C[0] * 0.15, cam.C[1] * 0.15, cam.C[2] * 0.15] };
      for (const [x, y, z, rad, col, al] of NEB) {
        const p = project(camFar, x, y, z);
        if (!p) continue;
        const r = ((F * rad) / p.z) * 1.6, gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        gr.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${al})`); gr.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
        g.fillStyle = gr; g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      }
      // the other tracks: soft blue dots
      const wob = (2 * Math.PI) / 9, lit = sstep(5.2, 7.6, sec);
      for (const q of pts) {
        const A = q.kind === 3 ? 0 : 28;
        const p = project(cam, q.x + A * Math.sin(wob * sec + q.ph), q.y + A * Math.sin(wob * 0.8 * sec + q.ph2), q.z + A * Math.cos(wob * 0.7 * sec + q.ph));
        if (!p || p.z < 60 || p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) continue;
        const r = q.kind === 3 ? 1.1 * q.sz : clamp((F * 3.2 * q.sz) / p.z, 0.7, 11);
        let al = q.kind === 2 ? mix(q.a, 0.85, lit) : q.a;
        al *= sstep(60, 260, p.z);
        if (q.kind !== 3) al *= 1 - sstep(5500, 9000, p.z);
        if (r > 5) al *= mix(1, 0.45, (r - 5) / 6);
        if (al < 0.01) continue;
        const dd = r * 2.6;
        g.globalAlpha = clamp(al, 0, 1);
        g.drawImage(SPR[q.col], p.x - dd / 2, p.y - dd / 2, dd, dd);
      }
      g.globalAlpha = 1;
      // the star (our track), amber; one ring opens when the camera spots it
      const sp = project(cam, S[0], S[1], S[2]);
      if (sp) {
        const dist = Math.hypot(S[0] - cam.C[0], S[1] - cam.C[1], S[2] - cam.C[2]);
        const rc = clamp((F * 28) / dist, 6, 56) * (1 + 0.05 * Math.sin((2 * Math.PI * sec) / 3.2));
        const fade = mix(1, 0.55, sstep(6.2, 7.6, sec)), hr = rc * 6.5;
        let gr = g.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, hr);
        gr.addColorStop(0, `rgba(242,196,109,${0.55 * fade})`); gr.addColorStop(0.25, `rgba(242,196,109,${0.22 * fade})`); gr.addColorStop(1, 'rgba(242,196,109,0)');
        g.fillStyle = gr; g.fillRect(sp.x - hr, sp.y - hr, hr * 2, hr * 2);
        g.globalCompositeOperation = 'source-over';
        gr = g.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, rc);
        gr.addColorStop(0, `rgba(255,246,224,${fade})`); gr.addColorStop(0.55, `rgba(242,196,109,${fade})`); gr.addColorStop(1, 'rgba(242,196,109,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(sp.x, sp.y, rc, 0, Math.PI * 2); g.fill();
        const kk = clamp((sec - 1.2) / 1.8, 0, 1);
        if (kk > 0 && kk < 1) {
          g.strokeStyle = `rgba(242,196,109,${0.7 * Math.sin(Math.PI * kk)})`; g.lineWidth = 2;
          g.beginPath(); g.arc(sp.x, sp.y, rc * (1.6 + 4.5 * kk), 0, Math.PI * 2); g.stroke();
        }
      }
      g.globalCompositeOperation = 'source-over';
      compass(g, cam);

      // the cover grows out of the star, then settles very slowly
      if (sec >= 6) {
        const e = p3out(clamp((sec - 6) / 1.5, 0, 1)), sc = mix(0.14, 1, e) * mix(1, 1.025, sineIO(clamp((sec - 7.5) / 7.4, 0, 1)));
        g.save(); g.globalAlpha = e;
        if (e < 1 && canBlur()) g.filter = `blur(${(10 * (1 - e) * k).toFixed(2)}px)`;
        g.translate(COVER.x, COVER.y); g.scale(sc, sc); g.drawImage(cover, -cover.width / 2, -cover.height / 2);
        g.restore();
      }
      // the lines, one by one; then the mark
      for (const it of items) {
        if (sec < it.at) continue;
        const mark = it.kind === 'mark', e = p2out(clamp((sec - it.at) / (mark ? 1.1 : 1), 0, 1));
        g.save(); g.globalAlpha = e;
        if (!mark && e < 1 && canBlur()) g.filter = `blur(${(8 * (1 - e) * k).toFixed(2)}px)`;
        g.drawImage(it.spr.c, it.x, it.y + (mark ? 14 : 26) * (1 - e));
        g.restore();
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    return { draw };
  }

  /** The report's frame: a poster of the finished video, and a silent play of it. */
  function player(cv) {
    let scene = null, raf = 0, n = 0;
    const paint = sec => scene && scene.draw(cv.getContext('2d'), sec, cv.width / W);
    return {
      async set(d) { const my = ++n, s = await build(d); if (my !== n) return; scene = s; if (!raf) paint(POSTER); },
      play() {
        if (!scene) return;
        cancelAnimationFrame(raf);
        const t0 = performance.now();
        const step = now => { const sec = (now - t0) / 1000; paint(sec); raf = sec < DUR && cv.isConnected ? requestAnimationFrame(step) : 0; };
        raf = requestAnimationFrame(step);
      },
    };
  }

  // ---- pictures ----
  /** A picture (a File/Blob, or a CORS-enabled URL), upright (EXIF) and at most 2048 px on its long side. */
  async function readImage(src) {
    const url = typeof src === 'string' ? src : URL.createObjectURL(src);
    try {
      const img = new Image();
      if (typeof src === 'string') img.crossOrigin = 'anonymous';
      img.src = url;
      await img.decode();
      const w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, 2048 / Math.max(w, h));
      if (!w || !h) throw new Error('empty');
      const c = canvas(Math.round(w * s), Math.round(h * s)), g = c.getContext('2d');
      g.fillStyle = '#080B12'; g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
      return c;
    } finally { if (typeof src !== 'string') URL.revokeObjectURL(url); }
  }

  // IndexedDB: one record per scan, { blob, cx, cy, zoom } | { removed: true } | { checked: true } (no embedded art).
  let dbP = null;
  const db = () => (dbP ||= new Promise((res, rej) => {
    const rq = indexedDB.open('md-artists', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('teaser-pics');
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
  }));
  const idb = (mode, fn) => db().then(d => new Promise((res, rej) => {
    const tr = d.transaction('teaser-pics', mode), rq = fn(tr.objectStore('teaser-pics'));
    tr.oncomplete = () => res(rq.result); tr.onerror = () => rej(tr.error);
  }));
  const pics = { get: key => idb('readonly', s => s.get(key)), put: (key, rec) => idb('readwrite', s => s.put(rec, key)) };

  /** The cover art embedded in an audio file (ID3v2 APIC/PIC in MP3 and WAV, FLAC PICTURE, MP4 covr), read from its
   *  first bytes (and an MP4's moov after the audio, when the server answers ranges). Blob or null. */
  async function readBytes(url, from, max) {
    let res;
    try { res = await fetch(url, { headers: { Range: `bytes=${from}-${from + max - 1}` } }); } catch { res = null; }
    if (!res && from === 0) res = await fetch(url);
    if (!res || !res.ok || !res.body) return null;
    if (from > 0 && res.status !== 206) { res.body.cancel().catch(() => { }); return null; }
    const rd = res.body.getReader(), parts = [];
    let n = 0;
    while (n < max) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; }
    rd.cancel().catch(() => { });
    const b = new Uint8Array(Math.min(n, max));
    let o = 0;
    for (const p of parts) { const take = Math.min(p.length, b.length - o); b.set(p.subarray(0, take), o); o += take; if (o >= b.length) break; }
    return { b, ranged: res.status === 206 };
  }
  const s4 = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  const u32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
  const u32le = (b, o) => b[o] + (b[o + 1] << 8) + (b[o + 2] << 16) + ((b[o + 3] << 24) >>> 0);
  const syncsafe = (b, o) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];
  const resync = b => { const out = []; for (let i = 0; i < b.length; i++) { out.push(b[i]); if (b[i] === 0xff && b[i + 1] === 0) i++; } return Uint8Array.from(out); };
  function id3(b, o) {
    const ver = b[o + 3], flags = b[o + 5], size = syncsafe(b, o + 6);
    let tag = b.subarray(o + 10, Math.min(b.length, o + 10 + size));
    if (flags & 0x80 && ver < 4) tag = resync(tag);
    let p = 0;
    if (flags & 0x40) p = ver === 4 ? syncsafe(tag, 0) : 4 + u32(tag, 0);
    let best = null;
    while (p + (ver === 2 ? 6 : 10) <= tag.length) {
      const id = ver === 2 ? String.fromCharCode(tag[p], tag[p + 1], tag[p + 2]) : s4(tag, p);
      if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
      const fs = ver === 2 ? (tag[p + 3] << 16) | (tag[p + 4] << 8) | tag[p + 5] : ver === 4 ? syncsafe(tag, p + 4) : u32(tag, p + 4);
      const hd = ver === 2 ? 6 : 10, fl = ver === 4 ? tag[p + 9] : 0;
      let d = tag.subarray(p + hd, p + hd + fs);
      p += hd + fs;
      if (id !== 'APIC' && id !== 'PIC') continue;
      if (fl & 0x01) d = d.subarray(4);
      if (fl & 0x02) d = resync(d);
      const enc = d[0];
      let q = 1, mime = '';
      if (id === 'PIC') { mime = /png/i.test(String.fromCharCode(d[1], d[2], d[3])) ? 'image/png' : 'image/jpeg'; q = 4; }
      else { while (q < d.length && d[q]) mime += String.fromCharCode(d[q++]); q++; }
      const type = d[q++];
      if (enc === 1 || enc === 2) { while (q + 1 < d.length && (d[q] || d[q + 1])) q += 2; q += 2; } else { while (q < d.length && d[q]) q++; q++; }
      const pic = { data: d.subarray(q), mime: mime.includes('/') ? mime : 'image/' + (mime.toLowerCase() || 'jpeg') };
      if (type === 3) return pic;
      best ||= pic;
    }
    return best;
  }
  function flac(b) {
    let p = 4;
    while (p + 4 <= b.length) {
      const hd = b[p], len = (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3];
      if ((hd & 0x7f) === 6 && p + 4 + len <= b.length) {
        let q = p + 8;
        const ml = u32(b, q); const mime = new TextDecoder().decode(b.subarray(q + 4, q + 4 + ml)); q += 4 + ml;
        q += 4 + u32(b, q) + 16;
        return { data: b.subarray(q + 4, q + 4 + u32(b, q)), mime };
      }
      if (hd & 0x80) break;
      p += 4 + len;
    }
    return null;
  }
  function riff(b) {
    for (let p = 12; p + 8 <= b.length;) {
      const id = s4(b, p).toLowerCase(), size = u32le(b, p + 4);
      if (id === 'id3 ' && s4(b, p + 8).startsWith('ID3')) return id3(b, p + 8);
      p += 8 + size + (size & 1);
    }
    return null;
  }
  // MP4 atoms: moov > udta > meta > ilst > covr > data. Returns a picture, or { next } (moov sits after the audio).
  function mp4(b, base) {
    let next = null;
    const walk = (s, e) => {
      for (let p = s; p + 8 <= e;) {
        let size = u32(b, p), hd = 8;
        const typ = s4(b, p + 4);
        if (size === 1) { size = u32(b, p + 8) * 4294967296 + u32(b, p + 12); hd = 16; }
        if (size === 0) size = e - p;
        if (size < hd) return null;
        if (typ === 'moov' || typ === 'udta' || typ === 'ilst') { const r = walk(p + hd, Math.min(e, p + size)); if (r) return r; }
        else if (typ === 'meta') { const r = walk(p + hd + (u32(b, p + hd) === 0 ? 4 : 0), Math.min(e, p + size)); if (r) return r; }
        else if (typ === 'covr' && s4(b, p + hd + 4) === 'data') {
          const ds = u32(b, p + hd), kind = u32(b, p + hd + 8);
          return { data: b.subarray(p + hd + 16, Math.min(b.length, p + hd + ds)), mime: kind === 14 ? 'image/png' : 'image/jpeg' };
        } else if (typ === 'mdat' && s === 0 && p + size > b.length) next = base + p + size;
        p += size;
      }
      return null;
    };
    return walk(0, b.length) || (next ? { next } : null);
  }
  function findPic(b, base) {
    if (b.length < 12) return null;
    if (s4(b, 0).startsWith('ID3')) return id3(b, 0);
    if (s4(b, 0) === 'fLaC') return flac(b);
    if (s4(b, 0) === 'RIFF') return riff(b);
    if (s4(b, 4) === 'ftyp') return mp4(b, base);
    return null;
  }
  async function embeddedCover(url) {
    const MAX = 6 * 1024 * 1024;
    const head = await readBytes(url, 0, MAX);
    if (!head) return null;
    let pic = findPic(head.b, 0);
    if (pic && pic.next && head.ranged) { const tail = await readBytes(url, pic.next, MAX); pic = tail && tail.b.length > 8 ? mp4(tail.b, pic.next) : null; }
    if (!pic || !pic.data || pic.data.length < 64) return null;
    return new Blob([pic.data], { type: pic.mime });
  }

  // ---- the picture box ----
  const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
  function boxHtml() {
    return `<div class="pic" data-pic><b class="pic-h">${T('Add a cover or photo')}</b>
      <div class="pic-row"><div class="pic-frame" data-pic-frame tabindex="0" role="img" aria-label="${T('Your picture, as the video shows it. Drag it, or use the arrow keys, to move it.')}">
          <canvas width="288" height="288"></canvas><span class="pic-empty">${T('Drop a picture here')}</span></div>
        <div class="pic-ctl"><label class="btn sm line pic-file">${T('Choose a picture')}<input type="file" accept="${ACCEPT}" hidden></label>
          <label class="pic-zoom"><span>${T('Zoom')}</span><input type="range" min="1" max="3" step="0.01" value="1" disabled></label>
          <button class="textlink" type="button" data-pic-remove hidden>${T('Remove')}</button></div></div>
      <p class="micro" data-pic-msg>${T('JPG, PNG, WebP or HEIC. It stays in your browser: we never upload it.')}</p></div>`;
  }
  /** o: { key (the scan; none on the sample), coverUrl (a link scan's cover), audioUrl (an upload: its embedded art),
   *  onChange(pic) }. The picture is kept per scan in IndexedDB; Remove keeps the choice too. */
  function box(el, o) {
    const frame = el.querySelector('[data-pic-frame]'), cv = frame.querySelector('canvas'), g = cv.getContext('2d');
    const file = el.querySelector('input[type=file]'), zoom = el.querySelector('input[type=range]'), rm = el.querySelector('[data-pic-remove]'), msg = el.querySelector('[data-pic-msg]');
    const note = msg.textContent;
    let pic = null, saveH = 0, changeH = 0, gen = 0;
    const save = () => {
      if (!o.key) return;
      clearTimeout(saveH);
      saveH = setTimeout(() => {
        if (!pic) { pics.put(o.key, { removed: true }).catch(() => { }); return; }
        const p = pic, done = blob => { if (blob) { p.blob = blob; pics.put(o.key, { blob, cx: p.cx, cy: p.cy, zoom: p.zoom }).catch(() => { }); } };
        if (p.blob) done(p.blob); else try { p.img.toBlob(done, 'image/jpeg', 0.92); } catch { /* a picture the browser won't let us read back: not kept */ }
      }, 400);
    };
    function paint() {
      const S = cv.width;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S);
      if (pic) drawPic(g, pic, 0, 0, S, (S * COVER.r) / COVER.size);
      else { g.fillStyle = '#111722'; g.fillRect(0, 0, S, S); }
      frame.classList.toggle('has', !!pic);
      zoom.disabled = !pic; rm.hidden = !pic;
      if (pic) zoom.value = pic.zoom;
    }
    const changed = () => { cancelAnimationFrame(changeH); changeH = requestAnimationFrame(() => o.onChange(pic)); };
    const fit = p => { const f = fitPic(p.img, p, 100); p.cx = f.cx; p.cy = f.cy; };
    function set(p, keep) { gen++; pic = p; if (p) fit(p); paint(); changed(); if (keep) save(); }
    async function take(f) {
      if (!f) return;
      if (!/^image\//.test(f.type) && !/\.(heic|heif)$/i.test(f.name || '')) { msg.textContent = T('That isn’t a picture. Choose a JPG, PNG, WebP or HEIC file.'); return; }
      try { const img = await readImage(f); msg.textContent = note; set({ img, cx: 0.5, cy: 0.5, zoom: 1 }, true); }
      catch { msg.textContent = T('This browser can’t open that picture. Save it as JPG or PNG and try again.'); }
    }
    file.addEventListener('change', () => { take(file.files[0]); file.value = ''; });
    el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('drop'); });
    el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) el.classList.remove('drop'); });
    el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('drop'); take(e.dataTransfer && e.dataTransfer.files[0]); });
    zoom.addEventListener('input', () => { if (!pic) return; pic.zoom = +zoom.value; fit(pic); paint(); changed(); save(); });
    rm.addEventListener('click', () => { set(null, true); msg.textContent = note; });
    // drag to reposition: the picture follows the pointer
    const nudge = (dx, dy) => {
      const fs = frame.clientWidth || 144, s = Math.max(fs / pic.img.width, fs / pic.img.height) * pic.zoom;
      pic.cx -= dx / (s * pic.img.width); pic.cy -= dy / (s * pic.img.height);
      fit(pic); paint(); changed(); save();
    };
    frame.addEventListener('pointerdown', e => {
      if (!pic || e.button > 0) return;
      e.preventDefault(); try { frame.setPointerCapture(e.pointerId); } catch { }
      let x = e.clientX, y = e.clientY;
      const move = ev => { nudge(ev.clientX - x, ev.clientY - y); x = ev.clientX; y = ev.clientY; };
      const up = () => { frame.removeEventListener('pointermove', move); frame.removeEventListener('pointerup', up); frame.removeEventListener('pointercancel', up); };
      frame.addEventListener('pointermove', move); frame.addEventListener('pointerup', up); frame.addEventListener('pointercancel', up);
    });
    frame.addEventListener('keydown', e => {
      const d = { ArrowLeft: [6, 0], ArrowRight: [-6, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key];
      if (pic && d) { e.preventDefault(); nudge(d[0], d[1]); }
    });
    paint();
    // what to show first: the kept choice; else a link scan's cover; else the art inside the uploaded file
    (async () => {
      const my = gen, still = () => my === gen;
      const rec = o.key ? await pics.get(o.key).catch(() => null) : null;
      if (!still()) return;
      if (rec && rec.removed) return;
      if (rec && rec.blob) { const img = await readImage(rec.blob).catch(() => null); if (img && still()) return set({ img, cx: rec.cx, cy: rec.cy, zoom: rec.zoom || 1, blob: rec.blob }); }
      if (o.coverUrl) { const img = await readImage(o.coverUrl).catch(() => null); if (img && still()) return set({ img, cx: 0.5, cy: 0.5, zoom: 1 }); }
      if (o.audioUrl && !(rec && rec.checked)) {
        const blob = await embeddedCover(o.audioUrl).catch(() => null), img = blob && await readImage(blob).catch(() => null);
        if (!still()) return;
        if (img) set({ img, cx: 0.5, cy: 0.5, zoom: 1 }, true);
        else if (o.key) pics.put(o.key, { checked: true }).catch(() => { });
      }
    })();
  }

  window.MDTeaser = { DUR, build, player, mapXY, readImage, boxHtml, box, embeddedCover };
})();
