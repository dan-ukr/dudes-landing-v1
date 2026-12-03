// Teaser video v2, made in the browser (no server cost): 15 s of the track (an upload's hook window, or a link scan's
// 30-s preview) plays through Web Audio with a 1-s fade-in and a 1.5-s fade-out, while public/artists/teaser.js draws
// the galaxy flight and the reveal into a 1080 × 1920 canvas recorded with MediaRecorder. MP4 where the browser
// records it, else WebM.
import { pickVideoType } from '../lib/artistsApp';
import { T } from '../lib/artistsI18n';

type Scene = { draw(g: CanvasRenderingContext2D, sec: number, k: number): void };
declare const MDTeaser: { DUR: number; build(d: unknown): Promise<Scene> };

export type TeaserInput = { audioUrl: string; start: number; scene: unknown };

const W = 1080, H = 1920, FPS = 30, FADE_IN = 1, FADE_OUT = 1.5;

export async function makeTeaser(inp: TeaserInput, onProgress: (share: number) => void): Promise<{ blob: Blob; ext: string }> {
  const type = pickVideoType(m => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m));
  if (!type) throw new Error(T('This browser can’t record video. Try Chrome, Edge or Safari on a computer.'));
  const ac = new AudioContext(); // as early as possible after the click, so the browser lets it play
  await ac.resume().catch(() => {});
  const res = await fetch(inp.audioUrl).catch(() => null);
  if (!res || !res.ok) { void ac.close(); throw new Error(T('We couldn’t load your file. Reload the page and try again.')); }
  const buf = await ac.decodeAudioData(await res.arrayBuffer());
  const DUR = MDTeaser.DUR, start = Math.max(0, Math.min(inp.start, buf.duration - DUR));

  if (ac.state !== 'running') { void ac.close(); throw new Error(T('The browser blocked the sound. Click “Make the video” again.')); }
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!;
  const scene = await MDTeaser.build(inp.scene);

  const src = ac.createBufferSource(); src.buffer = buf;
  const gain = ac.createGain();
  const out = ac.createMediaStreamDestination();
  src.connect(gain); gain.connect(out); gain.connect(ac.destination); // the artist hears it while it records
  const stream = new MediaStream([...canvas.captureStream(FPS).getVideoTracks(), ...out.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };

  return new Promise((resolve, reject) => {
    let raf = 0, t0 = 0, shown = -1;
    // A new frame only on each 1/30 s of the audio clock: even spacing, and the motion follows the music.
    const tick = () => {
      const el = ac.currentTime - t0, f = Math.floor(Math.max(0, el) * FPS);
      if (f !== shown) { shown = f; scene.draw(g, f / FPS, 1); onProgress(Math.max(0, Math.min(1, el / DUR))); }
      if (el < DUR) raf = requestAnimationFrame(tick);
      else { scene.draw(g, DUR, 1); setTimeout(() => rec.state !== 'inactive' && rec.stop(), 150); }
    };
    rec.onstop = () => { cancelAnimationFrame(raf); try { src.stop(); } catch { /* already ended */ } void ac.close(); resolve({ blob: new Blob(chunks, { type: type.mime }), ext: type.ext }); };
    rec.onerror = () => { cancelAnimationFrame(raf); void ac.close(); reject(new Error(T('Recording failed. Try again.'))); };
    scene.draw(g, 0, 1);
    rec.start(250);
    t0 = ac.currentTime + 0.05;
    const v = gain.gain;
    v.setValueAtTime(0, t0); v.linearRampToValueAtTime(1, t0 + FADE_IN);
    v.setValueAtTime(1, t0 + DUR - FADE_OUT); v.linearRampToValueAtTime(0, t0 + DUR);
    src.start(t0, start, DUR);
    raf = requestAnimationFrame(tick);
  });
}
