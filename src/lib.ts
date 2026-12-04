import { getCollection } from 'astro:content';
import type { CollectionEntry } from 'astro:content';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';
import { getImage } from 'astro:assets';

export type Review = CollectionEntry<'reviews'>;

export async function getPublished() {
  const all = await getCollection('reviews');
  return all.filter((e) => e.data.draft !== true && e.data.score !== undefined);
}

/** Published reviews, newest reviewed first. */
export async function getByReviewed() {
  return (await getPublished()).sort((a, b) => b.data.reviewed.getTime() - a.data.reviewed.getTime());
}

export const FALLBACK_ACCENT = '#8fa6ff';

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

const accentCache = new Map<string, string>();

/** Vibrant, light-enough-for-dark-UI accent colour from the cover (hex). */
export async function getAccent(entry: Review): Promise<string> {
  if (!entry.data.cover || !entry.filePath) return FALLBACK_ACCENT;
  const cached = accentCache.get(entry.id);
  if (cached) return cached;
  let result = FALLBACK_ACCENT;
  try {
    const dir = dirname(resolve(entry.filePath));
    const file = ['cover.jpg', 'cover.jpeg', 'cover.png', 'cover.webp'].map((n) => join(dir, n)).find(existsSync);
    if (file) {
      const { data, info } = await sharp(file).resize(48, 48, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      // Saturation-weighted average, so vivid regions beat grey/black backgrounds.
      let wr = 0, wg = 0, wb = 0, wt = 0;
      for (let i = 0; i < data.length; i += info.channels) {
        const [, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
        const w = (s * s + 0.02) * (1 - Math.abs(l - 0.5) * 1.2);
        if (w <= 0) continue;
        wr += data[i] * w; wg += data[i + 1] * w; wb += data[i + 2] * w; wt += w;
      }
      if (wt > 0) {
        const [h, s, l] = rgbToHsl(wr / wt, wg / wt, wb / wt);
        result = hsl(h, Math.min(1, Math.max(s, 0.45) * 1.1), Math.min(0.72, Math.max(l, 0.58)));
      }
    }
  } catch {
    // keep fallback
  }
  accentCache.set(entry.id, result);
  return result;
}

function hsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function initials(album: string, artist: string): string {
  const words = album.replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean);
  const src = words.length > 1 ? words : artist.split(/\s+/).filter(Boolean).concat(words);
  return (src.slice(0, 2).map((w) => w[0]).join('') || '?').toUpperCase();
}

/** Deterministic gradient for covers that don't exist. */
export function placeholderGradient(album: string, artist: string): string {
  const h = hash(`${artist}::${album}`);
  const h1 = h % 360;
  const h2 = (h1 + 40 + ((h >> 8) % 80)) % 360;
  const angle = 120 + ((h >> 16) % 120);
  return `linear-gradient(${angle}deg, hsl(${h1} 55% 38%), hsl(${h2} 60% 16%))`;
}

export function placeholderAccent(album: string, artist: string): string {
  return hsl(hash(`${artist}::${album}`) % 360, 0.7, 0.66);
}

export async function getAccentOrPlaceholder(entry: Review): Promise<string> {
  if (entry.data.cover) return getAccent(entry);
  return placeholderAccent(entry.data.album, entry.data.artist);
}


/* ---------- Score palette (identity of the site) ---------- */

/** Integer stops 1..9. 10 is the animated foil (see .foil-bg in Base.astro). */
export const SCORE_STOPS = ['#5B6CFF', '#3C8DFF', '#22B8E8', '#14C9B0', '#5FD36B', '#B5DB3A', '#FFD23F', '#FF9A2E', '#FF4E3A'];
/** Flat stand-in colour for score 10 where a gradient is impossible (glows, text on canvas). */
export const FOIL_FLAT = '#FF2E88';
export const FOIL_GRADIENT = 'conic-gradient(from var(--fa, 0deg), #FFD86B, #FF2E88, #9BE8FF, #FFD86B)';

type Lch = [number, number, number];

function hexToLch(hex: string): Lch {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), b = lin(n & 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}

function lchToRgb(L: number, C: number, h: number): [number, number, number] {
  const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function lchToHex(L: number, C: number, h: number): string {
  let c = C;
  let rgb = lchToRgb(L, c, h);
  // Pull chroma in until the colour fits sRGB.
  while (c > 0 && rgb.some((v) => v < -0.0005 || v > 1.0005)) { c -= 0.004; rgb = lchToRgb(L, Math.max(c, 0), h); }
  const enc = (v: number) => {
    v = Math.min(1, Math.max(0, v));
    return Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, '0');
  };
  return `#${enc(rgb[0])}${enc(rgb[1])}${enc(rgb[2])}`.toUpperCase();
}

const STOP_LCH = [...SCORE_STOPS, FOIL_FLAT].map(hexToLch);
const colorCache = new Map<number, string>();

/** Interpolates between integer steps in OKLCH (shortest hue path). 0-1 clamp to step 1; 10 returns a flat stand-in. */
export function scoreColor(score: number): string {
  const s = Math.min(10, Math.max(1, Number.isFinite(score) ? score : 1));
  const key = Math.round(s * 100);
  const hit = colorCache.get(key);
  if (hit) return hit;
  const i = Math.min(9, Math.floor(s));
  const t = s - i;
  const out = t === 0 || i === 10
    ? lchToHex(...STOP_LCH[i - 1])
    : (() => {
        const [L1, C1, h1] = STOP_LCH[i - 1];
        const [L2, C2, h2] = STOP_LCH[i];
        let dh = h2 - h1;
        if (dh > 180) dh -= 360;
        if (dh < -180) dh += 360;
        return lchToHex(L1 + (L2 - L1) * t, C1 + (C2 - C1) * t, (h1 + dh * t + 360) % 360);
      })();
  colorCache.set(key, out);
  return out;
}

/** Spectrum band 1..10. Floor-bucketed; only an exact 10 is band 10. */
export function scoreBand(score: number): number {
  return Math.min(10, Math.max(1, Math.floor(score)));
}
export const isFoil = (score: number) => score >= 10;

let uid = 0;
export const nextId = (prefix = 'u') => `${prefix}${++uid}`;

/** Optimised cover URL (same asset as <Cover size>), or undefined when there is no cover. */
export async function getCoverUrl(entry: Review, size: number): Promise<string | undefined> {
  if (!entry.data.cover) return undefined;
  const img = await getImage({ src: entry.data.cover, width: size, height: size });
  return img.src;
}

export const BAND_RANGE = (b: number) => (b === 10 ? '10' : `${b}.0 to ${b}.9`);
