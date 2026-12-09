// 将 data/raw/speedtests/*.png（用户提供的测速整理图）压缩为 WebP，供网页展示。
// 只做尺寸与格式压缩，不修改任何像素内容中的数字；原图保留在 data/raw/speedtests/。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'data', 'raw', 'speedtests');
const out = path.join(root, 'public', 'images', 'speedtests');
fs.mkdirSync(out, { recursive: true });

const NAMES = {
  lingdongyun: 'lingdongyun-node-latency-2026-11-29',
  twilight: 'twilight-node-latency-0100-0200',
  flyv: 'flyv-node-latency-1700-1800',
  invisible: 'invisible-node-latency-0700-0800',
  laddercloud: 'laddercloud-node-latency-1400-1500',
};

const manifest = {};
for (const f of fs.existsSync(src) ? fs.readdirSync(src) : []) {
  const slug = path.basename(f, path.extname(f));
  const name = NAMES[slug] || `${slug}-node-latency`;
  const input = path.join(src, f);
  const full = path.join(out, `${name}.webp`);
  const small = path.join(out, `${name}-800.webp`);
  const meta = await sharp(input).metadata();
  if (!fs.existsSync(full) || fs.statSync(full).mtimeMs < fs.statSync(input).mtimeMs) {
    await sharp(input).resize({ width: Math.min(meta.width, 1600) }).webp({ quality: 82 }).toFile(full);
    await sharp(input).resize({ width: 800 }).webp({ quality: 78 }).toFile(small);
  }
  const m = await sharp(full).metadata();
  manifest[slug] = { file: `/images/speedtests/${name}.webp`, small: `/images/speedtests/${name}-800.webp`, width: m.width, height: m.height, original: `data/raw/speedtests/${f}` };
  console.log(`  ${f} → ${name}.webp (${m.width}×${m.height}, ${(fs.statSync(full).size / 1024).toFixed(0)} KB)`);
}
fs.writeFileSync(path.join(root, 'src', 'data', 'speedtest-images.json'), JSON.stringify(manifest, null, 1));
console.log(`测速图片处理完成：${Object.keys(manifest).length} 张`);
