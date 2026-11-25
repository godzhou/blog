import { promises as fs } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

/**
 * 读取一个 Markdown 文件，拆出 frontmatter 和正文。
 *
 * 不做严格校验：这些文章本来是给自己看的，字段缺失时用文件名兜底，
 * 而不是抛错中断整个批处理。真正需要人注意的问题放进 warnings 里。
 */
export async function parsePost(file) {
  const raw = await fs.readFile(file, 'utf8');
  const { data, content } = matter(raw);

  const slug = path.basename(file, path.extname(file));
  const warnings = [];

  const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : slug;
  if (title === slug) warnings.push('frontmatter 里没有 title，已用文件名代替');

  let tags = data.tags ?? data.tag ?? [];
  if (typeof tags === 'string') {
    tags = tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean);
  }
  if (!Array.isArray(tags)) tags = [];
  tags = tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim());

  if (tags.length === 0) warnings.push('没有标签，掘金和知乎要求至少填一个');

  const body = content.trim();
  if (!body) warnings.push('正文是空的');

  return {
    file,
    slug,
    data,
    title,
    tags,
    summary: typeof data.summary === 'string' ? data.summary : typeof data.description === 'string' ? data.description : '',
    draft: data.draft === true,
    body,
    warnings,
  };
}

/** 扫目录下所有 .md，按修改时间倒序 */
export async function listPosts(dir) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    throw new Error(`读不到目录 ${dir}：${err.message}`);
  }

  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listPosts(full)));
    } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
      files.push(full);
    }
  }

  const withStat = await Promise.all(
    files.map(async (file) => ({ file, stat: await fs.stat(file) })),
  );

  return withStat.sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs).map((item) => item.file);
}

/** 从 Markdown 正文里抽出所有图片地址 */
export function extractImages(markdown) {
  // 代码块和行内代码里的图片语法是"示例"，不是真插图，先剥掉再匹配
  const text = markdown
    .replace(/```[\s\S]*?```/g, '')
    .replace(/~~~[\s\S]*?~~~/g, '')
    .replace(/`[^`\n]*`/g, '');

  const images = [];
  const mdImage = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  const htmlImage = /<img[^>]+src=["']([^"']+)["']/gi;

  let match;
  while ((match = mdImage.exec(text)) !== null) {
    images.push({ alt: match[1], src: match[2], syntax: 'markdown' });
  }
  while ((match = htmlImage.exec(text)) !== null) {
    images.push({ alt: '', src: match[1], syntax: 'html' });
  }

  // 同一张图在正文里出现多次只报一次
  const seen = new Set();
  return images.filter((img) => {
    if (seen.has(img.src)) return false;
    seen.add(img.src);
    return true;
  });
}

/** 判断图片是外链还是本地相对路径 */
export function classifyImage(src) {
  if (/^https?:\/\//i.test(src)) return 'remote';
  if (/^data:/i.test(src)) return 'inline';
  return 'local';
}

/** 按字符数截断，中文按字算，不会把标点切断得太难看 */
export function truncate(text, limit) {
  const plain = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~\-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (plain.length <= limit) return plain;
  return plain.slice(0, limit).replace(/[，。、；：,.;:\s]+$/, '') + '…';
}
