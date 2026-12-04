import { getCollection } from 'astro:content';

export async function getPublished() {
  const all = await getCollection('reviews');
  return all.filter((e) => e.data.draft !== true && e.data.score !== undefined);
}
