// Teaser video, made in the browser (no server cost): the hook of the artist's upload plays through Web Audio while a
// 9:16 canvas in the sound card's look is recorded with MediaRecorder. MP4 where the browser can record it, else WebM.
import { pickVideoType } from '../lib/artistsApp';
import { T } from '../lib/artistsI18n';

export type TeaserInput = {
  audioUrl: string; start: number; end: number;
  title: string; artist: string; mood: string;
  near: [number, number][]; you: [number, number];
};

const W = 720, H = 1280, FPS = 30;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

export async function makeTeaser(t: TeaserInput, onProgress: (share: number) => void): Promise<{ blob: Blob; ext: string }> {
  const type = pickVideoType(m => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m));
  if (!type) throw new Error(T('This browser can’t record video. Try Chrome, Edge or Safari on a computer.'));
  const ac = new AudioContext(); // as early as possible after the click, so the browser lets it play
  await ac.resume().catch(() => {});
  const res = await fetch(t.audioUrl).catch(() => null);
  if (!res || !res.ok) { void ac.close(); throw new Error(T('We couldn’t load your file. Reload the page and try again.')); }
  const buf = await ac.decodeAudioData(await res.arrayBuffer());
  const start = Math.max(0, Math.min(t.start, buf.duration - 1)), dur = Math.max(1, Math.min(t.end, buf.duration) - start);

  if (ac.state !== 'running') { void ac.close(); throw new Error(T('The browser blocked the sound. Click “Make the video” again.')); }
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!;
  const logo = await loadImage('/artists/logo.png');
  await document.fonts.ready;

  const src = ac.createBufferSource(); src.buffer = buf;
  const an = ac.createAnalyser(); an.fftSize = 512;
  const out = ac.createMediaStreamDestination();
  src.connect(an); an.connect(out); an.connect(ac.destination); // the artist hears it while it records
  const stream = new MediaStream([...canvas.captureStream(FPS).getVideoTracks(), ...out.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };

  // The sound map in its own box, as on the sound card: the closest sound-alikes stretched to fill both axes
  // (outliers trimmed), the track as an amber dot with a halo that breathes with the music.
  const BX = 56, BY = 240, BW = W - 112, BH = 420, PAD = 24;
  const q = (arr: number[], f: number) => arr[Math.min(arr.length - 1, Math.max(0, Math.round(f * (arr.length - 1))))] ?? 0;
  const xs = t.near.map(p => p[0]).sort((a, b) => a - b), ys = t.near.map(p => p[1]).sort((a, b) => a - b);
  let x0 = Math.min(q(xs, .04), t.you[0]), x1 = Math.max(q(xs, .96), t.you[0]), y0 = Math.min(q(ys, .04), t.you[1]), y1 = Math.max(q(ys, .96), t.you[1]);
  if (x1 - x0 < 1e-6) { x0 -= .05; x1 += .05; }
  if (y1 - y0 < 1e-6) { y0 -= .05; y1 += .05; }
  const sx = (v: number) => BX + PAD + (v - x0) / (x1 - x0) * (BW - 2 * PAD), sy = (v: number) => BY + PAD + (v - y0) / (y1 - y0) * (BH - 2 * PAD);
  const stars = t.near.filter(p => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1).map(p => ({ x: sx(p[0]), y: sy(p[1]) }));
  const [yx, yy] = [sx(t.you[0]), sy(t.you[1])];
  const wave = new Uint8Array(an.fftSize), D = '"Wix Madefor Display", sans-serif', B = 'Inter, sans-serif';

  function frame(el: number) {
    an.getByteTimeDomainData(wave);
    let rms = 0; for (const v of wave) rms += ((v - 128) / 128) ** 2; rms = Math.sqrt(rms / wave.length);
    g.fillStyle = '#080B12'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(89,199,255,.38)';
    for (const s of stars) { g.beginPath(); g.arc(s.x, s.y, 4.5, 0, 7); g.fill(); }
    const r = 46 + rms * 120, halo = g.createRadialGradient(yx, yy, 0, yx, yy, r);
    halo.addColorStop(0, 'rgba(242,196,109,.45)'); halo.addColorStop(1, 'rgba(242,196,109,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(yx, yy, r, 0, 7); g.fill();
    g.strokeStyle = '#F2C46D'; g.lineWidth = 3; g.beginPath(); g.arc(yx, yy, 20, 0, 7); g.stroke();
    g.fillStyle = '#F2C46D'; g.beginPath(); g.arc(yx, yy, 10, 0, 7); g.fill();
    g.fillStyle = '#F4F7FF'; g.font = `700 64px ${D}`; g.fillText(t.title, 56, 150, W - 112);
    g.fillStyle = '#A6B4CB'; g.font = `400 30px ${B}`; g.fillText(t.artist, 56, 198, W - 112);
    g.fillStyle = '#F2C46D'; g.font = `700 140px ${D}`; g.fillText(`${t.mood}.`, 48, 800, W - 96);
    g.fillStyle = '#F4F7FF'; g.font = `700 72px ${D}`; g.fillText(mmss(start + el), 56, 940);
    // live waveform of what is playing
    g.strokeStyle = '#F2C46D'; g.lineWidth = 3; g.beginPath();
    for (let i = 0; i < wave.length; i++) { const x = 56 + i / (wave.length - 1) * (W - 112), y = 1040 + (wave[i] - 128) / 128 * 70; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    g.fillStyle = 'rgba(166,180,203,.25)'; g.fillRect(56, 1140, W - 112, 4);
    g.fillStyle = '#F2C46D'; g.fillRect(56, 1140, (W - 112) * Math.min(1, el / dur), 4);
    if (logo) g.drawImage(logo, 56, 1182, 44, 44);
    g.fillStyle = '#A6B4CB'; g.font = `500 24px ${B}`; g.fillText('MusicDude for Artists', 112, 1212);
  }

  return new Promise((resolve, reject) => {
    let raf = 0, t0 = 0;
    const tick = () => {
      const el = ac.currentTime - t0;
      frame(Math.max(0, el)); onProgress(Math.max(0, Math.min(1, el / dur)));
      if (el < dur) raf = requestAnimationFrame(tick);
    };
    rec.onstop = () => { cancelAnimationFrame(raf); void ac.close(); resolve({ blob: new Blob(chunks, { type: type.mime }), ext: type.ext }); };
    rec.onerror = () => { cancelAnimationFrame(raf); void ac.close(); reject(new Error(T('Recording failed. Try again.'))); };
    frame(0);
    rec.start(250);
    t0 = ac.currentTime + 0.05;
    src.start(t0, start, dur);
    src.onended = () => setTimeout(() => rec.state !== 'inactive' && rec.stop(), 150);
    raf = requestAnimationFrame(tick);
  });
}
