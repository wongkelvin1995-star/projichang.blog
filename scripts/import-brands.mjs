// 解析用户提供的品牌资料 MD（data/raw/brands-*.md）→ src/data/brands.json
// 原始 MD 不做任何修改；本脚本只做结构化，不改写任何价格、节点或条款。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawDir = path.join(root, 'data', 'raw');
const rawFile = fs.readdirSync(rawDir).filter((f) => /^brands-.*\.md$/.test(f)).sort().pop();
if (!rawFile) {
  console.error('未找到 data/raw/brands-*.md，跳过品牌导入。');
  process.exit(0);
}
const text = fs.readFileSync(path.join(rawDir, rawFile), 'utf8').replace(/\r\n/g, '\n');
const lines = text.split('\n');

// 资料库收录顺序 → slug（顺序来自 MD 顶部表格，属于资料收录顺序，不是测试排名）
const SLUGS = [
  ['灵动云', 'lingdongyun', 'LingDongYun'],
  ['暮光加速', 'twilight', 'Twilight'],
  ['微风网络', 'breezenet', 'Breezenet'],
  ['飞猫云', 'flycat', 'FlyCat'],
  ['大佬云', 'dalaoyun', 'DalaoYun'],
  ['飞V', 'flyv', 'FlyV'],
  ['浪网', 'wavenet', 'WaveNet'],
  ['隐形人', 'invisible', 'Invisible Network'],
  ['梯子云', 'laddercloud', 'LadderCloud'],
  ['无忧连接', 'worryfree', 'WorryFree'],
  ['Firefly', 'firefly', 'Firefly'],
  ['全球云', 'quanqiuyun', 'QuanQiuYun'],
  ['唯兔云', 'onlyrabbit', 'OnlyRabbit'],
  ['灵猫网络', 'civet', 'Civet'],
  ['跨界云', 'kuajieyun', 'KuaJieYun'],
  ['闪跃', 'flashleap', 'FlashLeap'],
  ['Sogo云', 'sogoyun', 'SOGO Cloud'],
  ['星岛梦', 'stardream', 'StarDream'],
  ['光速云', 'lightspeed', 'LightSpeed'],
  ['U1S1（有一说一）', 'u1s1', 'U1S1'],
];

const SECTION_KEYS = {
  基本信息: 'basic',
  线路与节点: 'network',
  套餐与价格: 'plans',
  流量规则: 'traffic',
  设备与客户端: 'client',
  '流媒体与 AI': 'media',
  优惠码: 'coupon',
  客服与防骗: 'support',
  购买流程: 'purchase',
  节点测速与实测: 'tests',
};

// ── 1. 顶部推广链接表 ──
const promo = {};
for (const l of lines.slice(0, 40)) {
  const m = l.match(/^\|\s*(\d+)\s*\|\s*(.+?)\s*\|\s*(https?:\/\/\S+)\s*\|$/);
  if (m) promo[m[2]] = { order: Number(m[1]), url: m[3] };
}

// ── 2. 按品牌切分 ──
const heads = [];
lines.forEach((l, i) => {
  if (/品牌资料$/.test(l) && /^=+$/.test(lines[i + 1] || '')) heads.push(i);
});
let endAll = lines.findIndex((l) => l.startsWith('# 宽带节点实测图'));
if (endAll < 0) endAll = lines.length;

