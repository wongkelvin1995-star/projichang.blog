import brandsData from './brands.json';
import auiData from './aui.json';

export const SITE = {
  name: '好用的机场',
  enName: 'Airport Experience Review',
  url: 'https://projichang.blog',
  author: '啊南',
  lang: 'zh-CN',
  dataDate: '2026-12-08',
  // 联系邮箱尚未由站长提供；留空时联系页显示「待公布」，不伪造联系方式。
  contactEmail: '',
  // Bing 站长验证码（content 值）。未提供时不输出 meta 标签。
  bingVerification: '',
  // 只有当 20 家品牌均具备对应的真实测评证据时才改为 true，启用「20家机场品牌真实测评」正式标题。
  useFinalTitle: false,
};

export const HOME_META = SITE.useFinalTitle
  ? {
      title: '好用的机场推荐｜20家机场品牌真实测评、使用体验与选购指南',
      description:
        '好用的机场专注于机场品牌使用体验研究，整理20家机场品牌资料、真实节点测速、套餐价格对比、客户端体验及选购指南，帮助读者了解什么机场好用，以及如何选择适合长期使用的机场。',
    }
  : {
      title: '机场推荐｜好用的机场与好机场选购指南',
      description:
        '寻找好用的机场？从网络稳定性、连接速度、节点质量、套餐价格、客户端体验及售后服务等维度，分享值得关注的机场品牌，帮助读者选择适合长期使用的好机场。',
    };

export const NAV = [
  { href: '/', label: '首页' },
  { href: '/brands/', label: '品牌测评' },
  { href: '/usability-index/', label: '好用指数' },
  { href: '/pricing/', label: '套餐研究' },
  { href: '/speedtest/', label: '测速研究' },
  { href: '/guides/', label: '选购指南' },
  { href: '/articles/', label: '原创文章' },
  { href: '/tools/', label: '决策工具' },
  { href: '/faq/', label: 'FAQ' },
];

export const TOPICS = [
  { href: '/experience/', label: '机场真实使用体验研究' },
  { href: '/long-term-use/', label: '适合长期使用的机场' },
  { href: '/beginner-friendly/', label: '新手好用的机场' },
  { href: '/stability/', label: '好用又稳定的机场' },
  { href: '/value/', label: '好用又便宜的机场' },
  { href: '/client-experience/', label: '机场客户端使用体验' },
  { href: '/network-quality/', label: '机场节点质量研究' },
  { href: '/compare/', label: '机场好用程度对比' },
  { href: '/knowledge/', label: '机场使用知识' },
];

export const ARTICLE_GROUPS: Record<number, string> = {
  1: '好用的机场核心知识',
  2: '长期使用体验研究',
  3: '稳定性及网络表现',
  4: '易用性及客户端体验',
  5: '价格与消费者选购',
};

export type Plan = {
  name: string;
  group: string;
  type: 'cycle' | 'annual' | 'oneoff' | 'custom' | 'other';
  trafficGB: number | null;
  trafficMonthly: boolean;
  prices: Record<string, number>;
  note: string;
  raw: string;
};
export type Block =
  | { type: 'kv'; key: string; value: string }
  | { type: 'group'; title: string; items: string[] }
  | { type: 'note'; text: string }
  | { type: 'record'; kind: string; title: string; lines: string[] };
export type Brand = {
  slug: string;
  name: string;
  enName: string;
  order: number;
  promoUrl: string | null;
  officialSite: string | null;
  positioning: string | null;
  advantage: string | null;
  audience: string | null;
  preamble: string[];
  nodeRegions: string | null;
  nodeCount: number | null;
  lineType: string | null;
  protocol: string | null;
  multiplier: string | null;
  devices: string | null;
  systems: string | null;
  usage: string | null;
  thirdParty: string | null;
  subscription: string | null;
  coupon: string | null;
  couponDiscount: string | null;
  supportChannels: string | null;
  supportHours: string | null;
  refund: string | null;
  trial: string | null;
  payment: string | null;
  plans: Plan[];
  planNotes: string[];
  entry: { name: string; month: number; gb: number | null } | null;
  top: { name: string; month: number; gb: number | null } | null;
  annualSmall: { name: string; year: number; gb: number | null } | null;
  testKinds: string[];
  tests: { type: 'record'; kind: string; title: string; lines: string[] }[];
  testNotes: string[];
  sections: Record<string, { title: string; blocks: Block[] }>;
  source: { file: string; lineStart: number; lineEnd: number; status: string; checkedAt: string };
};

export const BRANDS = (brandsData as any).brands as Brand[];
export const AUI = auiData as any;
export const brandBySlug = (slug: string) => BRANDS.find((b) => b.slug === slug);

export const yuan = (n: number | null | undefined) => (n == null ? '—' : `¥${Number.isInteger(n) ? n : n.toFixed(2).replace(/0$/, '')}`);
export const gb = (n: number | null | undefined) => (n == null ? '—' : `${n} GB`);
export const perGB = (price: number | null | undefined, g: number | null | undefined) =>
  price == null || !g ? '—' : `¥${(price / g).toFixed(3)}`;

// 证据类型的简短标签
export function testLabel(b: Brand): string {
  const hasChart = b.tests.some((t) => t.kind === '宽带节点实测图' && t.lines.some((l) => /平均延迟/.test(l)));
  const parts: string[] = [];
  if (hasChart) parts.push('站长延迟图');
  if (b.testKinds.includes('站长实测')) parts.push('站长实测');
  if (b.testKinds.some((k) => /品牌方提供测速/.test(k))) parts.push('品牌方自测');
  return parts.length ? parts.join(' + ') : '暂无测速记录';
}
export const hasOwnerTest = (b: Brand) => /站长/.test(testLabel(b));

export const LEVEL_LABEL: Record<string, string> = {
  none: '暂无证据',
  vendor: '仅资料 / 服务商自述',
  partial: '部分证据',
  complete: '证据完整',
};

// 品牌的 AUI 状态短标签：有实测综合分显示分数，部分维度实测显示进度，否则显示资料参考分。
export function auiStatus(slug: string): string {
  const a = (AUI.brands as Record<string, any>)[slug];
  if (a?.state === 'scored') return `AUI ${a.total}`;
  if (a?.scoredDims > 0) return `已评 ${a.scoredDims} / ${AUI.dimensions.length} 维`;
  return a?.refTotal != null ? `参考分 ${a.refTotal}` : '待评估';
}

export const STATS = {
  brands: BRANDS.length,
  plans: BRANDS.reduce((n, b) => n + b.plans.length, 0),
  ownerCharts: BRANDS.filter((b) => b.tests.some((t) => t.kind === '宽带节点实测图' && t.lines.some((l) => /平均延迟/.test(l)))).length,
  ownerTests: BRANDS.reduce((n, b) => n + b.tests.filter((t) => t.kind === '站长实测').length, 0),
  vendorTests: BRANDS.reduce((n, b) => n + b.tests.filter((t) => /品牌方提供测速/.test(t.kind)).length, 0),
  noTests: BRANDS.filter((b) => b.testKinds.length === 0 || testLabel(b) === '暂无测速记录').length,
  auiDimScored: Object.values(AUI.brands as Record<string, any>).reduce((n: number, x) => n + (x.scoredDims || 0), 0),
  auiScored: Object.values(AUI.brands as Record<string, any>).filter((x) => x.state === 'scored').length,
};
