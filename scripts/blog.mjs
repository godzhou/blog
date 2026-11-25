#!/usr/bin/env node
/**
 * 写作工具链
 *
 *   node scripts/blog.mjs new ["标题"] [文件名] [标签] [摘要]   新建草稿
 *   node scripts/blog.mjs publish [文件名片段]                  把草稿标记为已发布
 *   node scripts/blog.mjs status                                看内容概览
 *
 * 不依赖任何第三方包，只用 Node 内置模块，避免为了一个建稿命令引入一堆依赖。
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSTS_DIR = path.join(ROOT, 'content', 'posts');

/* ---------- 终端着色（非 TTY 自动降级为纯文本） ---------- */
const supportsColor = Boolean(stdout.isTTY) && !process.env.NO_COLOR;
const paint = (code, text) => (supportsColor ? `\u001b[${code}m${text}\u001b[0m` : text);
const dim = (t) => paint('2', t);
const bold = (t) => paint('1', t);
const green = (t) => paint('32', t);
const cyan = (t) => paint('36', t);
const yellow = (t) => paint('33', t);

/* ---------- 小工具 ---------- */
const pad = (n) => String(n).padStart(2, '0');

function localDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function localISO(date) {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const tz = `${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
  return `${localDate(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${tz}`;
}

/** 只保留 ASCII 字母数字，中文标题会返回空串，交给调用方兜底 */
function asciiSlug(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sanitizeName(name) {
  return (
    name
      .trim()
      .replace(/[\\/:*?"<>|]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled'
  );
}

/** YAML 双引号字符串转义 */
function yamlString(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

/* ---------- frontmatter 解析（够用就行，不引 gray-matter） ---------- */
function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};

  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    data[kv[1]] = value;
  }
  return data;
}

function setDraft(raw, draft) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return raw;

  let frontmatter = match[1];
  if (/^draft:/m.test(frontmatter)) {
    frontmatter = frontmatter.replace(/^draft:.*$/m, `draft: ${draft}`);
  } else {
    frontmatter = `${frontmatter.trimEnd()}\ndraft: ${draft}`;
  }
  return raw.replace(match[0], `---\n${frontmatter}\n---`);
}

/* ---------- 读取文章列表 ---------- */
async function listPosts() {
  if (!(await exists(POSTS_DIR))) return [];
  const names = (await fs.readdir(POSTS_DIR)).filter((n) => n.endsWith('.md'));

  const posts = [];
  for (const name of names) {
    const full = path.join(POSTS_DIR, name);
    const raw = await fs.readFile(full, 'utf8');
    const data = parseFrontmatter(raw);
    posts.push({
      slug: name.replace(/\.md$/, ''),
      file: full,
      title: data.title ?? '(无标题)',
      draft: data.draft === 'true',
      date: data.date ?? '',
      tags: data.tags ?? '[]',
    });
  }

  return posts.sort((a, b) => b.slug.localeCompare(a.slug));
}

/* ---------- new ---------- */
async function cmdNew(args) {
  await fs.mkdir(POSTS_DIR, { recursive: true });

  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    let title = args[0];
    if (!title) title = (await rl.question(`${bold('标题')} > `)).trim();
    if (!title) {
      console.log(yellow('标题不能为空，已取消。'));
      return;
    }

    const now = new Date();
    const dateStr = localDate(now);
    const slug = asciiSlug(title);
    const autoName = slug ? `${dateStr}-${slug}` : dateStr;

    let name = args[1];
    if (!name) {
      const answer = (
        await rl.question(`${bold('文件名')} ${dim(`(回车用 ${autoName})`)} > `)
      ).trim();
      name = answer || autoName;
    }
    name = sanitizeName(name);

    let tagInput = args[2];
    if (tagInput === undefined) {
      tagInput = (
        await rl.question(`${bold('标签')} ${dim('(逗号分隔，可留空)')} > `)
      ).trim();
    }
    const tags = tagInput
      .split(/[,，]/)
      .map((t) => t.trim())
      .filter(Boolean);

    let description = args[3];
    if (description === undefined) {
      description = (
        await rl.question(`${bold('摘要')} ${dim('(可留空，会自动截取正文)')} > `)
      ).trim();
    }

    // 同名文件自动加序号，不会覆盖旧稿
    let target = path.join(POSTS_DIR, `${name}.md`);
    let counter = 2;
    while (await exists(target)) {
      target = path.join(POSTS_DIR, `${name}-${counter}.md`);
      counter += 1;
    }

    const frontmatter = [
      '---',
      `title: ${yamlString(title)}`,
      `date: ${localISO(now)}`,
      description ? `description: ${yamlString(description)}` : null,
      `tags: [${tags.map(yamlString).join(', ')}]`,
      'draft: true',
      '---',
    ]
      .filter((line) => line !== null)
      .join('\n');

    await fs.writeFile(target, `${frontmatter}\n\n`, 'utf8');

    console.log('');
    console.log(`${green('✓')} 已创建 ${cyan(path.relative(ROOT, target))}`);
    console.log(dim('  草稿状态，不会出现在站点上。'));
    console.log('');
    console.log(`  写完后预览：${bold('npm run dev')}`);
    console.log(`  确认发布：  ${bold('npm run publish')}`);
    console.log('');
  } finally {
    rl.close();
  }
}

/* ---------- publish ---------- */
async function cmdPublish(args) {
  const posts = await listPosts();
  const drafts = posts.filter((post) => post.draft);

  if (drafts.length === 0) {
    console.log(yellow('没有待发布的草稿。'));
    console.log(dim('用 npm run new 建一篇，把 frontmatter 里的 draft 保持 true 即可。'));
    return;
  }

  let targets = [];

  if (args[0]) {
    const needle = sanitizeName(args[0]);
    targets = drafts.filter((post) => post.slug === needle);
    if (targets.length === 0) {
      targets = drafts.filter((post) => post.slug.includes(needle));
    }
    if (targets.length === 0) {
      console.log(yellow(`没有匹配「${args[0]}」的草稿。`));
      console.log(dim('可运行 npm run status 查看全部草稿。'));
      return;
    }
  } else {
    console.log('');
    console.log(bold('待发布的草稿：'));
    console.log('');
    drafts.forEach((post, index) => {
      console.log(`  ${cyan(String(index + 1))}) ${post.slug.padEnd(34)} ${post.title}`);
    });
    console.log(`  ${cyan('a')}) 全部发布`);
    console.log('');

    const rl = readline.createInterface({ input: stdin, output: stdout });
    try {
      const answer = (await rl.question(`选择要看序号 ${dim('[1]')} > `)).trim();
      if (answer.toLowerCase() === 'a') {
        targets = drafts;
      } else {
        const index = answer ? Number.parseInt(answer, 10) - 1 : 0;
        if (!Number.isInteger(index) || index < 0 || index >= drafts.length) {
          console.log(yellow('序号不在范围内，已取消。'));
          return;
        }
        targets = [drafts[index]];
      }
    } finally {
      rl.close();
    }
  }

  for (const post of targets) {
    const raw = await fs.readFile(post.file, 'utf8');
    await fs.writeFile(post.file, setDraft(raw, false), 'utf8');
    console.log(`${green('✓')} 已发布 ${cyan(post.slug)}  ${dim(post.title)}`);
  }

  console.log('');
  console.log(dim('本地预览：npm run dev'));
  console.log(dim('上线：git add -A && git commit -m "post" && git push'));
  console.log('');
}

/* ---------- status ---------- */
async function cmdStatus() {
  const posts = await listPosts();

  if (posts.length === 0) {
    console.log(yellow('content/posts 里还没有文章。'));
    console.log(dim('运行 npm run new 建第一篇。'));
    return;
  }

  const drafts = posts.filter((post) => post.draft);
  const published = posts.filter((post) => !post.draft);
  const tags = new Set();
  for (const post of posts) {
    for (const match of post.tags.matchAll(/"([^"]+)"/g)) tags.add(match[1]);
  }

  const line = (post) =>
    `  · ${post.slug.padEnd(36)} ${post.draft ? yellow('草稿') : green('已发')}  ${post.title}`;

  console.log('');
  console.log(`${bold('内容概览')}  ${dim(`${published.length} 篇已发布 / ${drafts.length} 篇草稿 / ${tags.size} 个标签`)}`);

  if (drafts.length > 0) {
    console.log('');
    console.log(bold(`草稿 (${drafts.length})`));
    drafts.forEach((post) => console.log(line(post)));
  }

  if (published.length > 0) {
    console.log('');
    console.log(bold(`已发布 (${published.length})`));
    published.forEach((post) => console.log(line(post)));
  }

  console.log('');
}

/* ---------- 入口 ---------- */
const [command, ...rest] = process.argv.slice(2);

const HELP = `
${bold('写作工具')}

  ${cyan('npm run new')}                 新建草稿（交互式）
  ${cyan('npm run new -- "标题"')}       带标题直接建
  ${cyan('npm run publish')}             把草稿标记为已发布
  ${cyan('npm run publish -- 关键词')}   按文件名发布指定草稿
  ${cyan('npm run status')}              查看草稿与已发布清单

  文章都在 ${dim('content/posts/')} 下，是普通 Markdown 文件。
`;

switch (command) {
  case 'new':
    await cmdNew(rest);
    break;
  case 'publish':
    await cmdPublish(rest);
    break;
  case 'status':
    await cmdStatus();
    break;
  case undefined:
  case '-h':
  case '--help':
    console.log(HELP);
    break;
  default:
    console.log(yellow(`未知命令：${command}`));
    console.log(HELP);
    process.exitCode = 1;
}
