import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { BRANDS, SITE } from '../data/site';

// 只收录正式发布、可索引、返回 200 的规范 URL。/search/ 与 /404/ 为 noindex，不收录。
// lastmod 使用真实的内容日期：文章用 updatedDate，资料驱动页面用资料核查日期。
const STATIC = [
  '/', '/brands/', '/usability-index/', '/methodology/', '/experience/', '/long-term-use/', '/beginner-friendly/',
  '/stability/', '/value/', '/client-experience/', '/compare/', '/pricing/', '/speedtest/', '/network-quality/',
  '/guides/', '/knowledge/', '/tools/', '/articles/', '/faq/', '/about/', '/author/anan/', '/disclosure/',
  '/corrections/', '/privacy/', '/contact/',
];

export const GET: APIRoute = async () => {
  const articles = await getCollection('articles');
  const speedtests = await getCollection('speedtests');
  const urls: { loc: string; lastmod: string }[] = [
    ...STATIC.map((p) => ({ loc: p, lastmod: SITE.dataDate })),
    ...BRANDS.map((b) => ({ loc: `/brands/${b.slug}/`, lastmod: b.source.checkedAt })),
    ...speedtests.map((s) => ({ loc: `/speedtest/${s.id}/`, lastmod: SITE.dataDate })),
    ...articles.map((a) => ({ loc: `/articles/${a.id}/`, lastmod: a.data.updatedDate.toISOString().slice(0, 10) })),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${SITE.url}${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`)
    .join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
