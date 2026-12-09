import { test, expect } from '@playwright/test';

const WIDTHS = [1920, 1440, 1280, 1024, 768, 430, 390, 375, 320];
const PAGES = ['/', '/brands/', '/brands/lingdongyun/', '/usability-index/', '/pricing/', '/speedtest/', '/speedtest/lingdongyun/', '/articles/how-to-read-speedtest/', '/tools/', '/faq/'];

for (const w of WIDTHS) {
  test(`布局 ${w}px：无横向溢出、双栏/单栏正确`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
    const page = await ctx.newPage();
    for (const p of PAGES) {
      await page.goto(p);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${p} @${w} 横向溢出 ${over}px`).toBeLessThanOrEqual(1);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('h1')).toBeVisible();
      const [m, s] = await page.evaluate(() => {
        const a = document.querySelector('main')!.getBoundingClientRect();
        const b = document.querySelector('aside.sidebar')!.getBoundingClientRect();
        return [a, b].map((r) => ({ x: r.x, y: r.y, w: r.width }));
      });
      if (w >= 1024) { expect(s.x, `${p} 侧栏应在右侧`).toBeGreaterThan(m.x + m.w - 1); expect(m.w / (m.w + s.w)).toBeGreaterThan(0.66); }
      else expect(s.y, `${p} 侧栏应在主内容之后`).toBeGreaterThan(m.y);
      await expect(page.locator('footer.site-foot')).toBeVisible();
    }
    // 字体：正文不小于 14px，标题未被裁切
    await page.goto('/');
    const fs = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.prose p')!).fontSize));
    expect(fs).toBeGreaterThanOrEqual(15);
    const clipped = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3')].filter((h) => (h as HTMLElement).scrollHeight > (h as HTMLElement).clientHeight + 2).length);
    expect(clipped).toBe(0);
    await ctx.close();
  });
}

test('首页：指定 H1、30 个模块、25 篇文章、30 条 FAQ', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('好用的机场推荐：寻找值得长期使用的好机场');
  await expect(page.locator('.sec-no')).toHaveCount(28); // 03–30；01 导航、02 标题区
  await expect(page.locator('#articles .article-list li')).toHaveCount(25);
  await expect(page.locator('#faq details.faq')).toHaveCount(30);
  await expect(page.locator('#summaries .brand-entry')).toHaveCount(20);
  await page.locator('#faq details.faq summary').first().click();
  await expect(page.locator('#faq details.faq p').first()).toBeVisible();
  await expect(page.locator('#aui')).toContainText('资料参考分');
});

test('品牌资料库：搜索、筛选与排序', async ({ page }) => {
  await page.goto('/brands/');
  await expect(page.locator('#blist article:visible')).toHaveCount(20);
  await page.fill('#bq', '灵动');
  await expect(page.locator('#blist article:visible')).toHaveCount(1);
  await page.fill('#bq', '');
  await page.selectOption('#bt', '暂无');
  await expect(page.locator('#blist article:visible')).toHaveCount(4);
  await page.selectOption('#bt', '');
  await page.selectOption('#bs', 'price');
  const prices = await page.locator('#blist article').evaluateAll((els) => els.map((e) => +(e as HTMLElement).dataset.price!));
  expect(prices).toEqual([...prices].sort((a, b) => a - b));
});

test('品牌页：AUI 显示标注为参考分的分数，推广链接带 rel', async ({ page }) => {
  await page.goto('/brands/flyv/');
  await expect(page.locator('.aui-state')).toContainText('综合参考分');
  await expect(page.locator('.aui-state')).toContainText('尚无实测综合分');
  await expect(page.locator('.aui-panel tbody tr')).toHaveCount(6);
  await expect(page.locator('.aui-panel tbody')).toContainText('参考分');
  await expect(page.locator('.aui-panel .bar')).toHaveCount(0);
  const rel = await page.locator('a.btn[href*="code="]').getAttribute('rel');
  expect(rel).toBe('sponsored nofollow noopener');
  await expect(page.locator('.prose h2')).toHaveCount(12);
});

test('好用指数页：参考分表默认按综合分降序，可排序筛选', async ({ page }) => {
  await page.goto('/usability-index/');
  const totals = async () => page.locator('.score-table tbody tr:visible').evaluateAll((els) => els.map((e) => +(e as HTMLElement).dataset.total!));
  const all = await totals();
  expect(all).toHaveLength(20);
  expect(all).toEqual([...all].sort((a, b) => b - a));
  await page.selectOption('[data-min]', '78');
  expect((await totals()).every((n) => n >= 78)).toBe(true);
  await page.selectOption('[data-min]', '0');
  await page.selectOption('[data-sort]', 'order');
  const order = await page.locator('.score-table tbody tr').evaluateAll((els) => els.map((e) => +(e as HTMLElement).dataset.order!));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  await expect(page.locator('main')).toContainText('不是长期使用的实测结论');
  const rels = await page.locator('.score-table a.btn').evaluateAll((els) => els.map((e) => e.getAttribute('rel')));
  expect(rels.every((r) => r === 'sponsored nofollow noopener')).toBe(true);
});

test('工具：筛选器、比较器、成本计算、每 GB、清单', async ({ page }) => {
  await page.goto('/tools/');
  await page.fill('#f-budget', '20');
  await page.fill('#f-gb', '100');
  await expect(page.locator('#f-out table tbody tr').first()).toBeVisible();
  const avgs = await page.locator('#f-out tbody tr td:nth-child(5)').allTextContents();
  for (const a of avgs) expect(parseFloat(a.replace('¥', ''))).toBeLessThanOrEqual(20);
  await page.fill('#f-budget', '1');
  await expect(page.locator('#f-out')).toContainText('没有符合条件');

  await expect(page.locator('#c-out table thead th')).toHaveCount(3);
  await page.locator('.c-sel').nth(2).selectOption('flyv');
  await expect(page.locator('#c-out table thead th')).toHaveCount(4);
  await page.locator('.c-sel').nth(1).selectOption('');
  await page.locator('.c-sel').nth(2).selectOption('');
  await expect(page.locator('#c-out')).toContainText('请至少选择 2 家');

  // 灵动云 拂风：月付 20，年付 204 → 一年累计 240 vs 204
  await page.selectOption('#k-brand', 'lingdongyun');
  const rowM = page.locator('#k-out tbody tr', { hasText: '月付' }).first();
  await expect(rowM.locator('td').nth(5)).toContainText('¥240');
  await expect(page.locator('#k-out tbody tr').filter({ has: page.getByRole('cell', { name: '年付', exact: true }) }).locator('td').nth(5)).toContainText('¥204');

  // 每 GB：204 元 / 12 个月 / 100GB 每月 → 0.170
  await page.fill('#g-price', '204'); await page.selectOption('#g-months', '12'); await page.fill('#g-gb', '100'); await page.selectOption('#g-per', 'month');
  await expect(page.locator('#g-out')).toContainText('¥0.170');
  await page.selectOption('#g-months', '0');
  await expect(page.locator('#g-out')).toContainText('¥2.040');

  await page.locator('.ck').first().check();
  await expect(page.locator('#ck-count')).toContainText('已完成 1 / 12');
  await page.reload();
  await expect(page.locator('.ck').first()).toBeChecked();
});

test('测速档案：图片放大', async ({ page }) => {
  await page.goto('/speedtest/lingdongyun/');
  await expect(page.locator('#speedimg')).toHaveAttribute('alt', /.{20,}/);
  await page.click('#zoom');
  await expect(page.locator('dialog#lb')).toHaveAttribute('open', '');
  await page.locator('dialog#lb button').click();
  await expect(page.locator('dialog#lb')).not.toHaveAttribute('open', '');
  await expect(page.locator('.prose h2')).toHaveCount(8);
});

test('价格页排序', async ({ page }) => {
  await page.goto('/pricing/');
  await page.selectOption('#psort', 'em');
  const v = await page.locator('#ptable tbody tr').evaluateAll((els) => els.map((e) => +(e as HTMLElement).dataset.em!));
  expect(v).toEqual([...v].sort((a, b) => a - b));
});

test('站内搜索返回结果', async ({ page }) => {
  await page.goto('/search/?q=' + encodeURIComponent('年付'));
  await expect(page.locator('#sres li').first()).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#sstat')).toContainText('共找到');
});

test('404 与 robots / sitemap', async ({ page, request }) => {
  const r = await request.get('/this-page-does-not-exist/');
  expect(r.status()).toBe(404);
  expect((await request.get('/robots.txt')).status()).toBe(200);
  const sm = await request.get('/sitemap.xml');
  expect(sm.status()).toBe(200);
  expect(await sm.text()).toContain('<loc>https://projichang.blog/</loc>');
  await page.goto('/');
  const html = await (await request.get('/')).text();
  expect(html).toContain('什么样的机场才算好用'); // 正文在初始 HTML 中
});

test('全站页面：320 / 768 / 1280 无横向溢出且仅一个 H1', async ({ browser, request }) => {
  test.setTimeout(240_000);
  const xml = await (await request.get('/sitemap.xml')).text();
  const urls = [...xml.matchAll(/<loc>https:\/\/projichang\.blog(.+?)<\/loc>/g)].map((m) => m[1]);
  expect(urls.length).toBeGreaterThan(70);
  for (const w of [320, 768, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
    const page = await ctx.newPage();
    for (const u of urls) {
      const res = await page.goto(u, { waitUntil: 'domcontentloaded' });
      expect(res!.status(), u).toBe(200);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${u} @${w} 横向溢出 ${over}px`).toBeLessThanOrEqual(1);
      expect(await page.locator('h1').count(), u).toBe(1);
    }
    await ctx.close();
  }
});
