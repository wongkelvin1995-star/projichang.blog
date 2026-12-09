// 机场好用指数 AUI v1.2 计算脚本
// 规则见 docs/usability-methodology.md。单个维度证据达标即输出该维度分数；六个维度全部有分时才生成综合分；
// 缺失维度不记零分、不用均值代替，直接输出「证据不足」。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const brandsFile = path.join(root, 'src', 'data', 'brands.json');
if (!fs.existsSync(brandsFile)) {
  console.error('缺少 src/data/brands.json，请先运行 import-brands。');
  process.exit(0);
}
const { brands } = JSON.parse(fs.readFileSync(brandsFile, 'utf8'));
const evidenceDir = path.join(root, 'data', 'evidence');

export const VERSION = '1.2';
export const DIMENSIONS = [
  { key: 'stability', name: '网络连接稳定性', weight: 0.25 },
  { key: 'speed', name: '连接速度与延迟', weight: 0.2 },
  { key: 'usability', name: '客户端易用性', weight: 0.2 },
  { key: 'pricing', name: '套餐价格与性价比', weight: 0.15 },
  { key: 'nodes', name: '节点质量与覆盖', weight: 0.1 },
  { key: 'support', name: '客服及售后服务', weight: 0.1 },
];

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
const band = (v, table) => {
  for (const [limit, score] of table) if (v >= limit) return score;
  return table[table.length - 1][1];
};

// ── 各维度评分规则（输入为 data/evidence/<slug>.json 中的第一手记录）──
const scorers = {
  // samples: [{date, window:"20:00-21:00", responseRate:0-100, interruptions:number}]
  stability(e) {
    const s = e?.stabilitySamples || [];
    const ts = s.map((x) => Date.parse(x.date)).filter((n) => !Number.isNaN(n));
    const days = ts.length ? (Math.max(...ts) - Math.min(...ts)) / 86400000 + 1 : 0; // 时间跨度（天）
    const windows = new Set(s.map((x) => x.window)).size;
    const hasPeak = s.some((x) => /^(19|2[0-2]):/.test(x.window));
    if (s.length < 6 || days < 14 || windows < 3 || !hasPeak) return null;
    const avgRate = s.reduce((n, x) => n + x.responseRate, 0) / s.length;
    const base = band(avgRate, [[99.5, 100], [98, 90], [95, 80], [90, 65], [0, 45]]);
    const interruptions = s.reduce((n, x) => n + (x.interruptions || 0), 0) / s.length;
    return clamp(base - Math.min(30, interruptions * 10));
  },
  // samples: [{window, latencyMs, downloadMbps, uploadMbps, jitterMs, lossPct, isp}]
  speed(e) {
    const s = e?.speedSamples || [];
    const hasPeak = s.some((x) => /^(19|2[0-2]):/.test(x.window));
    if (s.length < 3 || !hasPeak || s.some((x) => x.downloadMbps == null || x.latencyMs == null)) return null;
    const med = (arr) => arr.slice().sort((a, b) => a - b)[Math.floor(arr.length / 2)];
    const dl = band(med(s.map((x) => x.downloadMbps)), [[100, 100], [50, 88], [25, 76], [10, 62], [0, 40]]);
    const lat = band(-med(s.map((x) => x.latencyMs)), [[-50, 100], [-100, 88], [-150, 75], [-250, 60], [-Infinity, 40]]);
    const jit = band(-med(s.map((x) => x.jitterMs ?? 0)), [[-10, 100], [-30, 80], [-60, 60], [-Infinity, 40]]);
    const loss = band(-med(s.map((x) => x.lossPct ?? 0)), [[-0.5, 100], [-2, 75], [-5, 50], [-Infinity, 25]]);
    return clamp(dl * 0.4 + lat * 0.3 + jit * 0.15 + loss * 0.15);
  },
  // usabilityChecklist: 10 项，每项 0–10 分，须附实际操作记录
  usability(e) {
    const c = e?.usabilityChecklist;
    if (!Array.isArray(c) || c.length !== 10 || c.some((x) => typeof x.score !== 'number' || !x.record)) return null;
    return clamp(c.reduce((n, x) => n + x.score, 0));
  },
  // pricingVerified: {entryMonth, entryGB, verifiedAt, source:"结算页截图"}
  pricing(e) {
    const p = e?.pricingVerified;
    if (!p || !p.verifiedAt || !p.entryMonth || !p.entryGB) return null;
    const perGB = p.entryMonth / p.entryGB;
    const cost = band(-perGB, [[-0.12, 100], [-0.17, 88], [-0.22, 76], [-0.3, 62], [-Infinity, 45]]);
    const flex = Math.min(100, 40 + (p.billingCycles || 1) * 10 + (p.hasOneOff ? 10 : 0) + (p.hasRefundPolicy ? 10 : 0));
    return clamp(cost * 0.6 + flex * 0.4);
  },
  // nodeAudit: {regions, tested, responded, verifiedLineInfo:boolean}
  nodes(e) {
    const n = e?.nodeAudit;
    if (!n || !n.tested || n.responded == null) return null;
    const rate = band((n.responded / n.tested) * 100, [[99, 100], [97, 88], [94, 75], [90, 62], [0, 45]]);
    const cover = band(n.regions || 0, [[8, 100], [5, 85], [3, 70], [0, 50]]);
    return clamp(rate * 0.6 + cover * 0.3 + (n.verifiedLineInfo ? 10 : 0));
  },
  // supportRecords: [{date, channel, firstReplyMinutes, resolved:boolean}] ≥2 条实际处理记录
  support(e) {
    const s = e?.supportRecords || [];
    if (s.length < 2) return null;
    const med = s.map((x) => x.firstReplyMinutes).sort((a, b) => a - b)[Math.floor(s.length / 2)];
    const reply = band(-med, [[-30, 100], [-120, 85], [-720, 70], [-1440, 55], [-Infinity, 35]]);
    const solved = (s.filter((x) => x.resolved).length / s.length) * 100;
    return clamp(reply * 0.5 + solved * 0.4 + (e.refundPolicyPublic ? 10 : 0));
  },
};

