export function renderPage() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>写作与发布</title>
<link rel="stylesheet" href="/assets/app.css">
</head>
<body>
<header class="topbar">
  <div class="brand">
    <span class="dot"></span>
    publisher
  </div>
  <div class="doc">
    <span id="doc-name" class="doc-name">没有打开的文章</span>
    <span id="doc-state" class="doc-state"></span>
  </div>
  <div class="actions">
    <button id="btn-new" class="ghost">新建</button>
    <button id="btn-save" disabled>保存</button>
  </div>
</header>

<div class="layout">
  <aside class="files">
    <div class="files-head">
      文章
      <span id="file-count" class="count"></span>
    </div>
    <ul id="file-list" class="file-list"></ul>
    <div class="files-foot">
      <span id="source-path" class="source-path"></span>
    </div>
  </aside>

  <section class="editor">
    <div class="toolbar">
      <button data-wrap="**" data-placeholder="粗体文字" title="加粗 Ctrl+B">B</button>
      <button data-wrap="*" data-placeholder="斜体文字" title="斜体">I</button>
      <button data-line="# " title="一级标题">H1</button>
      <button data-line="## " title="二级标题">H2</button>
      <button data-line="### " title="三级标题">H3</button>
      <button data-wrap="\`" data-placeholder="代码" title="行内代码">code</button>
      <button data-block="code" title="代码块">block</button>
      <button data-block="quote" title="引用">"</button>
      <button data-block="list" title="列表">•</button>
      <button data-block="link" title="链接">link</button>
      <span class="spacer"></span>
      <span id="word-count" class="count"></span>
    </div>
    <textarea id="source" spellcheck="false" placeholder="在这里写 Markdown，或者从左侧选一篇文章。" disabled></textarea>
  </section>

  <section class="preview">
    <div class="tabs" id="tabs">
      <button class="tab active" data-platform="zhihu">知乎</button>
      <button class="tab" data-platform="juejin">掘金</button>
      <button class="tab" data-platform="csdn">CSDN</button>
    </div>
    <div class="warn-slot" id="warn-slot"></div>
    <div class="preview-body" id="preview-body">
      <div class="empty">选中一篇文章开始</div>
    </div>
    <div class="preview-foot">
      <button id="btn-copy" disabled>复制</button>
      <a id="editor-link" class="editor-link" href="#" target="_blank" rel="noopener">打开平台编辑器</a>
    </div>
  </section>
</div>

<script src="/assets/app.js" type="module"></script>
</body>
</html>`;
}
