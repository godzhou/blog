import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import matter from 'gray-matter';
import { parsePost, listPosts } from '../core/parse.mjs';
import { buildAll } from '../adapters/index.mjs';
import { renderPlain } from '../core/markdown.mjs';
import { PLATFORM_IDS } from '../core/platforms.mjs';
import { renderPage } from './page.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.resolve(process.env.PUB_SOURCE || '../content/posts');
const PORT = Number(process.env.PORT || 4400);
const ASSETS = path.join(here, 'public');

/* ---------- 小工具 ---------- */

const MIME = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
};

/**
 * 只允许操作 SOURCE 目录下的平铺文件。
 * 取 basename 是刻意的：无论传进来什么路径，都只会落在文章目录的第一层。
 */
function resolvePostPath(file) {
  if (!file || typeof file !== 'string') throw new Error('缺少文件名');
  const base = path.basename(file);
  if (!/\.md$/i.test(base)) throw new Error('只支持 .md 文件');
  const abs = path.resolve(SOURCE, base);
  if (path.dirname(abs) !== SOURCE) throw new Error('路径越界');
  return abs;
}

async function readBody(req, limit = 2 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('内容太大');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

/**
 * 把一段 Markdown 文本变成三个平台的产物。
 * 预览和最终粘贴用的是同一套函数，所以所见即所得。
 */
function buildFromContent(file, content) {
  const { data } = matter(content);
  const slug = path.basename(file, path.extname(file));

  const pseudoPost = {
    file,
    slug,
    data,
    title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : slug,
    tags: Array.isArray(data.tags)
      ? data.tags.filter((t) => typeof t === 'string')
      : typeof data.tags === 'string'
        ? data.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean)
        : [],
    summary: typeof data.description === 'string' ? data.description : typeof data.summary === 'string' ? data.summary : '',
    draft: data.draft === true,
    body: matter(content).content.trim(),
    warnings: [],
  };

  const artifacts = buildAll(pseudoPost);
  return artifacts.map((a) => ({
    ...a,
    previewHtml: a.format === 'html' ? a.content : renderPlain(a.content),
  }));
}

async function listPostMeta() {
  const files = await listPosts(SOURCE);
  const out = [];
  for (const file of files) {
    const post = await parsePost(file);
    const info = await stat(file);
    out.push({
      file: path.basename(file),
      title: post.title,
      draft: post.draft,
      tags: post.tags,
      mtime: info.mtimeMs,
      size: info.size,
    });
  }
  return out;
}

/* ---------- 浏览器自动打开 ---------- */
function openBrowser(url) {
  if (process.env.NO_OPEN === '1') return;
  const command =
    process.platform === 'win32'
      ? `start "" "${url}"`
      : process.platform === 'darwin'
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(command, () => {});
}

/* ---------- 路由 ---------- */

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const { pathname } = url;

  try {
    // 静态资源
    if (pathname.startsWith('/assets/')) {
      const name = path.basename(pathname);
      const file = path.join(ASSETS, name);
      const body = await readFile(file).catch(() => null);
      if (!body) {
        res.writeHead(404).end('not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(name)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(body);
      return;
    }

    // 页面骨架
    if (pathname === '/' || pathname === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderPage());
      return;
    }

    // 文章列表
    if (pathname === '/api/posts') {
      sendJson(res, 200, { posts: await listPostMeta(), source: SOURCE });
      return;
    }

    // 单篇文章 + 三个平台产物
    if (pathname === '/api/post') {
      const file = url.searchParams.get('file');
      const abs = resolvePostPath(file);
      const content = await readFile(abs, 'utf8');
      const artifacts = buildFromContent(path.basename(abs), content);
      sendJson(res, 200, {
        file: path.basename(abs),
        content,
        artifacts,
        platforms: PLATFORM_IDS,
      });
      return;
    }

    // 实时渲染（不落盘）
    if (pathname === '/api/render' && req.method === 'POST') {
      const payload = JSON.parse(await readBody(req));
      const abs = resolvePostPath(payload.file);
      const artifacts = buildFromContent(path.basename(abs), String(payload.content ?? ''));
      sendJson(res, 200, { artifacts });
      return;
    }

    // 保存
    if (pathname === '/api/save' && req.method === 'POST') {
      const payload = JSON.parse(await readBody(req));
      const abs = resolvePostPath(payload.file);
      await writeFile(abs, String(payload.content ?? ''), 'utf8');
      sendJson(res, 200, { ok: true, savedAt: new Date().toISOString(), file: path.basename(abs) });
      return;
    }

    // 新建
    if (pathname === '/api/new' && req.method === 'POST') {
      const payload = JSON.parse(await readBody(req));
      const title = String(payload.title ?? '').trim() || '未命名';
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

      const asciiSlug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const baseName = asciiSlug ? `${dateStr}-${asciiSlug}` : dateStr;

      await mkdir(SOURCE, { recursive: true });

      let candidate = path.join(SOURCE, `${baseName}.md`);
      let counter = 2;
      // eslint-disable-next-line no-await-in-loop
      while (await stat(candidate).catch(() => null)) {
        candidate = path.join(SOURCE, `${baseName}-${counter}.md`);
        counter += 1;
      }

      const tz = -now.getTimezoneOffset();
      const sign = tz >= 0 ? '+' : '-';
      const tzStr = `${sign}${pad(Math.floor(Math.abs(tz) / 60))}:${pad(Math.abs(tz) % 60)}`;
      const iso = `${dateStr}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}${tzStr}`;

      const content = [
        '---',
        `title: "${title.replace(/"/g, '\\"')}"`,
        `date: ${iso}`,
        'tags: []',
        'draft: true',
        '---',
        '',
        '',
      ].join('\n');

      await writeFile(candidate, content, 'utf8');
      sendJson(res, 200, { file: path.basename(candidate), content });
      return;
    }

    res.writeHead(404).end('not found');
  } catch (err) {
    sendJson(res, 400, { error: err.message });
  }
});

server.listen(PORT, () => {
  const url = `http://localhost:${PORT}`;
  console.log('');
  console.log(`  写作与发布  ${url}`);
  console.log(`  文章目录    ${SOURCE}`);
  console.log('');
  console.log('  左边写 Markdown，右边实时看三个平台的成品，Ctrl + S 保存。');
  console.log('  停止服务：Ctrl + C');
  console.log('');
  openBrowser(url);
});