const moneyRe = /¥\s*([\d.]+)/;
function parseTraffic(s) {
  const m = s.match(/([\d.]+)\s*(GB|TB)(\s*\/\s*月)?/i);
  if (!m) return { gb: null, monthly: false };
  const gb = Number(m[1]) * (m[2].toUpperCase() === 'TB' ? 1000 : 1);
  return { gb, monthly: Boolean(m[3]) };
}
function planType(group) {
  if (/周期/.test(group) && !/长周期/.test(group)) return 'cycle';
  if (/不限时|永久/.test(group)) return 'oneoff';
  if (/独享|定制|专线/.test(group) && !/年付/.test(group)) return 'custom';
  if (/年付|小包|轻量|学生/.test(group)) return 'annual';
  return 'other';
}
function parsePlan(item, group) {
  const idx = item.indexOf('：');
  if (idx < 0 || !moneyRe.test(item)) return null;
  const name = item.slice(0, idx).trim();
  const rest = item.slice(idx + 1).trim();
  const { gb, monthly } = parseTraffic(rest);
  const prices = {};
  const cyc = { 月付: 'month', 季付: 'quarter', 半年付: 'half', 年付: 'year', 两年付: 'year2', 三年付: 'year3' };
  for (const [zh, k] of Object.entries(cyc)) {
    const m = rest.match(new RegExp(`(?<![两三半])${zh}\\s*¥\\s*([\\d.]+)`));
    if (m) prices[k] = Number(m[1]);
  }
  let m;
  if ((m = rest.match(/¥\s*([\d.]+)\s*\/\s*月/))) prices.month = Number(m[1]);
  if ((m = rest.match(/¥\s*([\d.]+)\s*\/\s*年/))) prices.year = Number(m[1]);
  let type = planType(group);
  if (!Object.keys(prices).length) {
    m = rest.match(moneyRe);
    prices.once = Number(m[1]);
    if (type === 'cycle' || type === 'annual') type = 'oneoff';
  }
  const note = (rest.match(/（([^）]+)）\s*$/) || [])[1] || '';
  return { name, group, type, trafficGB: gb, trafficMonthly: monthly, prices, note, raw: item.trim() };
}

function parseSection(body) {
  // body: 行数组 → blocks: kv / group / note / record
  const blocks = [];
  let cur = null;
  for (const raw of body) {
    if (/^-{5,}$/.test(raw)) continue;
    if (!raw.trim()) {
      cur = null;
      continue;
    }
    const indented = /^\s{2,}/.test(raw);
    const l = raw.trim();
    if (/^【.+】/.test(l)) {
      const m = l.match(/^【(.+?)】(.*)$/);
      cur = { type: 'record', kind: m[1], title: m[2].trim(), lines: [] };
      blocks.push(cur);
      continue;
    }
    if (cur && cur.type === 'record') {
      cur.lines.push(indented ? '　' + l : l);
      continue;
    }
    if (indented && cur && cur.type === 'group') {
      cur.items.push(l);
      continue;
    }
    if (/[：:]$/.test(l) && l.length <= 40) {
      cur = { type: 'group', title: l.replace(/[：:]$/, ''), items: [] };
      blocks.push(cur);
      continue;
    }
    const kv = l.match(/^([^：:，。0-9][^：:，。]{0,17})[：:]\s*(.+)$/);
    if (kv && !/^https?$/.test(kv[1])) {
      blocks.push({ type: 'kv', key: kv[1].trim(), value: kv[2].trim() });
      cur = null;
      continue;
    }
    blocks.push({ type: 'note', text: l });
    cur = null;
  }
  return blocks;
}

