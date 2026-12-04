// Web Audio synth: no audio files. Off by default, remembered in localStorage.
const KEY = 'ar-sound';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let on = false;
let crackleWanted = false;
let crackleSrc: AudioBufferSourceNode | null = null;

try { on = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }

export const isOn = () => on;

function ensure(): boolean {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return true; }
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.35; // overall volume: raise/lower this one number
  master.connect(ctx.destination);
  return true;
}

export function setOn(v: boolean) {
  on = v;
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* ignore */ }
  if (v) { if (ensure()) applyCrackle(); } else stopCrackleNow();
  document.dispatchEvent(new CustomEvent('sound:change'));
}
export const toggle = () => setOn(!on);

// Stored "on" cannot start audio until a gesture; create the context on the first one.
function firstGesture() {
  if (on && ensure()) applyCrackle();
  window.removeEventListener('pointerdown', firstGesture, true);
  window.removeEventListener('keydown', firstGesture, true);
}
window.addEventListener('pointerdown', firstGesture, true);
window.addEventListener('keydown', firstGesture, true);

function ready() { return on && ctx && master && ctx.state === 'running'; }

export function tick(i = 0) {
  if (!ready()) return;
  const t = ctx!.currentTime;
  const o = ctx!.createOscillator();
  const g = ctx!.createGain();
  o.type = 'triangle';
  o.frequency.value = 520 * 2 ** (Math.max(0, Math.min(9, i)) / 7);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.05, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  o.connect(g).connect(master!);
  o.start(t); o.stop(t + 0.09);
}

export function thump() {
  if (!ready()) return;
  const t = ctx!.currentTime;
  const o = ctx!.createOscillator();
  const g = ctx!.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(110, t);
  o.frequency.exponentialRampToValueAtTime(38, t + 0.22);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.28, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
  o.connect(g).connect(master!);
  o.start(t); o.stop(t + 0.4);
  // paper-ish scuff
  const n = noise(0.12);
  const f = ctx!.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
  const ng = ctx!.createGain();
  ng.gain.setValueAtTime(0.06, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  n.connect(f).connect(ng).connect(master!);
  n.start(t);
}

function noise(seconds: number) {
  const len = Math.floor(ctx!.sampleRate * seconds);
  const buf = ctx!.createBuffer(1, len, ctx!.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx!.createBufferSource(); s.buffer = buf;
  return s;
}

function startCrackleNow() {
  if (crackleSrc || !ready()) return;
  const secs = 4;
  const len = Math.floor(ctx!.sampleRate * secs);
  const buf = ctx!.createBuffer(1, len, ctx!.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    d[i] = (Math.random() * 2 - 1) * 0.012; // surface hiss
    if (Math.random() < 0.0009) d[i] += (Math.random() * 2 - 1) * (0.25 + Math.random() * 0.5); // pops
  }
  const src = ctx!.createBufferSource();
  src.buffer = buf; src.loop = true;
  const hp = ctx!.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, ctx!.currentTime);
  g.gain.linearRampToValueAtTime(0.35, ctx!.currentTime + 1.2);
  src.connect(hp).connect(g).connect(master!);
  src.start();
  crackleSrc = src;
}
function stopCrackleNow() {
  try { crackleSrc?.stop(); } catch { /* already stopped */ }
  crackleSrc = null;
}
function applyCrackle() { if (crackleWanted) startCrackleNow(); else stopCrackleNow(); }

export function setCrackle(v: boolean) { crackleWanted = v; applyCrackle(); }
