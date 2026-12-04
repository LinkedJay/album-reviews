#!/usr/bin/env node
// Create a draft album review from MusicBrainz metadata and Cover Art Archive.
// Usage: node scripts/new-album.mjs "Artist - Album"

import { mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MB = 'https://musicbrainz.org/ws/2';
const UA = `album-reviews/1.0 ( ${process.env.MB_CONTACT || 'https://github.com/album-reviews'} )`;
const USAGE = 'Usage: node scripts/new-album.mjs "Artist - Album"';

// Split on the FIRST " - ". Returns null when either side is empty.
export function parseInput(input) {
  if (typeof input !== 'string') return null;
  const i = input.indexOf(' - ');
  if (i === -1) return null;
  const artist = input.slice(0, i).trim();
  const album = input.slice(i + 3).trim();
  if (!artist || !album) return null;
  return { artist, album };
}

export function slugify(text) {
  const map = { 'ø': 'o', 'æ': 'ae', 'œ': 'oe', 'ð': 'd', 'þ': 'th', 'ß': 'ss', 'ł': 'l', 'đ': 'd' };
  return String(text)
    .toLowerCase()
    .replace(/[øæœðþßłđ]/g, (c) => map[c])
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const q = (s) => JSON.stringify(String(s));

// Returns the frontmatter block, ending with a newline after the closing ---.
export function buildFrontmatter({ artist, album, year, genre = [], cover, reviewed, mbid }) {
  const lines = ['---', `artist: ${q(artist)}`, `album: ${q(album)}`];
  if (year != null) lines.push(`year: ${Number(year)}`);
  lines.push(`genre: [${genre.map(q).join(', ')}]`);
  if (cover) lines.push(`cover: ${q(cover)}`);
  lines.push(`reviewed: ${reviewed}`, 'draft: true', `mbid: ${q(mbid)}`, '---');
  return lines.join('\n') + '\n';
}

export function pickReleaseGroup(results) {
  if (!Array.isArray(results) || results.length === 0) return null;
  return results.find((r) => r['primary-type'] === 'Album') ?? results[0];
}

function titleCase(s) {
  return s.replace(/(^|[\s/&-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());
}

function topGenres(detail) {
  const pool = (Array.isArray(detail.genres) && detail.genres.length ? detail.genres : detail.tags) ?? [];
  return [...pool]
    .filter((g) => g && g.name)
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
    .slice(0, 3)
    .map((g) => titleCase(g.name));
}

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Lucene phrase quoting: escape backslashes and double quotes.
const luceneEscape = (s) => s.replace(/["\\]/g, '\\$&');

async function mbGet(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`MusicBrainz request failed: HTTP ${res.status} for ${url}`);
  return res.json();
}

async function run(argv) {
  const parsed = parseInput(argv.join(' '));
  if (!parsed) {
    console.error(USAGE);
    return 1;
  }
  const { artist, album } = parsed;

  const searchUrl = new URL(`${MB}/release-group`);
  searchUrl.searchParams.set('query', `artist:"${luceneEscape(artist)}" AND releasegroup:"${luceneEscape(album)}"`);
  searchUrl.searchParams.set('fmt', 'json');
  searchUrl.searchParams.set('limit', '10');
  const search = await mbGet(searchUrl);
  const hit = pickReleaseGroup(search['release-groups']);
  if (!hit) {
    console.error(`No MusicBrainz release group found for "${artist} - ${album}"`);
    return 1;
  }

  await sleep(1100); // MusicBrainz asks for max 1 request per second
  const detail = await mbGet(`${MB}/release-group/${hit.id}?inc=genres+tags+artist-credits&fmt=json`);

  const credit = detail['artist-credit'] ?? [];
  const artistName =
    credit.map((c) => `${c.name ?? c.artist?.name ?? ''}${c.joinphrase ?? ''}`).join('').trim() || artist;
  const title = detail.title ?? hit.title ?? album;
  const year = /^(\d{4})/.exec(detail['first-release-date'] ?? '')?.[1];

  const slug = slugify(`${artistName}-${title}`);
  if (!slug) throw new Error('Could not build a folder name from the artist and album');
  const dir = path.join(process.cwd(), 'src', 'content', 'reviews', slug);

  try {
    await stat(dir);
    console.error(`Already exists, not overwriting: ${dir}`);
    return 1;
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  await mkdir(dir, { recursive: true });

  let cover;
  try {
    const res = await fetch(`https://coverartarchive.org/release-group/${hit.id}/front-500`);
    if (res.ok) {
      await writeFile(path.join(dir, 'cover.jpg'), Buffer.from(await res.arrayBuffer()));
      cover = './cover.jpg';
    } else {
      console.warn(`Warning: no cover art (HTTP ${res.status}); continuing without cover`);
    }
  } catch (err) {
    console.warn(`Warning: cover download failed (${err.message}); continuing without cover`);
  }

  const frontmatter = buildFrontmatter({
    artist: artistName,
    album: title,
    year: year ? Number(year) : undefined,
    genre: topGenres(detail),
    cover,
    reviewed: today(),
    mbid: hit.id,
  });
  await writeFile(path.join(dir, 'index.md'), `${frontmatter}\nWrite your review here.\n`);

  console.log(dir);
  return 0;
}

if (import.meta.url === pathToFileURL(path.resolve(process.argv[1] ?? '')).href) {
  run(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    });
}
