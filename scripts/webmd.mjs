#!/usr/bin/env node
/**
 * 把一篇 Markdown 变成「可直接上传博客平台的纯外链版」
 *
 *   node scripts/webmd.mjs <文章.md> [--slug dsh-notes] [--out xxx.md]
 *                          [--scale 3] [--ref main] [--user u] [--repo r]
 *                          [--cdn https://gcore.jsdelivr.net/gh/u/r@main/public]
 *
 * 做三件事：
 *   1. 扫描正文里的本地图片（Markdown 的 ![]() 与 HTML 的 <img src>）
 *      - SVG：用本机 Edge / Chrome 无头渲染成 PNG（默认 3 倍，透明底）
 *      - PNG / JPG / WebP / GIF / AVIF：原样复制
 *   2. 统一放到 public/images/<slug>/ 下（本来就在 public/ 里的位图不挪）
 *   3. 生成一份新 md：图片引用全部换成 jsDelivr 的 https 地址，原文件不动
 *
 * 生成的图片要 git add / commit / push 之后 jsDelivr 才取得到；
 * 仓库必须是 public，不然 jsDelivr 会 404。脚本结束会打印要执行的 git 命令。
 *
 * 不依赖任何第三方包，只用 Node 内置模块。
 */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  rmSync,
  mkdtempSync,
  statSync,
} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const RASTER_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']);

/* ---------- 参数 ---------- */
function fail(msg) {
  console.error(`\n✗ ${msg}\n`);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = { scale: 3, targets: [], out: null, slug: null, ref: null, user: null, repo: null, cdn: null, help: false };
  const take = (i, name) => {
    if (i + 1 >= argv.length) fail(`参数 ${name} 缺少取值`);
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--slug') { opts.slug = take(i, a); i++; }
    else if (a === '--out') { opts.out = take(i, a); i++; }
    else if (a === '--scale') { opts.scale = Number(take(i, a)); i++; }
    else if (a === '--ref') { opts.ref = take(i, a); i++; }
    else if (a === '--user') { opts.user = take(i, a); i++; }
    else if (a === '--repo') { opts.repo = take(i, a); i++; }
    else if (a === '--cdn') { opts.cdn = take(i, a); i++; }
    else if (a.startsWith('-')) fail(`未知参数 ${a}（用 --help 看用法）`);
    else opts.targets.push(a);
  }
  return opts;
}

const HELP = `
用法：node scripts/webmd.mjs <文章.md> [选项]

选项：
  --slug <名字>   图片放进 public/images/<名字>/ 的目录名（默认从文件名推导；中文文件名请手动指定）
  --out <路径>    输出的外链版 md（默认：<原文件名>.upload.md，同目录）
  --scale <n>     SVG 渲染倍数，默认 3（720 宽的图导出 2160px）
  --ref <ref>     jsDelivr 引用的分支 / tag，默认当前 git 分支
  --user/--repo   覆盖从 git remote 自动识别的 GitHub 用户名 / 仓库名
  --cdn <前缀>    覆盖 CDN 前缀，默认 https://gcore.jsdelivr.net/gh/<user>/<repo>@<ref>/public

说明：
  · 只处理本地图片；已经是 http(s):// 或 data: 的引用保持原样
  · 代码块和行内代码里的图片语法不处理
  · 图片需提交并 push 后外链才生效；仓库须为 public（jsDelivr 限制）
  · 知乎外链有防盗链，仍需在知乎里手动上传
`;

/* ---------- git 信息 ---------- */
function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

function detectRepo() {
  const remote = git(['remote', 'get-url', 'origin']);
  if (!remote) return {};
  const m = remote.match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/);
  return m ? { user: m[1], repo: m[2] } : {};
}

