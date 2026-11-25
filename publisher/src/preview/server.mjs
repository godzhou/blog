import { createServer } from 'node:http';
import { exec } from 'node:child_process';
import path from 'node:path';
import { parsePost, listPosts } from '../core/parse.mjs';
import { buildAll } from '../adapters/index.mjs';
import { renderPlain } from '../core/markdown.mjs';
import { PLATFORMS, PLATFORM_IDS } from '../core/platforms.mjs';

const SOURCE = process.env.PUB_SOURCE || '../content/posts';
const PORT = Number(process.env.PORT || 4400);

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const CSS = `
*{box-sizing:border-box}
body{margin:0;display:flex;height:100vh;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;color:#1b1b19;background:#fcfcfa}
aside{width:280px;flex:none;border-right:1px solid #e6e6df;padding:20px 16px;overflow-y:auto;background:#f7f7f3}
aside h1{font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:#9b9b92;margin:0 0 10px;font-weight:500}
.file{display:block;padding:8px 10px;border-radius:6px;font-size:13px;color:#4a4a45;text-decoration:none;line-height:1.45}
.file:hover{background:#eeece6}
.file.active{background:#e3efe9;color:#1f5a48;font-weight:500}
.file small{display:block;color:#9b9b92;font-size:11px;margin-top:2px}
.platforms{margin-top:22px}
.plat{display:flex;align-items:center;gap:8px;padding:9px 10px;border-radius:6px;font-size:13px;color:#4a4a45;text-decoration:none;margin-bottom:4px}
.plat:hover{background:#eeece6}
.plat.active{background:#356a58;color:#fff}
.plat .tag{margin-left:auto;font-size:10px;opacity:.65}
main{flex:1;overflow-y:auto;padding:28px 40px 80px}
.bar{display:flex;align-items:flex-start;gap:16px;max-width:760px;margin:0 auto 20px}
.bar h2{margin:0 0 6px;font-size:20px;line-height:1.4;font-weight:600;letter-spacing:-.01em}
.bar .sub{font-size:12px;color:#8a8a82}
.bar .sub a{color:#356a58}
.actions{margin-left:auto;display:flex;gap:8px;flex:none}
button{font:inherit;font-size:13px;padding:8px 16px;border-radius:6px;border:1px solid #356a58;background:#356a58;color:#fff;cursor:pointer;white-space:nowrap}
button:hover{background:#2c5849}
button.ghost{background:transparent;color:#356a58}
button.done{background:#2c7a5e;border-color:#2c7a5e}
.warn{max-width:760px;margin:0 auto 18px;padding:12px 16px;background:#fdf6e3;border:1px solid #eddfb5;border-radius:8px;font-size:13px;line-height:1.7;color:#6b5518}
.warn b{display:block;margin-bottom:4px}
.warn ul{margin:0;padding-left:18px}
.steps{max-width:760px;margin:22px auto 0;font-size:13px;color:#5a5a54}
.steps summary{cursor:pointer;color:#356a58;font-weight:500}
.steps ol{line-height:1.9;padding-left:20px}
.canvas{max-width:760px;margin:0 auto;border:1px solid #e6e6df;border-radius:10px;padding:32px;background:#fff}
.canvas.narrow{max-width:700px}
pre.source{max-width:760px;margin:0 auto;background:#1c1c1a;color:#e6e6e1;padding:20px;border-radius:10px;overflow-x:auto;font-size:13px;line-height:1.7;font-family:SFMono-Regular,Consolas,monospace;white-space:pre-wrap;word-break:break-word}
.markdown h1,.markdown h2,.markdown h3{line-height:1.45;margin:28px 0 12px;font-weight:600}
.markdown h1{font-size:24px}.markdown h2{font-size:20px}.markdown h3{font-size:17px}
.markdown p{margin:0 0 14px;font-size:16px;line-height:1.8}
.markdown ul,.markdown ol{padding-left:24px;line-height:1.8;margin:0 0 14px}
.markdown li{margin:4px 0}
.markdown blockquote{margin:0 0 14px;padding:8px 16px;border-left:3px solid #ddd;background:#f8f8f6;color:#5f5f59}
.markdown pre{background:#f5f5f1;padding:14px 16px;border-radius:8px;overflow-x:auto;font-size:13px;line-height:1.6}
.markdown code{font-family:SFMono-Regular,Consolas,monospace;font-size:.9em}
.markdown :not(pre)>code{background:#f0f0ea;padding:2px 5px;border-radius:4px}
.markdown table{border-collapse:collapse;width:100%;margin:0 0 16px;font-size:14px}
.markdown th,.markdown td{border:1px solid #e2e2da;padding:8px 12px;text-align:left}
.markdown th{background:#f5f5f1;font-weight:600}
.markdown img{max-width:100%;border-radius:6px}
.markdown hr{border:none;border-top:1px solid #e6e6df;margin:26px 0}
.markdown a{color:#175199}
.empty{padding:60px;text-align:center;color:#9b9b92;font-size:14px}
`;

