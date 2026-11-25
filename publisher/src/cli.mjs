#!/usr/bin/env node
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { parsePost, listPosts } from './core/parse.mjs';
import { PLATFORM_IDS } from './core/platforms.mjs';
import { buildAll, buildArtifact, renderChecklist } from './adapters/index.mjs';

/* ---------- 终端样式 ---------- */
const tty = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const paint = (code, text) => (tty ? `\u001b[${code}m${text}\u001b[0m` : text);
const dim = (t) => paint('2', t);
const bold = (t) => paint('1', t);
const green = (t) => paint('32', t);
const cyan = (t) => paint('36', t);
const yellow = (t) => paint('33', t);

const DEFAULT_SOURCE = process.env.PUB_SOURCE || '../content/posts';
const DEFAULT_OUT = process.env.PUB_OUT || 'out';

/** 输出路径统一用正斜杠，Windows 的反斜杠在文档和终端里都难看 */
const toPosix = (p) => p.split(path.sep).join('/');

function parseArgs(argv) {
  const positional = [];
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out' || arg === '-o') {
      flags.out = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--out=')) {
      flags.out = arg.slice('--out='.length);
    } else if (arg === '--help' || arg === '-h') {
      flags.help = true;
    } else {
      positional.push(arg);
    }
  }

  return { positional, flags };
}

const HELP = `
${bold('文章多平台发布工具')}  ${dim('掘金 / 知乎 / CSDN')}

  ${cyan('npm run list')}                    列出所有文章
  ${cyan('npm run build')}                   生成全部文章的发布版本
  ${cyan('npm run build -- <文件>')}         只生成某一篇
  ${cyan('npm run preview')}                 打开本地预览，逐平台检查效果

  ${dim('自定义路径')}
  ${cyan('npm run build -- <文件> --out dist')}
  ${dim(`默认文章目录：${DEFAULT_SOURCE}`)}
  ${dim(`默认输出目录：${DEFAULT_OUT}`)}

  ${dim('产物里有什么')}
  juejin.md      → 粘进掘金的 Markdown 编辑器
  csdn.md        → 粘进 CSDN 的 Markdown 编辑器
  zhihu.html     → 浏览器打开全选复制，或在预览页一键复制富文本
  CHECKLIST.md   → 每个平台要做哪几步，逐条打勾
  meta.json      → 标题、摘要、标签、图片清单
`;

async function cmdList(sourceDir) {
  const posts = await listPosts(sourceDir);
  if (posts.length === 0) {
    console.log(yellow(`${sourceDir} 里没有找到 .md 文件`));
    return;
  }

  console.log('');
  console.log(`${bold('共')} ${posts.length} ${bold('篇')}  ${dim(sourceDir)}`);
  console.log('');

  for (const file of posts) {
    const post = await parsePost(file);
    const flag = post.draft ? yellow('[草稿]') : green('[就绪]');
    const warn = post.warnings.length > 0 ? yellow(` ${post.warnings.length} 处提醒`) : '';
    console.log(`  ${flag} ${post.title}${warn}`);
    console.log(`        ${dim(path.basename(file))}  ${dim(`${post.body.length} 字符`)}`);
  }
  console.log('');
  console.log(dim('生成发布版本：npm run build'));
  console.log(dim('本地预览：    npm run preview'));
  console.log('');
}

async function writeArtifacts(post, outDir) {
  const dir = path.join(outDir, post.slug);
  await fs.mkdir(dir, { recursive: true });

  const artifacts = buildAll(post);

  for (const artifact of artifacts) {
    await fs.writeFile(path.join(dir, artifact.filename), artifact.content, 'utf8');
  }

  await fs.writeFile(path.join(dir, 'CHECKLIST.md'), renderChecklist(post, artifacts), 'utf8');

  const meta = {
    title: post.title,
    slug: post.slug,
    source: toPosix(path.relative(process.cwd(), post.file)),
    draft: post.draft,
    summary: artifacts[0].summary,
    tags: post.tags,
    images: artifacts[0].images,
    warnings: [...new Set(artifacts.flatMap((a) => a.warnings))],
    platforms: Object.fromEntries(
      artifacts.map((a) => [
        a.platform,
        {
          name: a.platformName,
          file: a.filename,
          format: a.format,
          copyMode: a.copyMode,
          editorUrl: a.editorUrl,
          title: a.title,
          tags: a.tags,
          stats: a.stats,
        },
      ]),
    ),
  };

  await fs.writeFile(path.join(dir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

  return { dir, artifacts, meta };
}

async function cmdBuild(target, outDir) {
  const source = target || DEFAULT_SOURCE;
  const stat = await fs.stat(source).catch(() => null);

  if (!stat) {
    console.log(yellow(`找不到路径：${source}`));
    console.log(dim(`用 npm run build -- <文件或目录> 指定，或设置 PUB_SOURCE 环境变量`));
    process.exitCode = 1;
    return;
  }

  const files = stat.isDirectory() ? await listPosts(source) : [source];

  if (files.length === 0) {
    console.log(yellow(`${source} 里没有找到 .md 文件`));
    return;
  }

  console.log('');
  const results = [];

  for (const file of files) {
    const post = await parsePost(file);
    const { dir, artifacts, meta } = await writeArtifacts(post, outDir);
    results.push({ post, dir, artifacts, meta });

    const flag = post.draft ? yellow('草稿') : green('就绪');
    console.log(`${bold(post.title)}  ${dim(`[${flag}]`)}`);
    for (const artifact of artifacts) {
      console.log(`   ${dim('→')} ${toPosix(path.join(dir, artifact.filename))}`);
    }
    console.log(`   ${dim('→')} ${toPosix(path.join(dir, 'CHECKLIST.md'))}`);

    const warnCount = meta.warnings.length;
    if (warnCount > 0) {
      console.log(`   ${yellow(`⚠ ${warnCount} 条提醒`)}`);
      meta.warnings.forEach((w) => console.log(`     ${dim('·')} ${w}`));
    }
    console.log('');
  }

  const total = results.reduce((sum, r) => sum + r.artifacts.length, 0);
  console.log(`${green('✓')} 完成：${results.length} 篇 × ${PLATFORM_IDS.length} 个平台 = ${total} 个产物`);
  console.log(dim(`输出目录：${path.resolve(outDir)}`));
  console.log('');
  console.log(dim('下一步：npm run preview 逐平台检查渲染效果'));
  console.log('');
}

/* ---------- 入口 ---------- */
const [command, ...rest] = process.argv.slice(2);
const { positional, flags } = parseArgs(rest);

try {
  switch (command) {
    case 'list':
      await cmdList(positional[0] || DEFAULT_SOURCE);
      break;
    case 'build':
      await cmdBuild(positional[0], flags.out || DEFAULT_OUT);
      break;
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      console.log(HELP);
      break;
    default:
      console.log(yellow(`未知命令：${command}`));
      console.log(HELP);
      process.exitCode = 1;
  }
} catch (err) {
  console.error(`${yellow('出错：')} ${err.message}`);
  process.exitCode = 1;
}

export { DEFAULT_SOURCE, DEFAULT_OUT };
