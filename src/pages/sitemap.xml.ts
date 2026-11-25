import type { APIRoute } from 'astro';
import { getPublishedPosts } from '../utils/posts';

interface Entry {
  path: string;
  priority: string;
  lastmod?: string;
}

const toDate = (date: Date) => date.toISOString().slice(0, 10);

export const GET: APIRoute = async ({ site }) => {
  const base = site ?? new URL('https://example.com');
  const posts = await getPublishedPosts();
  const tags = [...new Set(posts.flatMap((post) => post.data.tags))];

  const entries: Entry[] = [
    { path: '/', priority: '1.0', lastmod: toDate(new Date()) },
    { path: '/tags/', priority: '0.4' },
    { path: '/about/', priority: '0.4' },
    ...tags.map((tag) => ({ path: `/tags/${encodeURIComponent(tag)}/`, priority: '0.3' })),
    ...posts.map((post) => ({
      path: `/posts/${post.id}/`,
      priority: '0.8',
      lastmod: toDate(post.data.updated ?? post.data.date),
    })),
  ];

  const urls = entries
    .map(
      (entry) => `  <url>
    <loc>${new URL(entry.path, base).toString()}</loc>${
      entry.lastmod ? `\n    <lastmod>${entry.lastmod}</lastmod>` : ''
    }
    <priority>${entry.priority}</priority>
  </url>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