function layout({ posts, currentFile, activePlatform, body }) {
  const fileLinks = posts
    .map((p) => {
      const active = p.file === currentFile ? ' active' : '';
      return `<a class="file${active}" href="/?file=${encodeURIComponent(p.basename)}&platform=${activePlatform}">${escapeHtml(
        p.title,
      )}<small>${escapeHtml(p.basename)}</small></a>`;
    })
    .join('');

  const platformLinks = PLATFORM_IDS.map((id) => {
    const p = PLATFORMS[id];
    const active = id === activePlatform ? ' active' : '';
    const kind = p.format === 'markdown' ? 'MD' : 'HTML';
    return `<a class="plat${active}" href="/?file=${encodeURIComponent(
      path.basename(currentFile || ''),
    )}&platform=${id}">${p.name}<span class="tag">${kind}</span></a>`;
  }).join('');

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>发布预览</title>
<style>${CSS}</style>
</head>
<body>
<aside>
  <h1>文章</h1>
  ${fileLinks || '<div class="empty">没有文章</div>'}
  <div class="platforms">
    <h1>平台</h1>
    ${platformLinks}
  </div>
</aside>
<main>${body}</main>
<script>
document.querySelectorAll('button[data-copy]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const label = btn.textContent;
    try {
      if (btn.dataset.copy === 'html') {
        const el = document.getElementById('rendered');
        const html = el.innerHTML;
        const text = el.innerText;
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' }),
          }),
        ]);
      } else {
        const el = document.getElementById('source');
        await navigator.clipboard.writeText(el.textContent);
      }
      btn.textContent = '已复制';
      btn.classList.add('done');
      setTimeout(() => { btn.textContent = label; btn.classList.remove('done'); }, 1600);
    } catch (err) {
      alert('复制失败：' + err.message + '\\n\\n可以直接手动全选复制。');
    }
  });
});
</script>
</body>
</html>`;
}

function renderBody(post, artifact) {
  const isHtml = artifact.format === 'html';

  const warnings =
    artifact.warnings.length > 0
      ? `<div class="warn"><b>发布前注意</b><ul>${artifact.warnings
          .map((w) => `<li>${escapeHtml(w)}</li>`)
          .join('')}</ul></div>`
      : '';

  const copyButton = isHtml
    ? `<button data-copy="html">复制富文本</button>`
    : `<button data-copy="text">复制 Markdown</button>`;

  const rendered = isHtml
    ? `<div id="rendered">${artifact.content}</div>`
    : `<div id="rendered" class="markdown">${renderPlain(artifact.content)}</div>`;

  const sourceBlock = isHtml
    ? ''
    : `<details class="steps"><summary>查看 Markdown 源码</summary><pre class="source" id="source">${escapeHtml(
        artifact.content,
      )}</pre></details>`;

  const steps = `<details class="steps"><summary>在${artifact.platformName}上要做的步骤</summary><ol>${artifact.manualSteps
    .map((s) => `<li>${escapeHtml(s)}</li>`)
    .join('')}</ol></details>`;

  return `
<div class="bar">
  <div>
    <h2>${escapeHtml(artifact.title)}</h2>
    <div class="sub">
      ${escapeHtml(artifact.platformName)} ·
      ${artifact.stats.contentLength} 字符 ·
      ${artifact.stats.imageCount} 张图 ·
      标签 ${artifact.tags.length} 个 ·
      <a href="${artifact.editorUrl}" target="_blank" rel="noopener">打开编辑器</a>
    </div>
  </div>
  <div class="actions">
    ${copyButton}
  </div>
</div>
${warnings}
<div class="canvas${isHtml ? '' : ' narrow'}">${rendered}</div>
${sourceBlock}
${steps}`;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  try {
    const files = await listPosts(SOURCE);
    const parsed = [];
    for (const file of files) {
      const post = await parsePost(file);
      parsed.push({ ...post, basename: path.basename(file) });
    }

    if (parsed.length === 0) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(layout({ posts: [], currentFile: '', activePlatform: 'zhihu', body: '<div class="empty">没有找到文章</div>' }));
      return;
    }

    const requested = url.searchParams.get('file');
    const current = parsed.find((p) => p.basename === requested) ?? parsed[0];
    const platformId = url.searchParams.get('platform') ?? 'zhihu';
    const activePlatform = PLATFORM_IDS.includes(platformId) ? platformId : 'zhihu';

    const artifacts = buildAll(current);
    const artifact = artifacts.find((a) => a.platform === activePlatform) ?? artifacts[0];

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
      layout({
        posts: parsed,
        currentFile: current.file,
        activePlatform: artifact.platform,
        body: renderBody(current, artifact),
      }),
    );
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`出错了：${err.message}`);
  }
});

/** 用系统默认浏览器打开，失败也不影响服务运行 */
function openBrowser(url) {
  if (process.env.NO_OPEN === '1') return;
  const command =
    process.platform === 'win32'
      ? `start "" "${url}"`
      : process.platform === 'darwin'
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(command, () => {
    /* 打不开就算了，地址已经打印在下面 */
  });
}

server.listen(PORT, () => {
  const url = `http://localhost:${PORT}`;
  console.log('');
  console.log(`  发布预览  ${url}`);
  console.log(`  文章目录  ${path.resolve(SOURCE)}`);
  console.log('');
  console.log('  左侧切文章和平台，右侧检查排版，复制按钮直接复制成品。');
  console.log('  改完 Markdown 刷新页面即可，不用重启。');
  console.log('  停止服务：Ctrl + C');
  console.log('');
  openBrowser(url);
});
