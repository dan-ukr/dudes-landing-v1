// Teaser video, made in the browser (no server cost): the hook of the artist's upload plays through Web Audio while a
// 9:16 canvas in the sound card's look is recorded with MediaRecorder. MP4 where the browser can record it, else WebM.
import { pickVideoType } from '../lib/artistsApp';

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
  if (!type) throw new Error('This browser can’t record video. Try Chrome, Edge or Safari on a computer.');
  const ac = new AudioContext(); // as early as possible after the click, so the browser lets it play
  await ac.resume().catch(() => {});
  const res = await fetch(t.audioUrl).catch(() => null);
  if (!res || !res.ok) { void ac.close(); throw new Error('We couldn’t load your file. Reload the page and try again.'); }
  const buf = await ac.decodeAudioData(await res.arrayBuffer());
  const start = Math.max(0, Math.min(t.start, buf.duration - 1)), dur = Math.max(1, Math.min(t.end, buf.duration) - start);

  if (ac.state !== 'running') { void ac.close(); throw new Error('The browser blocked the sound. Click “Make the video” again.'); }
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

  // Stars = the 300 closest sound-alikes around "you", as on the sound card.
  const k = W / 100, [ux, uy] = t.you;
  const xy = ([a, b]: [number, number]) => [(50 + (a - ux) * 190) * k, (60 + (b - uy) * 190) * k * (H / W) * (100 / 178)];
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stars = t.near.map(p => { const [x, y] = xy(p); return { x, y, r: 2 + rnd() * 3.5 }; });
  const [yx, yy] = xy(t.you);
  const wave = new Uint8Array(an.fftSize), D = '"Wix Madefor Display", sans-serif', B = 'Inter, sans-serif';

  function frame(el: number) {
    an.getByteTimeDomainData(wave);
    let rms = 0; for (const v of wave) rms += ((v - 128) / 128) ** 2; rms = Math.sqrt(rms / wave.length);
    g.fillStyle = '#080B12'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(89,199,255,.7)';
    for (const s of stars) { g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(242,196,109,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(yx, yy, 18 + rms * 160, 0, 7); g.stroke();
    g.fillStyle = '#F2C46D'; g.beginPath(); g.arc(yx, yy, 12, 0, 7); g.fill();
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
    rec.onerror = () => { cancelAnimationFrame(raf); void ac.close(); reject(new Error('Recording failed. Try again.')); };
    frame(0);
    rec.start(250);
    t0 = ac.currentTime + 0.05;
    src.start(t0, start, dur);
    src.onended = () => setTimeout(() => rec.state !== 'inactive' && rec.stop(), 150);
    raf = requestAnimationFrame(tick);
  });
}