// ── 现有资料的证据覆盖判断（不产生分数）──
function coverage(b) {
  const kinds = b.testKinds;
  const chart = b.tests.filter((t) => t.kind === '宽带节点实测图' && t.lines.some((l) => /平均延迟/.test(l))).length;
  const owner = b.tests.filter((t) => t.kind === '站长实测').length;
  const vendor = kinds.some((k) => /品牌方/.test(k));
  return {
    stability: chart
      ? { level: 'partial', have: [`站长提供的单一时段节点延迟图 ${chart} 份`], need: ['至少 14 天、3 个以上时段（含晚高峰）的 6 份以上连接样本', '连接中断记录'] }
      : { level: 'none', have: [], need: ['至少 14 天、3 个以上时段（含晚高峰）的 6 份以上连接样本', '连接中断记录'] },
    speed: owner
      ? { level: 'partial', have: [`站长实测记录 ${owner} 份（含下载 / 上传 / 延迟）`, ...(chart ? ['节点延迟图'] : [])], need: ['同一环境下至少 3 份含晚高峰的速度样本', '丢包率'] }
      : chart
        ? { level: 'partial', have: ['节点延迟图（仅延迟，无下载 / 上传）'], need: ['下载、上传、抖动、丢包样本'] }
        : vendor
          ? { level: 'vendor', have: ['品牌方提供的测速（服务商自测）'], need: ['独立测试环境下的速度样本'] }
          : { level: 'none', have: [], need: ['任何独立测速样本'] },
    usability: { level: 'vendor', have: ['资料中的支持系统、登录方式与订阅条件说明'], need: ['10 项客户端操作检查清单的实际体验记录'] },
    pricing: { level: 'vendor', have: [`用户提供的套餐价格资料（${b.plans.length} 个套餐）`], need: ['结算页实际价格核实记录及核实日期'] },
    nodes: chart
      ? { level: 'partial', have: ['资料标注的节点地区与数量', '单一时段的节点响应情况'], need: ['多时段节点可用性复测', '线路类型的独立核查'] }
      : { level: 'vendor', have: ['资料标注的节点地区与数量'], need: ['节点可用性实测', '线路类型的独立核查'] },
    support: { level: 'vendor', have: ['资料中的客服渠道、退款与试用说明'], need: ['至少 2 条实际工单 / 客服处理记录'] },
  };
}

