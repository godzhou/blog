import MarkdownIt from 'markdown-it';

/**
 * 知乎正文的内联样式。
 *
 * 知乎编辑器是富文本，粘贴时只保留内联 style，<style> 标签和 class 会被丢掉。
 * 所以每个元素都必须自带样式，而且要用知乎自己那套数值（16px / 1.75 行高），
 * 否则粘过去字会明显偏小或偏挤。
 */
const S = {
  p: 'margin:0 0 16px;font-size:16px;line-height:1.75;color:#121212;letter-spacing:0.3px;word-break:break-word',
  h1: 'margin:32px 0 16px;font-size:24px;font-weight:600;line-height:1.4;color:#121212',
  h2: 'margin:32px 0 16px;font-size:22px;font-weight:600;line-height:1.4;color:#121212',
  h3: 'margin:24px 0 12px;font-size:18px;font-weight:600;line-height:1.5;color:#121212',
  h4: 'margin:20px 0 10px;font-size:16px;font-weight:600;line-height:1.5;color:#121212',
  strong: 'font-weight:600;color:#121212',
  em: 'font-style:italic',
  blockquote:
    'margin:0 0 16px;padding:10px 16px;border-left:3px solid #d3d3d3;background:#f7f7f7;color:#646464;font-size:15px;line-height:1.7',
  ul: 'margin:0 0 16px;padding-left:24px;font-size:16px;line-height:1.75;color:#121212',
  ol: 'margin:0 0 16px;padding-left:24px;font-size:16px;line-height:1.75;color:#121212',
  li: 'margin:6px 0;line-height:1.75',
  pre: 'margin:0 0 16px;padding:16px;background:#f6f8fa;border-radius:4px;overflow-x:auto;font-size:13px;line-height:1.6',
  codeBlock:
    "font-family:SFMono-Regular,Consolas,'Liberation Mono',Menlo,monospace;font-size:13px;color:#24292e;white-space:pre",
  codeInline:
    "padding:2px 5px;margin:0 2px;background:#f2f2f2;border-radius:3px;font-family:SFMono-Regular,Consolas,'Liberation Mono',Menlo,monospace;font-size:14px;color:#c7254e",
  codeLang:
    'margin-bottom:8px;font-size:12px;color:#8b949e;text-transform:uppercase;letter-spacing:0.5px',
  a: 'color:#175199;text-decoration:none;border-bottom:1px solid rgba(23,81,153,0.25)',
  img: 'display:block;max-width:100%;height:auto;margin:16px auto;border-radius:4px',
  hr: 'margin:28px 0;border:none;border-top:1px solid #e5e5e5',
  table:
    'border-collapse:collapse;width:100%;margin:0 0 16px;font-size:14px;line-height:1.6;table-layout:auto',
  th: 'border:1px solid #e0e0e0;padding:8px 12px;background:#f7f7f7;font-weight:600;text-align:left;color:#121212',
  td: 'border:1px solid #e0e0e0;padding:8px 12px;text-align:left;color:#121212',
};

/** 给某个 token 规则统一挂上 style，保留原有属性（比如 href、src） */
function styleRule(md, rule, style) {
  const fallback = (tokens, idx, options, env, self) => self.renderToken(tokens, idx, options);
  const original = md.renderer.rules[rule] ?? fallback;

  md.renderer.rules[rule] = (tokens, idx, options, env, self) => {
    tokens[idx].attrSet('style', style);
    return original(tokens, idx, options, env, self);
  };
}

function createRenderer() {
  const md = new MarkdownIt({
    html: true, // 正文里已有的 HTML 原样保留
    linkify: false, // 不自动把裸链接变成 a，避免知乎把它转成卡片
    breaks: false,
  });

  styleRule(md, 'paragraph_open', S.p);
  styleRule(md, 'heading_open', S.h2); // 占位，下面按等级覆盖
  styleRule(md, 'strong_open', S.strong);
  styleRule(md, 'em_open', S.em);
  styleRule(md, 'blockquote_open', S.blockquote);
  styleRule(md, 'bullet_list_open', S.ul);
  styleRule(md, 'ordered_list_open', S.ol);
  styleRule(md, 'list_item_open', S.li);
  styleRule(md, 'link_open', S.a);
  styleRule(md, 'table_open', S.table);
  styleRule(md, 'th_open', S.th);
  styleRule(md, 'td_open', S.td);

  // 标题按层级给不同样式
  const headingStyles = { h1: S.h1, h2: S.h2, h3: S.h3, h4: S.h4 };
  const baseHeading = md.renderer.rules.heading_open;
  md.renderer.rules.heading_open = (tokens, idx, options, env, self) => {
    const tag = tokens[idx].tag;
    tokens[idx].attrSet('style', headingStyles[tag] ?? S.h4);
    return baseHeading(tokens, idx, options, env, self);
  };

  md.renderer.rules.code_inline = (tokens, idx) =>
    `<code style="${S.codeInline}">${md.utils.escapeHtml(tokens[idx].content)}</code>`;

  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx];
    const lang = (token.info || '').trim().split(/\s+/)[0];
    const code = md.utils.escapeHtml(token.content.replace(/\n$/, ''));
    const label = lang ? `<div style="${S.codeLang}">${md.utils.escapeHtml(lang)}</div>` : '';
    return `<pre style="${S.pre}">${label}<code style="${S.codeBlock}">${code}</code></pre>`;
  };

  md.renderer.rules.hr = () => `<hr style="${S.hr}">`;

  md.renderer.rules.image = (tokens, idx) => {
    const token = tokens[idx];
    const src = token.attrGet('src') ?? '';
    const alt = token.content ?? '';
    return `<img src="${md.utils.escapeHtml(src)}" alt="${md.utils.escapeHtml(alt)}" style="${S.img}">`;
  };

  return md;
}

const renderer = createRenderer();

/**
 * Markdown → 带内联样式的 HTML。
 * 外面套一层 div 限定字体，粘到知乎后正文字体不会跑偏。
 */
export function renderHtml(markdown) {
  const inner = renderer.render(markdown);
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue','PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif;color:#121212;font-size:16px;line-height:1.75">${inner}</div>`;
}

/**
 * 不带内联样式的渲染，只用于本地预览页展示 Markdown 的结构。
 * 真正的产物（知乎用）是上面的 renderHtml。
 */
const plain = new MarkdownIt({ html: true, linkify: true, breaks: false });
export function renderPlain(markdown) {
  return plain.render(markdown);
}

/**
 * 如果正文开头是 `# 标题` 且内容和 frontmatter 的 title 一致，就删掉。
 * 三个平台的编辑器都有独立的标题输入框，正文里再出现一次会重复。
 */
export function stripDuplicateTitle(markdown, title) {
  const lines = markdown.split('\n');
  let index = 0;
  while (index < lines.length && !lines[index].trim()) index += 1;

  if (index >= lines.length) return markdown;

  const match = lines[index].match(/^#\s+(.+?)\s*$/);
  if (!match) return markdown;

  const headingText = match[1].trim();
  const same = headingText === title.trim();
  if (!same) return markdown;

  return lines
    .slice(index + 1)
    .join('\n')
    .replace(/^\n+/, '')
    .trim();
}

/** 清掉不该出现在平台上的东西 */
export function sanitizeMarkdown(markdown) {
  return markdown
    .replace(/<!--[\s\S]*?-->/g, '') // HTML 注释
    .replace(/\{\{[^}]*\}\}/g, '') // 静态站点模板语法
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/[ \t]+$/gm, '') // 行尾空格
    .replace(/\n{3,}/g, '\n\n') // 三连空行
    .trim();
}
