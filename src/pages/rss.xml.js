import rss from '@astrojs/rss';
import { getPublished } from '../lib';
import { SITE } from '../site.config';

export async function GET(context) {
  const reviews = (await getPublished()).sort(
    (a, b) => b.data.reviewed.getTime() - a.data.reviewed.getTime(),
  );
  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site,
    items: reviews.map((r) => ({
      title: `${r.data.artist} – ${r.data.album} (${r.data.score}/10)`,
      pubDate: r.data.reviewed,
      description: (r.body ?? '').split(/\n\s*\n/)[0],
      link: `/albums/${r.id}/`,
    })),
  });
}