// ── 资料参考分（v1.2 起）──
// 没有达到实测评分要求时，按品牌资料和已有的单次样本，用下面的公开规则算一个参考分。
// 它不是长期实测结论：无样本的维度只有「基础分」，并且每个维度都设了封顶，低于实测评分的满分。
const median = (arr) => arr.slice().sort((a, b) => a - b)[Math.floor(arr.length / 2)];
const dedicated = (b) => /IEPL|IPLC/.test(b.lineType || '');
const refundLevel = (b) => {
  const r = b.refund || '';
  if (/不支持|未见|未公布|无固定/.test(r)) return 0;
  if (/^(可申请|提供退款|支持)/.test(r)) return 2;
  return r ? 1 : 0;
};
function reference(b) {
  const charts = b.tests.filter((t) => t.kind === '宽带节点实测图');
  const chartText = charts.map((t) => t.lines.join(' ')).join(' ');
  const rate = /全部(有效)?响应/.test(chartText) ? 100 : Number(chartText.match(/响应率\s*([\d.]+)%/)?.[1] ?? NaN);
  const avgLat = Number(chartText.match(/平均延迟\s*([\d.]+)\s*ms/)?.[1] ?? NaN);
  const ownerLines = b.tests.filter((t) => t.kind === '站长实测').flatMap((t) => t.lines).filter((l) => !/满载延迟/.test(l));
  const dls = ownerLines.flatMap((l) => [...l.matchAll(/下载\s*([\d.]+)\s*Mbps/g)].map((m) => Number(m[1])));
  const lats = ownerLines.flatMap((l) => [...l.matchAll(/延迟\s*([\d.]+)\s*ms/g)].map((m) => Number(m[1])));
  const vendor = b.testKinds.some((k) => /品牌方/.test(k));
  const out = {};

  // 稳定性：有单时段节点响应记录按响应率（封顶 80）；没有则基础分 55 起，封顶 65
  if (!Number.isNaN(rate)) {
    out.stability = { score: band(rate, [[99.5, 80], [98, 76], [95, 70], [90, 62], [0, 55]]), basis: `单时段节点响应率 ${rate}%（单次样本，封顶 80）` };
  } else {
    out.stability = { score: Math.min(65, 55 + (dedicated(b) ? 5 : 0) + (vendor ? 3 : 0)), basis: `无连接样本，基础分 55${dedicated(b) ? '，资料标注专线 +5' : ''}${vendor ? '，有品牌方自测 +3' : ''}（封顶 65）` };
  }

  // 速度：站长测速下载中位数（60%）+ 延迟（40%），封顶 85；只有延迟图封顶 75；只有品牌方自测 58；无样本 52
  const lat = !Number.isNaN(avgLat) ? avgLat : lats.length ? median(lats) : NaN;
  const latScore = Number.isNaN(lat) ? null : band(-lat, [[-50, 85], [-100, 78], [-150, 70], [-Infinity, 60]]);
  if (dls.length) {
    const dl = median(dls);
    const dlScore = band(dl, [[100, 85], [50, 78], [25, 70], [10, 62], [0, 50]]);
    out.speed = { score: clamp(dlScore * 0.6 + (latScore ?? 70) * 0.4), basis: `站长测速下载中位数 ${dl} Mbps${Number.isNaN(lat) ? '' : `，延迟 ${lat} ms`}（${dls.length} 个读数，封顶 85）` };
  } else if (latScore != null) {
    out.speed = { score: Math.min(75, latScore), basis: `仅节点延迟图，平均 ${lat} ms，无下载数据（封顶 75）` };
  } else {
    out.speed = vendor ? { score: 58, basis: '仅品牌方自测，未采用其数值（固定 58）' } : { score: 52, basis: '无任何测速样本（基础分 52）' };
  }

  // 易用性：按资料中的平台、客户端与设备条件计分，封顶 90
  const sys = b.systems || '';
  const plat = ['Windows', 'macOS', 'iOS', 'Android'].filter((p) => sys.includes(p)).length;
  const extra = (/Linux/.test(sys) ? 3 : 0) + (/路由/.test(sys) ? 3 : 0);
  const official = /官方客户端/.test(b.usage || '') ? 8 : 0;
  const nextin = /Nextin/.test(sys) ? -4 : 0;
  const unlimited = /不限/.test(b.devices || '') ? 6 : 0;
  const third = /支持导入/.test(b.thirdParty || '') ? 5 : 0;
  out.usability = { score: Math.min(90, 50 + plat * 5 + extra + official + nextin + unlimited + third), basis: `资料：${plat} 个主流平台${extra ? '，另支持 Linux / 路由器' : ''}${official ? '，官方客户端登录' : ''}${nextin ? '，iOS 需第三方客户端' : ''}${unlimited ? '，不限设备' : ''}${third ? '，可导入第三方客户端' : ''}（未实际操作，封顶 90）` };

  // 性价比：入门档每 GB 成本（60%）+ 计费灵活度（40%），价格未在结算页核实，封顶 90
  if (b.entry?.gb) {
    const perGB = b.entry.month / b.entry.gb;
    const cost = band(-perGB, [[-0.12, 100], [-0.17, 88], [-0.22, 76], [-0.3, 62], [-Infinity, 45]]);
    const cycles = new Set(b.plans.flatMap((p) => Object.keys(p.prices)).filter((k) => k !== 'once')).size;
    const oneoff = b.plans.some((p) => p.type === 'oneoff');
    const flex = Math.min(100, 40 + cycles * 10 + (oneoff ? 10 : 0) + (refundLevel(b) === 2 ? 10 : 0));
    out.pricing = { score: Math.min(90, clamp(cost * 0.6 + flex * 0.4)), basis: `资料价格：入门每 GB ¥${perGB.toFixed(3)}，${cycles} 种计费周期${oneoff ? '，有流量包' : ''}（未在结算页核实，封顶 90）` };
  } else {
    out.pricing = { score: 55, basis: '资料未注明入门套餐流量（基础分 55）' };
  }

  // 节点：数量（50%）+ 地区（40%）+ 专线标注，封顶 90
  const regionN = Number((b.nodeRegions || '').match(/共\s*(\d+)\s*个地区/)?.[1]) || ((b.nodeRegions || '').split('，')[0].split('、').length);
  const cnt = band(b.nodeCount ?? 50, [[60, 85], [55, 80], [50, 75], [0, 65]]);
  const reg = band(regionN, [[8, 90], [6, 80], [0, 72]]);
  out.nodes = { score: Math.min(90, clamp(cnt * 0.5 + reg * 0.4 + (dedicated(b) ? 8 : 0))), basis: `资料：${b.nodeCount ?? '数量未注明'} 个节点，约 ${regionN} 个地区${dedicated(b) ? '，标注专线' : ''}（线路未独立核查，封顶 90）` };

  // 售后：渠道、服务时间、退款与试用条款，封顶 90
  const ch = b.supportChannels || '';
  const live = /在线客服|Crisp|真人|专线/.test(ch) ? 12 : 0;
  const ticket = /工单/.test(ch) ? 8 : 0;
  const tg = /Telegram/.test(ch) ? 4 : 0;
  const h24 = /7×24|24 小时(?!内)|全天/.test(b.supportHours || '') ? 10 : 0;
  const rf = [0, 5, 12][refundLevel(b)];
  out.support = { score: Math.min(90, 45 + live + ticket + tg + h24 + rf), basis: `资料：${[live && '在线客服', ticket && '工单', tg && 'Telegram'].filter(Boolean).join('、') || '渠道未注明'}${h24 ? '，标注全天服务' : ''}，退款${['无明确支持', '需联系客服确认', '有明确说明'][refundLevel(b)]}（无实际工单记录，封顶 90）` };
  return out;
}

