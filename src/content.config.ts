import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

const reviews = defineCollection({
  loader: glob({
    pattern: '**/index.md',
    base: './src/content/reviews',
    // id = folder name, not "slug/index"
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: ({ image }) =>
    z.object({
      artist: z.string(),
      album: z.string(),
      year: z.number().int().optional(),
      genre: z.array(z.string()),
      score: z.number().min(0).max(10).optional(),
      song: z.string().optional(),
      spotify: z.string().optional(),
      cover: image().optional(),
      reviewed: z.coerce.date(),
      draft: z.boolean().default(false),
      mbid: z.string().optional(),
    }),
});

export const collections = { reviews };
