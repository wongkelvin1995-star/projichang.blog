// 数据与内容真实性校验：品牌数据完整性、内容文件与数据的一致性、禁用表述、敏感信息。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const warns = [];
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const { brands } = JSON.parse(read('src/data/brands.json'));
const aui = JSON.parse(read('src/data/aui.json'));
const raw = read('data/raw/' + fs.readdirSync(path.join(root, 'data/raw')).find((f) => f.endsWith('.md')));

// 1. 品牌数据
if (brands.length !== 20) warns.push(`品牌数量为 ${brands.length}（预期 20）`);
for (const b of brands) {
  if (!b.promoUrl) warns.push(`${b.name}: 缺少推广链接`);
  if (!b.plans.length) errors.push(`${b.name}: 没有解析到套餐`);
  if (!b.entry) warns.push(`${b.name}: 未识别入门周期套餐`);
  // 每个解析出的价格都必须能在原始 MD 中原样找到
  for (const p of b.plans) {
    if (!raw.includes(p.raw)) errors.push(`${b.name}: 套餐行与原始 MD 不一致 → ${p.raw}`);
    for (const v of Object.values(p.prices)) if (!p.raw.includes(String(v))) errors.push(`${b.name}/${p.name}: 价格 ${v} 不在原始行中`);
  }
  if (aui.brands[b.slug]?.state === 'scored' && !fs.existsSync(path.join(root, 'data/evidence', b.slug + '.json'))) errors.push(`${b.name}: 有 AUI 综合分但没有证据文件`);
}

// 2. 内容文件
const dir = (d) => (fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d)).filter((f) => f.endsWith('.md')) : []);
const reviews = dir('src/content/reviews');
const articles = dir('src/content/articles');
const speedtests = dir('src/content/speedtests');
for (const b of brands) if (!reviews.includes(b.slug + '.md')) errors.push(`缺少品牌研究：${b.slug}`);
if (articles.length !== 25) warns.push(`文章数量 ${articles.length}（规划 25）`);

const BANNED = [/经过我们长期使用/, /本站实测数月/, /用户一致好评/, /永久稳定/, /绝对安全/, /百分百可用/, /100%\s*可用/, /亲测/, /我(们)?(已经)?(使用|用)了.{0,6}(个月|年)/];
const SECRET = [/[?&]token=/i, /password\s*[:=]/i, /\/api\/v1\/client\/subscribe/i, /\/link\/[A-Za-z0-9]{16,}/];
const han = (s) => (s.match(/[一-鿿]/g) || []).length;
const H2S = ['品牌核心定位', '这个机场在哪些方面好用', '哪些用户适合使用这个机场', '套餐价格与长期使用成本', '网络稳定性及节点表现', '真实测速研究与数据解说', '客户端使用体验', '机场好用指数分析', '品牌优点及已知不足', '有哪些使用条件需要注意', '是否值得长期使用', '品牌资料来源及消费者建议'];
const S8 = ['测试背景', '测速数据总体概况', '节点延迟分析', '连接速度分析', '网络表现差异', '这对机场好用程度有什么意义', '本次测试不能证明什么', '消费者研究结论'];
const stats = { reviews: [], articles: [], speedtests: [] };

