// 对 dist/ 做技术 SEO 检查：title/description 唯一性、H1、canonical、noindex、sitemap、robots、alt、推广链接 rel、关键词重复。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const SITE = 'https://projichang.blog';
if (!fs.existsSync(dist)) { console.error('dist/ 不存在，请先 npm run build'); process.exit(1); }

const pages = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) { if (f.name !== 'pagefind' && f.name !== '_astro') walk(p); }
    else if (f.name === 'index.html') pages.push(p);
  }
})(dist);

const errors = [], warns = [];
const titles = {}, descs = {};
const urlOf = (p) => '/' + path.relative(dist, path.dirname(p)).replace(/\\/g, '/').replace(/^$/, '') + (path.dirname(p) === dist ? '' : '/');
const sitemap = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
const smUrls = [...sitemap.matchAll(/<loc>(.+?)<\/loc>/g)].map((m) => m[1]);
const indexable = [];

for (const p of pages) {
  const h = fs.readFileSync(p, 'utf8');
  const url = urlOf(p).replace('//', '/');
  const title = (h.match(/<title>([^<]*)<\/title>/) || [])[1];
  const desc = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  const canon = (h.match(/<link rel="canonical" href="([^"]*)"/) || [])[1];
  const noindex = /<meta name="robots" content="noindex/.test(h);
  const h1 = (h.match(/<h1[\s>]/g) || []).length;
  if (!title) errors.push(`${url}: 缺少 title`);
  if (!desc) errors.push(`${url}: 缺少 description`);
  else if (desc.length < 50 || desc.length > 170) warns.push(`${url}: description 长度 ${desc.length}`);
  if (title && title.length > 62) warns.push(`${url}: title 长度 ${title.length}`);
  if (h1 !== 1) errors.push(`${url}: H1 数量 ${h1}`);
  if (canon !== SITE + url) errors.push(`${url}: canonical 错误 → ${canon}`);
  if (!/<html lang="zh-CN"/.test(h)) errors.push(`${url}: lang 不是 zh-CN`);
  if (!/<main[\s>]/.test(h) || !/<header[\s>]/.test(h) || !/<footer[\s>]/.test(h) || !/<nav[\s>]/.test(h)) errors.push(`${url}: 缺少语义化结构标签`);
  for (const m of h.matchAll(/<img\b[^>]*>/g)) if (!/\balt="[^"]+"/.test(m[0])) errors.push(`${url}: 图片缺少 alt`);
  for (const m of h.matchAll(/<a\b[^>]*href="(https?:\/\/[^"]+)"[^>]*>/g)) {
    if (m[1].startsWith(SITE)) continue;
    if (/aff|code=/.test(m[1]) && !/rel="sponsored nofollow noopener"/.test(m[0])) errors.push(`${url}: 推广链接缺少 rel → ${m[1]}`);
  }
  if (/<a\b[^>]*href="\/[^"]*"[^>]*rel="[^"]*nofollow/.test(h)) errors.push(`${url}: 站内链接使用了 nofollow`);
  for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) { try { JSON.parse(m[1]); } catch { errors.push(`${url}: JSON-LD 无法解析`); } }
  if (/AggregateRating|"Review"/.test(h)) errors.push(`${url}: 出现了 Review/AggregateRating 结构化数据`);
  const text = (h.match(/<main[\s\S]*<\/main>/) || [h])[0].replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, '');
  const han = (text.match(/[一-鿿]/g) || []).length;
  const kw = (text.match(/好用的机场/g) || []).length;
  if (!noindex && han < 500) warns.push(`${url}: 正文偏少（${han} 汉字）`);
  if (han && (kw * 5) / han > 0.03) warns.push(`${url}: 「好用的机场」密度 ${(((kw * 5) / han) * 100).toFixed(1)}%（${kw} 次）`);
  if (!noindex) {
    indexable.push(url);
    (titles[title] ||= []).push(url);
    (descs[desc] ||= []).push(url);
    if (!smUrls.includes(SITE + url)) errors.push(`${url}: 可索引但不在 sitemap`);
  } else if (smUrls.includes(SITE + url)) errors.push(`${url}: noindex 页面出现在 sitemap`);
}
for (const [t, u] of Object.entries(titles)) if (u.length > 1) errors.push(`Title 重复：${t} → ${u.join(', ')}`);
for (const [t, u] of Object.entries(descs)) if (u.length > 1) errors.push(`Description 重复 → ${u.join(', ')}`);
for (const u of smUrls) if (!indexable.includes(u.replace(SITE, ''))) errors.push(`sitemap 中的 URL 没有对应页面：${u}`);
if (new Set(smUrls).size !== smUrls.length) errors.push('sitemap 有重复 URL');

const robots = fs.readFileSync(path.join(dist, 'robots.txt'), 'utf8');
if (!/Sitemap: https:\/\/projichang\.blog\/sitemap\.xml/.test(robots)) errors.push('robots.txt 缺少 Sitemap');
if (/Disallow:\s*\/\s*$/m.test(robots)) errors.push('robots.txt 屏蔽了全站');
const home = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
if (!/<h1[^>]*>好用的机场推荐：寻找值得长期使用的好机场<\/h1>/.test(home)) errors.push('首页 H1 与指定文案不符');
const homeSecs = (home.match(/class="sec-no"/g) || []).length;

console.log(`页面 ${pages.length}｜可索引 ${indexable.length}｜sitemap ${smUrls.length}｜首页编号模块 ${homeSecs + 2}（含导航与标题区）`);
warns.forEach((w) => console.log('  [提示] ' + w));
errors.forEach((e) => console.log('  [错误] ' + e));
console.log(errors.length ? `SEO 校验失败：${errors.length} 个错误` : `SEO 校验通过（${warns.length} 条提示）`);
process.exit(errors.length ? 1 : 0);
