# Album Reviews

A static album-review site built with Astro, edited via Sveltia CMS, hosted on Cloudflare Workers.

## Local dev

```sh
npm install
npm run dev
```

## Adding a review

- CMS: open `/admin` and sign in.
- By hand: create `src/content/reviews/<slug>/index.md` (optionally with `cover.jpg`). Frontmatter: `artist`, `album`, `year`, `genre`, `score` (0-10), `cover`, `reviewed`, `draft`, `mbid`. Entries with `draft: true` or no `score` are not published.
- GitHub Action: run "New album" (`.github/workflows/new-album.yml`, which uses `scripts/new-album.mjs`).

## Setup

1. Set your repo name in `public/admin/config.yml` and your site URL in `astro.config.mjs`.
2. Push to GitHub.
3. Cloudflare Workers & Pages -> Create -> Import a repository. Build command `npm run build`, deploy command `npx wrangler deploy`.
4. Create a GitHub fine-grained PAT with Contents read/write on this repo only, then sign in at `/admin`. On a phone, use Sveltia's QR sign-in from a desktop session.
5. Custom domain: buy via Cloudflare Registrar, then attach under Worker Settings -> Domains.

Delete the example reviews in `src/content/reviews/` before going live.