/* ---------- 命名 ---------- */
function deriveSlug(inputAbs) {
  const base = path.basename(inputAbs).replace(/\.md$/i, '');
  return base
    .replace(/^\d{4}-\d{2}-\d{2}-/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/* ---------- SVG → PNG ---------- */
function findBrowser() {
  const fromEnv = process.env.WEBMD_BROWSER || process.env.EDGE_PATH || process.env.CHROME_PATH;
  const candidates = [
    fromEnv,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA || ''}/Google/Chrome/Application/chrome.exe`,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) || null;
}

function svgSize(text, file) {
  const tag = (text.match(/<svg\b[^>]*>/i) || [])[0];
  if (!tag) fail(`不是合法的 SVG（找不到 <svg> 标签）：${file}`);
  const w = tag.match(/\bwidth\s*=\s*["']\s*([\d.]+)(?:px)?\s*["']/i);
  const h = tag.match(/\bheight\s*=\s*["']\s*([\d.]+)(?:px)?\s*["']/i);
  if (w && h) return { w: Math.ceil(parseFloat(w[1])), h: Math.ceil(parseFloat(h[1])) };
  const vb = tag.match(/\bviewBox\s*=\s*["']\s*[-.\d]+\s+[-.\d]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  if (vb) return { w: Math.ceil(parseFloat(vb[1])), h: Math.ceil(parseFloat(vb[2])) };
  fail(`读不出 SVG 的宽高（width/height 与 viewBox 都没有）：${file}`);
}

function pngSize(file) {
  if (!existsSync(file)) return null;
  const b = readFileSync(file);
  if (b.length < 24 || b.subarray(1, 4).toString('latin1') !== 'PNG') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

function renderSvg(src, dst, scale) {
  const browser = findBrowser();
  if (!browser) fail('找不到 Edge / Chrome，无法把 SVG 转 PNG；可用环境变量 WEBMD_BROWSER 指定浏览器可执行文件路径');
  const { w, h } = svgSize(readFileSync(src, 'utf8'), src);
  const want = { w: w * scale, h: h * scale };
  mkdirSync(path.dirname(dst), { recursive: true });

  const run = (winW, winH) => {
    rmSync(dst, { force: true });
    const profile = mkdtempSync(path.join(os.tmpdir(), 'webmd-'));
    try {
      execFileSync(
        browser,
        [
          '--headless=new',
          '--disable-gpu',
          '--hide-scrollbars',
          '--no-first-run',
          '--disable-extensions',
          `--force-device-scale-factor=${scale}`,
          '--default-background-color=00000000',
          `--user-data-dir=${profile}`,
          `--screenshot=${dst}`,
          `--window-size=${winW},${winH}`,
          pathToFileURL(src).href,
        ],
        { stdio: 'ignore', timeout: 90_000 }
      );
    } finally {
      rmSync(profile, { recursive: true, force: true });
    }
    return pngSize(dst);
  };

  let got = run(w, h);
  if (!got) fail(`SVG 渲染失败（没有产出 PNG）：${src}`);
  if (got.w !== want.w || got.h !== want.h) {
    // 个别机器的显示缩放会把窗口尺寸当 CSS 像素，按实测比例校正后再试一次
    const kw = want.w / got.w;
    const kh = want.h / got.h;
    const got2 = run(Math.round(w * kw), Math.round(h * kh));
    if (!got2 || Math.abs(got2.w - want.w) > 1 || Math.abs(got2.h - want.h) > 1) {
      fail(`SVG 导出尺寸异常：${src} 得到 ${got2 ? `${got2.w}×${got2.h}` : '空'}，期望 ${want.w}×${want.h}`);
    }
  }
}

/* ---------- 图片解析与改写 ---------- */
function makeResolver(opts, ctx) {
  const { cdnBase, slug } = ctx;
  const cache = new Map(); // sourceAbs -> url
  const usedRels = new Map(); // rel(target) -> sourceAbs

  const urlFor = (relFromPublic) =>
    `${cdnBase}/${relFromPublic.split('/').map(encodeURIComponent).join('/')}`;

  function resolve(url) {
    const raw = url.trim();
    if (!raw) return null;
    if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(raw)) return null; // http(s) / 协议相对
    if (/^(?:data|mailto|tel|javascript):/i.test(raw)) return null;
    if (raw.startsWith('#')) return null;
    if (raw.startsWith(cdnBase)) return null;

    const clean = decodeURIComponent(raw.split('#')[0].split('?')[0]);
    let src;
    if (clean.startsWith('/')) src = path.join(PUBLIC_DIR, clean.replace(/^\/+/, ''));
    else src = path.resolve(path.dirname(ctx.inputAbs), clean);
    src = path.normalize(src);

    if (!existsSync(src) || !statSync(src).isFile()) {
      ctx.failures.push(`${url}（文件不存在：${path.relative(ROOT, src) || src}）`);
      return null;
    }
    if (cache.has(src)) return cache.get(src);

    const ext = path.extname(src).toLowerCase();
    const relPublic = path.relative(PUBLIC_DIR, src).replace(/\\/g, '/');
    const insidePublic = relPublic && !relPublic.startsWith('../') && !path.isAbsolute(relPublic);
    let rel;

    if (ext === '.svg') {
      const base = path.basename(src, path.extname(src));
      rel = `images/${slug}/${base}.png`;
      let n = 2;
      while (usedRels.has(rel) && usedRels.get(rel) !== src) rel = `images/${slug}/${base}-${n++}.png`;
      const dst = path.join(PUBLIC_DIR, ...rel.split('/'));
      mkdirSync(path.dirname(dst), { recursive: true });
      renderSvg(src, dst, opts.scale);
      ctx.created.set(rel, dst);
    } else if (RASTER_EXT.has(ext)) {
      if (insidePublic) {
        rel = relPublic;
        ctx.reused.add(rel);
      } else {
        let target = `images/${slug}/${path.basename(src)}`;
        let n = 2;
        const stem = path.basename(src, ext);
        while (usedRels.has(target) && usedRels.get(target) !== src) target = `images/${slug}/${stem}-${n++}${ext}`;
        rel = target;
        const dst = path.join(PUBLIC_DIR, ...rel.split('/'));
        mkdirSync(path.dirname(dst), { recursive: true });
        if (path.normalize(dst) !== src) copyFileSync(src, dst);
        ctx.created.set(rel, dst);
      }
    } else {
      ctx.failures.push(`${url}（不支持的图片类型 ${ext || '无扩展名'}，支持 svg/png/jpg/jpeg/webp/gif/avif）`);
      return null;
    }

    usedRels.set(rel, src);
    const finalUrl = urlFor(rel);
    cache.set(src, finalUrl);
    ctx.sources.set(rel, src);
    return finalUrl;
  }

  return resolve;
}

/* ---------- Markdown 扫描（跳过代码块 / 行内代码） ---------- */
function rewriteMarkdown(md, resolve) {
  const lines = md.split(/\r?\n/);
  let fence = null;
  const out = [];

  for (const line of lines) {
    const fm = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fm) {
      const ch = fm[1][0];
      if (fence === null) fence = ch;
      else if (fence === ch) fence = null;
      out.push(line);
      continue;
    }
    if (fence !== null) {
      out.push(line);
      continue;
    }

    const parts = line.split(/(`+[^`]*`+)/);
    const rebuilt = parts
      .map((part, idx) => {
        if (idx % 2 === 1) return part; // 行内代码原样保留
        return part
          .replace(
            /!\[([^\]]*)\]\(\s*(<[^>]+>|[^)\s]+)((?:\s+(?:"[^"]*"|'[^']*'))?\s*)\)/g,
            (whole, alt, rawUrl, title) => {
              let url = rawUrl;
              if (url.startsWith('<') && url.endsWith('>')) url = url.slice(1, -1);
              const next = resolve(url);
              if (!next) return whole;
              return `![${alt}](${next}${title})`;
            }
          )
          .replace(/<img\b[^>]*>/gi, (tag) =>
            tag.replace(/(\bsrc\s*=\s*)(["'])([^"']+)\2/i, (m, pre, q, url) => {
              const next = resolve(url);
              return next ? `${pre}${q}${next}${q}` : m;
            })
          );
      })
      .join('');
    out.push(rebuilt);
  }
  return out.join('\n');
}

/* ---------- main ---------- */
const opts = parseArgs(process.argv.slice(2));
if (opts.help) {
  console.log(HELP);
  process.exit(0);
}
if (opts.targets.length === 0) {
  console.log(HELP);
  process.exit(1);
}
if (opts.targets.length > 1) fail('一次只处理一篇文章，分多次运行即可');
if (!Number.isFinite(opts.scale) || opts.scale < 1 || opts.scale > 6) fail('--scale 取值应为 1~6 的数字');

const inputAbs = path.resolve(process.cwd(), opts.targets[0]);
if (!existsSync(inputAbs)) fail(`找不到文章：${inputAbs}`);

const detected = detectRepo();
const user = opts.user || detected.user;
const repo = opts.repo || detected.repo;
if (!opts.cdn && (!user || !repo)) {
  fail('没能从 git remote 识别出 GitHub 仓库，请补 --user <用户名> --repo <仓库名>，或直接用 --cdn <前缀> 指定图片地址前缀');
}
const ref = opts.ref || git(['rev-parse', '--abbrev-ref', 'HEAD']) || 'main';
const cdnBase = (opts.cdn || `https://gcore.jsdelivr.net/gh/${user}/${repo}@${ref}/public`).replace(/\/+$/, '');

const slug = opts.slug || deriveSlug(inputAbs);
if (!slug) fail('文件名推不出纯英文的目录名，请用 --slug <英文短名> 指定（例如 --slug dsh-notes）');
if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) fail(`--slug 只用小写字母、数字和短横线：收到「${slug}」`);

const outAbs = opts.out
  ? path.resolve(process.cwd(), opts.out)
  : path.join(path.dirname(inputAbs), path.basename(inputAbs).replace(/\.md$/i, '') + '.upload.md');

const ctx = {
  inputAbs,
  cdnBase,
  slug,
  failures: [],
  created: new Map(), // relPublic -> abs
  reused: new Set(), // relPublic
  sources: new Map(), // relPublic -> sourceAbs
  fail(msg) {
    this.failures.push(msg);
  },
};

const resolve = makeResolver(opts, ctx);
const original = readFileSync(inputAbs, 'utf8');
const rewritten = rewriteMarkdown(original, resolve);

if (ctx.failures.length) {
  console.error('\n✗ 有图片没能处理，未生成外链版：');
  for (const f of ctx.failures) console.error(`  - ${f}`);
  console.error('');
  process.exit(1);
}

writeFileSync(outAbs, rewritten, 'utf8');

/* ---------- 报告 ---------- */
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');
const remainingLocal = [...rewritten.matchAll(/!\[[^\]]*\]\(([^)\s]+)[^)]*\)/g)]
  .map((m) => m[1])
  .filter((u) => !/^(?:https?:)?\/\//i.test(u) && !u.startsWith('data:') && !u.startsWith(cdnBase));

const toAdd = [...new Set([
  ...[...ctx.created.values()].map(rel),
  ...[...ctx.reused].map((r) => `public/${r}`),
])].filter((p) => {
  // 只把 git 还没跟踪的文件列进 add 清单
  return !git(['ls-files', '--error-unmatch', p]);
});

console.log(`\n✓ 已生成外链版：${rel(outAbs)}`);
console.log(`  图片目录：public/images/${slug}/（新写 ${ctx.created.size} 张，沿用已有 ${ctx.reused.size} 张）`);
console.log(`  CDN 前缀：${cdnBase}/`);
if (remainingLocal.length) {
  console.log(`  ⚠ 还有 ${remainingLocal.length} 处本地图片引用未替换（可能是表格/引用里的特殊写法，请手动检查）：`);
  for (const u of remainingLocal) console.log(`    - ${u}`);
}
console.log('\n接下来把图片推送上去（jsDelivr 只能抓 public 仓库里已推送的文件）：');
if (toAdd.length) {
  console.log(`  git add ${toAdd.join(' ')}`);
  console.log(`  git commit -m "images: ${slug}"`);
  console.log('  git push');
} else {
  console.log('  图片都已在 git 里，确认已经 push 到远端即可');
}
console.log('\n提醒：');
console.log('  · 仓库必须是 public，否则 jsDelivr 会 404；推送后约 1 分钟生效');
console.log(`  · 可打开 ${cdnBase}/images/${slug}/ 看目录列表确认`);
console.log('  · 知乎外链会被防盗链拦，仍需手动传图；掘金/CSDN 等导入 md 时会自动抓外链图\n');