const brands = [];
heads.forEach((start, bi) => {
  const end = bi + 1 < heads.length ? heads[bi + 1] : endAll;
  const head = lines[start].replace(/\s*品牌资料$/, '').trim();
  const def = SLUGS.find(([zh]) => head === zh || head.startsWith(zh + '（') || head.startsWith(zh));
  if (!def) throw new Error(`未识别的品牌标题：${head}`);
  const [name, slug, enName] = def;
  const block = lines.slice(start + 2, end);
  // 分节
  const secIdx = [];
  block.forEach((l, i) => {
    const m = l.match(/^[一二三四五六七八九十]+、(.+)$/);
    if (m && /^-{5,}$/.test(block[i + 1] || '')) secIdx.push({ i, title: m[1].trim() });
  });
  const preamble = block
    .slice(0, secIdx.length ? secIdx[0].i : block.length)
    .map((l) => l.trim())
    .filter(Boolean);
  const sections = {};
  secIdx.forEach((s, si) => {
    const key = SECTION_KEYS[s.title];
    if (!key) throw new Error(`${name}: 未识别的章节「${s.title}」`);
    const body = block.slice(s.i + 2, si + 1 < secIdx.length ? secIdx[si + 1].i : block.length);
    sections[key] = { title: s.title, blocks: parseSection(body) };
  });
  const kv = (sec, key) => sections[sec]?.blocks.find((b) => b.type === 'kv' && b.key === key)?.value ?? null;

  // 套餐
  const plans = [];
  const planNotes = [];
  for (const b of sections.plans?.blocks || []) {
    if (b.type === 'group') {
      for (const it of b.items) {
        const p = parsePlan(it, b.title);
        if (p) plans.push(p);
        else planNotes.push(`${b.title}：${it}`);
      }
    } else if (b.type === 'kv') {
      const p = parsePlan(`${b.key}：${b.value}`, '周期套餐');
      if (p) plans.push(p);
      else planNotes.push(`${b.key}：${b.value}`);
    } else if (b.type === 'note') planNotes.push(b.text);
  }
  // 入门档不取「限时开放」的活动套餐，避免把不一定可购买的价格当作常规入门价
  const cycle = plans.filter((p) => p.type === 'cycle' && p.prices.month != null && !/限时/.test(p.name + p.note));
  const entry = cycle.slice().sort((a, b) => a.prices.month - b.prices.month)[0] || null;
  const top = cycle.slice().sort((a, b) => (b.trafficGB || 0) - (a.trafficGB || 0))[0] || null;
  const annual = plans.filter((p) => p.type === 'annual' && p.prices.year != null).sort((a, b) => a.prices.year - b.prices.year)[0] || null;

  // 节点
  const regionLine = kv('network', '节点地区') || '';
  const nodeM = regionLine.match(/(\d+)\s*\+?\s*个?节点/) || regionLine.match(/共\s*(\d+)\s*\+?\s*个(?!地区)/);
  const nodeCount = nodeM ? Number(nodeM[1]) : null;

  // 测试记录
  const records = (sections.tests?.blocks || []).filter((b) => b.type === 'record');
  const testKinds = [...new Set(records.map((r) => r.kind))];
  const testNotes = (sections.tests?.blocks || []).filter((b) => b.type !== 'record').map((b) => (b.type === 'kv' ? `${b.key}：${b.value}` : b.text || b.title));

  brands.push({
    slug,
    name,
    enName,
    order: promo[name]?.order ?? bi + 1,
    promoUrl: promo[name]?.url ?? kv('basic', '推广链接'),
    officialSite: kv('basic', '官网'),
    positioning: kv('basic', '品牌定位'),
    advantage: kv('basic', '最大优势'),
    audience: kv('basic', '适合人群'),
    preamble,
    nodeRegions: regionLine || null,
    nodeCount,
    lineType: kv('network', '线路类型'),
    protocol: kv('network', '协议'),
    multiplier: kv('network', '倍率'),
    devices: kv('client', '设备数'),
    systems: kv('client', '支持系统'),
    usage: kv('client', '使用方式'),
    thirdParty: kv('client', '第三方客户端'),
    subscription: kv('client', '订阅链接获取'),
    coupon: kv('coupon', '优惠码'),
    couponDiscount: kv('coupon', '折扣'),
    supportChannels: kv('support', '客服渠道'),
    supportHours: kv('support', '客服时间'),
    refund: kv('support', '退款'),
    trial: kv('support', '试用'),
    payment: kv('support', '付款方式'),
    plans,
    planNotes,
    entry: entry && { name: entry.name, month: entry.prices.month, gb: entry.trafficGB },
    top: top && { name: top.name, month: top.prices.month, gb: top.trafficGB },
    annualSmall: annual && { name: annual.name, year: annual.prices.year, gb: annual.trafficGB },
    testKinds,
    tests: records,
    testNotes,
    sections,
    source: { file: rawFile, lineStart: start + 1, lineEnd: end, status: '用户提供资料', checkedAt: '2026-12-08' },
  });
});

brands.sort((a, b) => a.order - b.order);
const out = path.join(root, 'src', 'data', 'brands.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ generatedFrom: rawFile, dataDate: '2026-12-08', brands }, null, 1));
console.log(`品牌导入完成：${brands.length} 家，套餐 ${brands.reduce((n, b) => n + b.plans.length, 0)} 个 → src/data/brands.json`);
for (const b of brands) {
  console.log(
    `  ${String(b.order).padStart(2, '0')} ${b.name}｜节点 ${b.nodeCount ?? '—'}｜套餐 ${b.plans.length}｜入门 ${b.entry ? '¥' + b.entry.month + '/' + b.entry.gb + 'GB' : '—'}｜测试 ${b.testKinds.join('、') || '无'}`,
  );
}
