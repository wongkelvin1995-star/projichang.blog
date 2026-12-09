# 部署与运营指南

## 一、本地命令
| 命令 | 作用 |
|---|---|
| `npm install` | 安装依赖（Astro 7、Pagefind、sharp、Playwright） |
| `npm run dev` | 本地开发（站内搜索需先 build） |
| `npm run import` | 解析 `data/raw/brands-*.md` → brands.json；压缩测速图；计算 AUI |
| `npm run build` | import + 静态构建 + 生成 Pagefind 搜索索引，输出到 `dist/` |
| `npm run lint` | 数据与内容真实性校验 |
| `npm run check` | Astro / TypeScript 检查 |
| `npm test` | 对 dist 做 SEO 校验与链接校验 |
| `npm run test:e2e` | Playwright 端到端测试（首次需 `npx playwright install chromium`；使用 47831 端口） |
| `node scripts/build-keyword-map.mjs` | 重新生成关键词映射表 |

## 二、Cloudflare Pages
1. 把项目推送到 Git 仓库（`.gitignore` 已排除 node_modules、dist）。
2. Pages 新建项目：构建命令 `npm run build`，输出目录 `dist`，环境变量 `NODE_VERSION=22`（或更高）。
3. 绑定域名 `projichang.blog`；把 `www.projichang.blog` 用 301 重定向规则跳转到非 www；开启「始终使用 HTTPS」。
4. `public/_headers` 已配置静态资源缓存与基础安全头；`dist/404.html` 会被 Pages 自动用作 404 页面并返回 404 状态码。
5. URL 规则：全部以 `/` 结尾（`trailingSlash: 'always'`），Pages 会把无斜杠地址 308 到带斜杠地址。

上线后检查：
```
https://projichang.blog/            200
https://projichang.blog/robots.txt  200
https://projichang.blog/sitemap.xml 200（75 个 URL）
https://projichang.blog/不存在/      404
http:// 与 www 版本                  301 → https://projichang.blog/
```

## 三、Bing Webmaster Tools（尚未执行，需要站长账号）
1. 在 Bing Webmaster Tools 添加站点 `https://projichang.blog/`。
2. 验证二选一：
   - 把下载的 `BingSiteAuth.xml` 放入 `public/` 后重新部署；或
   - 把 meta 验证码填入 `src/data/site.ts` 的 `bingVerification`（会输出 `<meta name="msvalidate.01">`）。
3. 提交 Sitemap：`https://projichang.blog/sitemap.xml`。
4. 用 URL Inspection 检查首页、一个品牌页、一篇文章；查看 Site Explorer 与 SEO Recommendations。

## 四、IndexNow（尚未执行，需要真实 Key）
1. 生成 Key（8–128 位字母数字，可在 Bing Webmaster Tools 的 IndexNow 页面生成）。
2. 新建 `public/<key>.txt`，内容为 Key 本身，部署后确认 `https://projichang.blog/<key>.txt` 可访问。
3. 执行（PowerShell）：
   ```powershell
   $env:INDEXNOW_KEY="<key>"; npm run build; node scripts/submit-indexnow.mjs --dry-run
   node scripts/submit-indexnow.mjs
   ```
4. 脚本只提交 `<main>` 内容哈希发生变化的 URL 与被删除的 URL，结果写入 `docs/indexnow-log.jsonl`，状态写入 `data/indexnow-state.json`。
5. 提交成功（HTTP 200/202）只表示搜索引擎收到通知，不代表已收录。不要因样式微调反复提交。

## 五、更新资料的流程
1. 把新的品牌资料保存为 `data/raw/brands-YYYY-MM-DD.md`（脚本取文件名排序最后的一份）；新增品牌需在 `scripts/import-brands.mjs` 的 `SLUGS` 中登记。
2. 新测速图放入 `data/raw/speedtests/<slug>.png`，在 `scripts/import-speedtests.mjs` 的 `NAMES` 中登记文件名，并新增 `src/content/speedtests/<slug>.md`。
3. 第一手评测记录放入 `data/evidence/<slug>.json`（格式见 usability-methodology.md）。
4. 更新 `src/data/site.ts` 的 `dataDate`，在 `/corrections/` 的更新记录表中加一行。
5. `npm run build && npm run lint && npm test && npm run test:e2e`，全部通过后部署，再执行 IndexNow。

## 六、站长待配置项
| 项目 | 位置 |
|---|---|
| 公开联系邮箱 | `src/data/site.ts` → `contactEmail`（留空时联系页显示「尚未公布」） |
| Bing 验证 | `bingVerification` 或 `public/BingSiteAuth.xml` |
| IndexNow Key | `public/<key>.txt` + 环境变量 |
| 正式首页 Title | `useFinalTitle`（20 家均具备真实测评证据后再开启） |

## 七、30 / 60 / 90 天复盘
每次在 Bing Webmaster Tools 的「搜索效果」中导出并记录以下六个词的真实数据：好用的机场、好用的机场推荐、什么机场好用、哪个机场好用、机场好用指数、机场真实使用体验。

| 时间 | 检查 | 动作 |
|---|---|---|
| 第 30 天 | 收录页数、抓取错误、六个词是否有曝光、对应落地页是否正确 | 修复抓取问题；未收录页检查内链与内容 |
| 第 60 天 | 曝光、点击、CTR、平均排名；是否有多个页面争同一词 | 调整内链与页面定位；补充测速与第一手记录 |
| 第 90 天 | 首页在核心词上的趋势；品牌页长尾表现 | 依据数据决定内容补强方向；AUI 证据达标的品牌发布评分 |

原则：不每天改首页标题；不写虚假更新时间；不以 IndexNow 提交次数衡量效果。进入 Bing 首页前三是持续优化的目标，不是可以保证的结果。
