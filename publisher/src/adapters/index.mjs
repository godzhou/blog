import { PLATFORM_IDS, getPlatform } from '../core/platforms.mjs';
import { renderHtml, sanitizeMarkdown, stripDuplicateTitle } from '../core/markdown.mjs';
import { classifyImage, extractImages, truncate } from '../core/parse.mjs';

/**
 * 适配器的核心：把一篇文章 + 一个平台，变成「能直接粘过去的东西」。
 *
 * 约定：
 *   - 纯函数，不联网、不读文件、不写文件 → 可以随便测
 *   - 返回 content 是最终产物，filename 是落盘用的名字
 *   - copyMode 告诉前端怎么复制：text 复制纯文本，html 复制富文本
 */

function limitTitle(title, limit, warnings) {
  if (title.length <= limit) return title;
  warnings.push(`标题超长（${title.length} / ${limit} 字），已截断`);
  return title.slice(0, limit);
}

function pickTags(tags, limit, warnings) {
  if (tags.length <= limit) return tags;
  warnings.push(`标签超出上限（${tags.length} / ${limit} 个），只保留前 ${limit} 个`);
  return tags.slice(0, limit);
}

function describeImages(images, strategy, warnings) {
  const remote = images.filter((i) => classifyImage(i.src) === 'remote');
  const local = images.filter((i) => classifyImage(i.src) === 'local');
  const inline = images.filter((i) => classifyImage(i.src) === 'inline');

  if (local.length > 0) {
    warnings.push(
      `有 ${local.length} 张本地图片（${local.map((i) => i.src).join('、')}），` +
        '平台读不到本地文件，必须先上传到图床再把地址换成外链',
    );
  }
  if (inline.length > 0) {
    warnings.push(`有 ${inline.length} 张 base64 内嵌图片，体积大且部分平台不支持，建议换成外链`);
  }
  if (strategy === 'upload' && remote.length > 0) {
    warnings.push(`有 ${remote.length} 张外链图片，知乎有防盗链，粘贴后需要逐张重新上传`);
  }

  return images.map((img) => {
    const kind = classifyImage(img.src);
    let note = '';
    if (kind === 'local') note = '本地图片，三个平台都访问不到，必须换图床外链';
    else if (kind === 'inline') note = 'base64 内嵌图，建议换外链';
    else if (strategy === 'upload') note = '外链图，知乎需要在编辑器里重新上传';
    else note = '外链图，可直接使用';
    return { ...img, kind, note };
  });
}

/** 掘金和 CSDN 共用：直接给 Markdown 源码，编辑器负责渲染 */
function prepareMarkdown(post, platform, warnings) {
  let content = sanitizeMarkdown(post.body);
  content = stripDuplicateTitle(content, post.title);

  if (/^[ \t]*\|[-: \t|]+\|[ \t]*$/m.test(content)) {
    // 表格在 Markdown 里没问题，只是提醒一下窄屏会挤
    warnings.push('正文含表格，两个平台的 Markdown 编辑器都支持，但手机端可能横向滚动');
  }

  return content;
}

/** 知乎：必须给内联样式的 HTML，否则粘过去排版全散 */
function prepareHtml(post, platform, warnings) {
  let content = sanitizeMarkdown(post.body);
  content = stripDuplicateTitle(content, post.title);
  return renderHtml(content);
}

export function buildArtifact(post, platformId) {
  const platform = getPlatform(platformId);
  const warnings = [...post.warnings];

  const title = limitTitle(post.title, platform.titleLimit, warnings);
  const tags = pickTags(post.tags, platform.tagsLimit, warnings);
  const summary = truncate(post.summary || post.body, platform.summaryLimit);
  const images = describeImages(extractImages(post.body), platform.imageStrategy, warnings);

  const isMarkdown = platform.format === 'markdown';
  const content = isMarkdown
    ? prepareMarkdown(post, platform, warnings)
    : prepareHtml(post, platform, warnings);

  return {
    platform: platform.id,
    platformName: platform.name,
    format: platform.format,
    filename: `${platform.id}.${isMarkdown ? 'md' : 'html'}`,
    copyMode: isMarkdown ? 'text' : 'html',
    editorUrl: platform.editorUrl,
    title,
    summary,
    tags,
    content,
    images,
    warnings,
    manualSteps: platform.manualSteps,
    quirks: platform.quirks,
    stats: {
      titleLength: title.length,
      contentLength: content.length,
      imageCount: images.length,
      tagCount: tags.length,
    },
  };
}

/** 一次生成所有平台的版本 */
export function buildAll(post) {
  return PLATFORM_IDS.map((id) => buildArtifact(post, id));
}

/** 生成给人看的人工步骤清单（Markdown） */
export function renderChecklist(post, artifacts) {
  const lines = [`# 发布清单：${post.title}`, ''];
  lines.push(`源文件：\`${post.file.split('\\').join('/')}\``, '');

  const allWarnings = [...new Set(artifacts.flatMap((a) => a.warnings))];
  if (allWarnings.length > 0) {
    lines.push('## 先读这些', '');
    allWarnings.forEach((w) => lines.push(`- ${w}`));
    lines.push('');
  }

  for (const artifact of artifacts) {
    lines.push(`## ${artifact.platformName}`, '');
    lines.push(`产物：\`${artifact.filename}\`　编辑器：${artifact.editorUrl}`, '');
    if (artifact.tags.length > 0) {
      lines.push(`标签：${artifact.tags.join('、')}`, '');
    }
    if (artifact.summary) {
      lines.push(`摘要（可直接复制）：`, '', `> ${artifact.summary}`, '');
    }
    artifact.manualSteps.forEach((step, i) => lines.push(`${i + 1}. [ ] ${step}`));
    lines.push('');
    if (artifact.quirks.length > 0) {
      lines.push('注意事项：', '');
      artifact.quirks.forEach((q) => lines.push(`- ${q}`));
      lines.push('');
    }
  }

  return lines.join('\n');
}
