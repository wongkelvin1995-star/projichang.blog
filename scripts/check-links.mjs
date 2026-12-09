// 检查 dist/ 中的全部站内链接与资源是否存在，并找出孤立页面（没有任何其他页面链接到它）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const pages = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) { if (f.name !== 'pagefind') walk(p); }
    else if (f.name.endsWith('.html')) pages.push(p);
  }
})(dist);

const urlOf = (p) => ('/' + path.relative(dist, path.dirname(p)).replace(/\\/g, '/') + '/').replace('//', '/');
const exists = (u) => {
  const clean = decodeURIComponent(u.split('#')[0].split('?')[0]);
  const p = path.join(dist, clean);
  return clean.endsWith('/') ? fs.existsSync(path.join(p, 'index.html')) : fs.existsSync(p);
};
const errors = [];
const inbound = {};
let total = 0;
for (const p of pages) {
  const h = fs.readFileSync(p, 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
  const from = urlOf(p);
  const ids = new Set([...h.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const m of h.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const u = m[1];
    if (u.startsWith('#')) { if (u.length > 1 && !ids.has(u.slice(1))) errors.push(`${from}: 页内锚点不存在 ${u}`); continue; }
    if (!u.startsWith('/') || u.startsWith('//')) continue;
    total++;
    if (u.startsWith('/pagefind/')) continue;
    if (!exists(u)) errors.push(`${from}: 链接失效 ${u}`);
    else if (/\/$/.test(u.split('#')[0]) || u.includes('/#')) { const t = u.split('#')[0].split('?')[0]; if (t !== from) (inbound[t] ||= new Set()).add(from); }
    if (/^\/[a-z0-9\-/]+[^/.#?]$/i.test(u.split('#')[0].split('?')[0])) errors.push(`${from}: 站内链接缺少尾部斜杠 ${u}`);
  }
  for (const m of h.matchAll(/srcset="([^"]+)"/g)) for (const part of m[1].split(',')) { const u = part.trim().split(' ')[0]; if (u.startsWith('/') && !exists(u)) errors.push(`${from}: srcset 资源不存在 ${u}`); }
}
const orphans = pages.map(urlOf).filter((u) => u !== '/' && u !== '/404/' && !(inbound[u] && inbound[u].size));
orphans.forEach((o) => errors.push(`孤立页面：${o}`));
console.log(`检查 ${pages.length} 个页面、${total} 个站内链接与资源引用`);
errors.slice(0, 60).forEach((e) => console.log('  [错误] ' + e));
console.log(errors.length ? `链接校验失败：${errors.length} 个错误` : '链接校验通过：无失效链接、无孤立页面');
process.exit(errors.length ? 1 : 0);
