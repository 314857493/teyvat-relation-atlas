/**
 * 把 public/avatars 下的 PNG 头像转成 WebP。
 *
 * 背景：176px 的 PNG 一共 5.84MB，4G 下要十几秒才能全部显示，
 * 首屏会出现一圈「空心圆环」。这些头像实际最大只渲染到 78px（面板头像），
 * 图上的节点更是只有 14–59px，PNG 的压缩率完全浪费。
 *
 * 实测 WebP(q82) 在 176px 下是 1.09MB（原体积 19%），肉眼无可察觉差异。
 *
 * 用法：node scripts/optimize-avatars.mjs
 * 幂等：已存在且比源文件新的 .webp 会跳过。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIR = path.join(ROOT, 'public/avatars');
const QUALITY = 82;

const files = (await fs.readdir(DIR)).filter((f) => f.endsWith('.png'));
if (!files.length) {
  console.error('public/avatars 下没有 PNG，先运行 pnpm data。');
  process.exit(1);
}

let converted = 0;
let skipped = 0;
let before = 0;
let after = 0;

for (const file of files) {
  const png = path.join(DIR, file);
  const webp = path.join(DIR, file.replace(/\.png$/, '.webp'));
  const [srcStat, outStat] = await Promise.all([
    fs.stat(png),
    fs.stat(webp).catch(() => null),
  ]);
  before += srcStat.size;
  if (outStat && outStat.mtimeMs >= srcStat.mtimeMs) {
    skipped += 1;
    after += outStat.size;
    continue;
  }
  const buf = await sharp(png).webp({ quality: QUALITY, effort: 6 }).toBuffer();
  await fs.writeFile(webp, buf);
  after += buf.length;
  converted += 1;
  if (converted % 25 === 0) console.log(`  转换 ${converted}/${files.length}`);
}

const mb = (v) => (v / 1048576).toFixed(2) + 'MB';
console.log({
  total: files.length,
  converted,
  skipped,
  before: mb(before),
  after: mb(after),
  ratio: ((after / before) * 100).toFixed(0) + '%',
});
