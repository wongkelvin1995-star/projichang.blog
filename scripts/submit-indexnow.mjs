// IndexNow 提交（https://www.indexnow.org/documentation）
// 用法：
//   INDEXNOW_KEY=<你的key> node scripts/submit-indexnow.mjs --changed        只提交相对上次提交有内容变化的 URL（默认）
//   INDEXNOW_KEY=<你的key> node scripts/submit-indexnow.mjs --dry-run         只列出将提交的 URL，不发送
//   INDEXNOW_KEY=<你的key> node scripts/submit-indexnow.mjs /brands/flyv/ ... 提交指定 URL
// 要求：public/<key>.txt 必须存在且内容等于 key，并已随网站部署到 https://projichang.blog/<key>.txt。
// 没有真实 Key 时脚本直接退出，不会伪造提交结果。提交成功只表示搜索引擎已收到通知，不代表已收录。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = 'projichang.blog';
const key = process.env.INDEXNOW_KEY;
const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const explicit = args.filter((a) => a.startsWith('/'));
const logFile = path.join(root, 'docs', 'indexnow-log.jsonl');
const stateFile = path.join(root, 'data', 'indexnow-state.json');

if (!key && !dry) { console.error('未设置 INDEXNOW_KEY。请先生成 Key、放置 public/<key>.txt 并部署，再运行本脚本。未进行任何提交。'); process.exit(1); }
if (key && !/^[a-zA-Z0-9-]{8,128}$/.test(key)) { console.error('Key 格式不符合 IndexNow 规范（8–128 位字母、数字或连字符）。'); process.exit(1); }
if (key) {
  const kf = path.join(root, 'public', `${key}.txt`);
  if (!fs.existsSync(kf) || fs.readFileSync(kf, 'utf8').trim() !== key) { console.error(`缺少 public/${key}.txt 或内容与 Key 不一致。`); process.exit(1); }
}

const dist = path.join(root, 'dist');
if (!fs.existsSync(path.join(dist, 'sitemap.xml'))) { console.error('请先 npm run build。'); process.exit(1); }
const sm = [...fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8').matchAll(/<loc>https:\/\/projichang\.blog(.+?)<\/loc>/g)].map((m) => m[1]);
// 以 <main> 的内容哈希判断「实质修改」，页眉页脚与样式变化不触发提交
const hashOf = (u) => {
  const h = fs.readFileSync(path.join(dist, u, 'index.html'), 'utf8');
  return crypto.createHash('sha1').update((h.match(/<main[\s\S]*<\/main>/) || [h])[0]).digest('hex');
};
const prev = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};
const cur = Object.fromEntries(sm.map((u) => [u, hashOf(u)]));
let list = explicit.length ? explicit : sm.filter((u) => prev[u] !== cur[u]);
const removed = Object.keys(prev).filter((u) => !(u in cur));
list = [...list, ...removed];
if (!list.length) { console.log('没有新增、实质修改或删除的 URL，无需提交。'); process.exit(0); }
console.log(`待提交 ${list.length} 个 URL（新增/修改 ${list.length - removed.length}，删除 ${removed.length}）`);
if (dry) { list.forEach((u) => console.log('  ' + u)); process.exit(0); }

const body = { host: HOST, key, keyLocation: `https://${HOST}/${key}.txt`, urlList: list.map((u) => `https://${HOST}${u}`) };
let status = 0, text = '';
try {
  const res = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
  status = res.status; text = (await res.text()).slice(0, 500);
} catch (e) { text = String(e); }
fs.appendFileSync(logFile, JSON.stringify({ time: new Date().toISOString(), count: list.length, status, response: text, urls: list }) + '\n');
console.log(`HTTP ${status} ${text}`);
if (status === 200 || status === 202) { fs.mkdirSync(path.dirname(stateFile), { recursive: true }); fs.writeFileSync(stateFile, JSON.stringify(cur, null, 1)); console.log('已记录提交状态。注意：提交成功不代表已被 Bing 收录。'); }
else { console.error('提交未成功，状态未更新。常见原因：403 Key 文件无法访问；422 URL 与 host 不匹配；429 提交过于频繁。'); process.exit(1); }