const result = { version: VERSION, evaluatedAt: '2026-12-08', dimensions: DIMENSIONS, brands: {} };
let scored = 0;
let dimScored = 0;
for (const b of brands) {
  const evFile = path.join(evidenceDir, `${b.slug}.json`);
  const ev = fs.existsSync(evFile) ? JSON.parse(fs.readFileSync(evFile, 'utf8')) : null;
  const cov = coverage(b);
  const scores = {};
  for (const d of DIMENSIONS) {
    scores[d.key] = scorers[d.key](ev);
    if (scores[d.key] != null) cov[d.key].level = 'complete';
  }
  const complete = DIMENSIONS.every((d) => scores[d.key] != null);
  const total = complete ? Math.round(DIMENSIONS.reduce((n, d) => n + scores[d.key] * d.weight, 0) * 10) / 10 : null;
  if (complete) scored++;
  // 分维度出分：单个维度证据达标即公布该维度分数；综合分仍须六个维度全部有分。
  const scoredDims = DIMENSIONS.filter((d) => scores[d.key] != null).length;
  dimScored += scoredDims;
  result.brands[b.slug] = {
    state: complete ? 'scored' : scoredDims ? 'partial' : 'insufficient',
    stateLabel: complete ? '已完成评估' : scoredDims ? `已完成 ${scoredDims} / ${DIMENSIONS.length} 个维度评分，综合分待其余维度补齐` : '证据不足，暂未完成综合评估',
    scoredDims,
    ...(() => {
      // 各维度展示分：有实测评分用实测评分，否则用资料参考分。
      const ref = reference(b);
      const shown = Object.fromEntries(DIMENSIONS.map((d) => [d.key, scores[d.key] ?? ref[d.key].score]));
      const refTotal = Math.round(DIMENSIONS.reduce((n, d) => n + shown[d.key] * d.weight, 0) * 10) / 10;
      return { ref: Object.fromEntries(DIMENSIONS.map((d) => [d.key, ref[d.key]])), shown, refTotal };
    })(),
    total,
    scores,
    coverage: cov,
    covered: DIMENSIONS.filter((d) => cov[d.key].level === 'partial' || cov[d.key].level === 'complete').length,
  };
}
fs.writeFileSync(path.join(root, 'src', 'data', 'aui.json'), JSON.stringify(result, null, 1));
console.log(`AUI v${VERSION}：${brands.length} 家品牌，生成综合分 ${scored} 家，已出分维度 ${dimScored} 项，未出综合分 ${brands.length - scored} 家 → src/data/aui.json`);