function scan(d, f, kind) {
  const t = read(`${d}/${f}`);
  const body = t.replace(/^---[\s\S]*?---/, '');
  for (const re of BANNED) if (re.test(body)) errors.push(`${d}/${f}: 含禁用表述 ${re}`);
  for (const re of SECRET) if (re.test(t)) errors.push(`${d}/${f}: 疑似敏感信息 ${re}`);
  if (/^# /m.test(body)) errors.push(`${d}/${f}: 正文包含 H1`);
  if (/\d+(\.\d+)?\s*分(?!钟|析|别|类|为|成|档|项|布|流|享|配|开|之)/.test(body) && kind === 'reviews' && /AUI[^。]*\d+\s*分/.test(body)) errors.push(`${d}/${f}: 疑似给出了 AUI 分数`);
  const h2 = [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
  if (kind === 'reviews' && JSON.stringify(h2) !== JSON.stringify(H2S)) errors.push(`${d}/${f}: H2 结构不符合标准（${h2.length} 个）`);
  if (kind === 'speedtests' && JSON.stringify(h2) !== JSON.stringify(S8)) errors.push(`${d}/${f}: 八段解说结构不符`);
  if (kind === 'articles' && h2[h2.length - 1] !== '消费者研究结论') warns.push(`${d}/${f}: 末节不是「消费者研究结论」`);
  if (kind === 'articles' && !/\|.*\|/.test(body)) warns.push(`${d}/${f}: 没有表格`);
  for (const m of body.matchAll(/\]\((\/[^)\s#]*)/g)) if (!m[1].endsWith('/')) errors.push(`${d}/${f}: 站内链接缺少尾部斜杠 ${m[1]}`);
  stats[kind].push({ f, han: han(body) });
}
reviews.forEach((f) => scan('src/content/reviews', f, 'reviews'));
articles.forEach((f) => scan('src/content/articles', f, 'articles'));
speedtests.forEach((f) => scan('src/content/speedtests', f, 'speedtests'));

// 3. 测速档案数字与品牌资料交叉核对
for (const f of speedtests) {
  const t = read('src/content/speedtests/' + f);
  const slug = f.replace('.md', '');
  const b = brands.find((x) => x.slug === slug);
  const avg = (t.match(/^avgMs:\s*([\d.]+)/m) || [])[1];
  const rec = b?.tests.find((r) => r.kind === '宽带节点实测图');
  if (!rec) errors.push(`${f}: 品牌资料中没有对应的延迟图记录`);
  else if (!rec.lines.join(' ').includes(`平均延迟 ${avg} ms`)) errors.push(`${f}: avgMs ${avg} 与品牌资料不一致`);
  const img = (t.match(/^image:\s*"(.+)"/m) || [])[1];
  if (!img || !fs.existsSync(path.join(root, 'public', img))) errors.push(`${f}: 图片不存在 ${img}`);
}

// 4. 相似度粗查：品牌研究之间不应出现大段雷同句
const sentences = {};
for (const f of reviews) {
  const body = read('src/content/reviews/' + f).replace(/^---[\s\S]*?---/, '');
  for (const s of body.split(/[。！？\n]/).map((x) => x.trim()).filter((x) => han(x) >= 24)) (sentences[s] ||= []).push(f);
}
const dup = Object.entries(sentences).filter(([, v]) => new Set(v).size > 1);
if (dup.length) warns.push(`品牌研究之间有 ${dup.length} 个完全相同的长句（≥24 字），例：「${dup[0][0].slice(0, 30)}…」`);

const sum = (a) => a.reduce((n, x) => n + x.han, 0);
console.log(`品牌 ${brands.length}｜套餐 ${brands.reduce((n, b) => n + b.plans.length, 0)}｜品牌研究 ${reviews.length}（共 ${sum(stats.reviews)} 汉字，${Math.min(...stats.reviews.map((x) => x.han))}–${Math.max(...stats.reviews.map((x) => x.han))}）`);
console.log(`文章 ${articles.length}（共 ${sum(stats.articles)} 汉字，${Math.min(...stats.articles.map((x) => x.han))}–${Math.max(...stats.articles.map((x) => x.han))}）｜测速档案 ${speedtests.length}（${Math.min(...stats.speedtests.map((x) => x.han))}–${Math.max(...stats.speedtests.map((x) => x.han))} 汉字）`);
console.log(`AUI 已评分 ${Object.values(aui.brands).filter((x) => x.state === 'scored').length} / ${brands.length}`);
warns.forEach((w) => console.log('  [提示] ' + w));
errors.forEach((e) => console.log('  [错误] ' + e));
console.log(errors.length ? `数据校验失败：${errors.length} 个错误` : `数据校验通过（${warns.length} 条提示）`);
process.exit(errors.length ? 1 : 0);
