const el = {
  docName: document.getElementById('doc-name'),
  docState: document.getElementById('doc-state'),
  fileList: document.getElementById('file-list'),
  fileCount: document.getElementById('file-count'),
  sourcePath: document.getElementById('source-path'),
  source: document.getElementById('source'),
  previewBody: document.getElementById('preview-body'),
  warnSlot: document.getElementById('warn-slot'),
  wordCount: document.getElementById('word-count'),
  btnNew: document.getElementById('btn-new'),
  btnSave: document.getElementById('btn-save'),
  btnCopy: document.getElementById('btn-copy'),
  editorLink: document.getElementById('editor-link'),
  tabs: document.getElementById('tabs'),
};

const state = {
  file: null,
  artifacts: [],
  platform: 'zhihu',
  dirty: false,
  composing: false,
  renderTimer: null,
  autosaveTimer: null,
  renderSeq: 0,
};

/* ---------- 通用 ---------- */
async function api(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `请求失败（${res.status}）`);
  return data;
}

function setState(text, kind = '') {
  el.docState.textContent = text;
  el.docState.className = `doc-state ${kind}`;
}

function currentArtifact() {
  return state.artifacts.find((a) => a.platform === state.platform) ?? null;
}

/* ---------- 文件列表 ---------- */
async function loadPosts(selectFile) {
  const { posts, source } = await api('/api/posts');
  el.sourcePath.textContent = source;
  el.fileCount.textContent = posts.length ? `(${posts.length})` : '';

  el.fileList.innerHTML = '';
  if (posts.length === 0) {
    el.fileList.innerHTML = '<li><button disabled>还没有文章，点右上角「新建」</button></li>';
    return posts;
  }

  for (const post of posts) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.dataset.file = post.file;
    btn.innerHTML = `<span class="name">${escapeHtml(post.title)}</span><span class="meta">${
      post.draft ? '<span class="draft">草稿</span> · ' : ''
    }${post.file}</span>`;
    btn.addEventListener('click', () => openPost(post.file));
    li.appendChild(btn);
    el.fileList.appendChild(li);
  }

  const target = selectFile || (posts[0] && posts[0].file);
  if (target) {
    await openPost(target);
  } else {
    el.fileList.querySelector('button')?.classList.add('active');
  }

  return posts;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function markActiveFile(file) {
  el.fileList.querySelectorAll('button[data-file]').forEach((b) => {
    b.classList.toggle('active', b.dataset.file === file);
  });
}

/* ---------- 打开文章 ---------- */
async function openPost(file) {
  if (state.dirty && !confirm('当前文章还没保存，切换会丢掉改动。继续？')) return;

  try {
    setState('加载中…');
    const data = await api(`/api/post?file=${encodeURIComponent(file)}`);
    state.file = data.file;
    state.artifacts = data.artifacts;
    state.dirty = false;

    el.source.value = data.content;
    el.source.disabled = false;
    el.source.scrollTop = 0;
    el.docName.textContent = data.file;
    el.btnSave.disabled = true;

    markActiveFile(data.file);
    switchPlatform(state.platform, true);
    updateWordCount();
    setState('已保存', 'saved');
  } catch (err) {
    setState(err.message);
  }
}

/* ---------- 渲染预览 ---------- */
function scheduleRender() {
  clearTimeout(state.renderTimer);
  state.renderTimer = setTimeout(runRender, 300);
}

async function runRender() {
  if (!state.file) return;
  const seq = ++state.renderSeq;

  try {
    const data = await api('/api/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file: state.file, content: el.source.value }),
    });
    if (seq !== state.renderSeq) return; // 有更新的请求，丢弃旧结果
    state.artifacts = data.artifacts;
    paintPreview();
  } catch (err) {
    setState(`渲染失败：${err.message}`);
  }
}

function paintPreview() {
  const artifact = currentArtifact();
  if (!artifact) {
    el.previewBody.innerHTML = '<div class="empty">选中一篇文章开始</div>';
    el.btnCopy.disabled = true;
    return;
  }

  const wrapClass = artifact.format === 'html' ? '' : ' class="md"';
  el.previewBody.innerHTML = `<div id="rendered"${wrapClass}>${artifact.previewHtml}</div>`;

  el.btnCopy.disabled = false;
  el.btnCopy.textContent = artifact.copyMode === 'html' ? '复制富文本' : '复制 Markdown';
  el.editorLink.href = artifact.editorUrl;

  if (artifact.warnings.length > 0) {
    el.warnSlot.innerHTML = `<div class="warn"><b>发布前注意</b><ul>${artifact.warnings
      .map((w) => `<li>${escapeHtml(w)}</li>`)
      .join('')}</ul></div>`;
  } else {
    el.warnSlot.innerHTML = '';
  }
}

function switchPlatform(id, silent = false) {
  state.platform = id;
  el.tabs.querySelectorAll('.tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.platform === id);
  });
  paintPreview();
  if (!silent) {
    el.previewBody.scrollTop = 0;
  }
}

/* ---------- 编辑 ---------- */
function onInput() {
  if (!state.file) return;
  state.dirty = true;
  el.btnSave.disabled = false;
  setState('未保存', 'dirty');
  updateWordCount();
  if (!state.composing) scheduleRender();

  clearTimeout(state.autosaveTimer);
  state.autosaveTimer = setTimeout(() => {
    if (state.dirty) save({ silent: true });
  }, 2500);
}

function updateWordCount() {
  const text = el.source.value;
  const chars = text.replace(/\s/g, '').length;
  el.wordCount.textContent = `${chars} 字`;
}

/* ---------- 保存 ---------- */
async function save({ silent = false } = {}) {
  if (!state.file) return;
  try {
    if (!silent) setState('保存中…');
    await api('/api/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file: state.file, content: el.source.value }),
    });
    state.dirty = false;
    el.btnSave.disabled = true;
    setState(silent ? '已自动保存' : '已保存', 'saved');
    await loadTitlesOnly();
  } catch (err) {
    setState(`保存失败：${err.message}`);
  }
}

/** 保存后只刷新标题，不重开文章（避免打断输入） */
async function loadTitlesOnly() {
  try {
    const { posts } = await api('/api/posts');
    const map = new Map(posts.map((p) => [p.file, p]));
    el.fileList.querySelectorAll('button[data-file]').forEach((btn) => {
      const post = map.get(btn.dataset.file);
      if (!post) return;
      btn.innerHTML = `<span class="name">${escapeHtml(post.title)}</span><span class="meta">${
        post.draft ? '<span class="draft">草稿</span> · ' : ''
      }${post.file}</span>`;
    });
  } catch {
    /* 标题刷新失败不影响主流程 */
  }
}

/* ---------- 新建 ---------- */
async function createNew() {
  const title = prompt('新文章的标题：', '');
  if (title === null) return;
  try {
    const data = await api('/api/new', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    });
    await loadPosts(data.file);
  } catch (err) {
    alert(`新建失败：${err.message}`);
  }
}

/* ---------- 复制 ---------- */
async function copy() {
  const artifact = currentArtifact();
  if (!artifact) return;

  try {
    if (artifact.copyMode === 'html') {
      const plain = el.previewBody.innerText;
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([artifact.content], { type: 'text/html' }),
          'text/plain': new Blob([plain], { type: 'text/plain' }),
        }),
      ]);
    } else {
      await navigator.clipboard.writeText(artifact.content);
    }
    const label = el.btnCopy.textContent;
    el.btnCopy.textContent = '已复制';
    setTimeout(() => {
      el.btnCopy.textContent = label;
    }, 1500);
  } catch (err) {
    alert(`复制失败：${err.message}\n\n可以手动全选右侧预览复制。`);
  }
}

/* ---------- 工具栏 ---------- */
function wrapSelection(before, after, placeholder = '') {
  const ta = el.source;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const selected = ta.value.slice(start, end) || placeholder;
  ta.value = ta.value.slice(0, start) + before + selected + after + ta.value.slice(end);
  ta.focus();
  ta.setSelectionRange(start + before.length, start + before.length + selected.length);
  onInput();
}

function prefixLines(prefix, placeholder) {
  const ta = el.source;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;

  const lineStart = ta.value.lastIndexOf('\n', start - 1) + 1;
  const block = ta.value.slice(lineStart, end) || placeholder;
  const prefixed = block
    .split('\n')
    .map((line) => (line.startsWith(prefix) ? line : prefix + line))
    .join('\n');

  ta.value = ta.value.slice(0, lineStart) + prefixed + ta.value.slice(end);
  ta.focus();
  ta.setSelectionRange(lineStart, lineStart + prefixed.length);
  onInput();
}

function insertBlock(template, cursorOffset) {
  const ta = el.source;
  const start = ta.selectionStart;
  const before = ta.value.slice(0, start);
  const needsNewline = before && !before.endsWith('\n') ? '\n\n' : '';
  const text = needsNewline + template;
  ta.value = before + text + ta.value.slice(ta.selectionEnd);
  const pos = start + text.length - (cursorOffset ?? 0);
  ta.focus();
  ta.setSelectionRange(pos, pos);
  onInput();
}

document.querySelectorAll('.toolbar button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const { wrap, line, block, placeholder } = btn.dataset;
    if (wrap) wrapSelection(wrap, wrap, placeholder ?? '');
    else if (line) prefixLines(line, '标题');
    else if (block === 'code') insertBlock('```\n在这里写代码\n```\n', 4);
    else if (block === 'quote') prefixLines('> ', '引用内容');
    else if (block === 'list') prefixLines('- ', '列表项');
    else if (block === 'link') wrapSelection('[', '](https://)', '链接文字');
  });
});

/* ---------- 事件绑定 ---------- */
el.source.addEventListener('input', onInput);
el.source.addEventListener('compositionstart', () => {
  state.composing = true;
});
el.source.addEventListener('compositionend', () => {
  state.composing = false;
  scheduleRender();
});
el.source.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    const ta = e.target;
    const start = ta.selectionStart;
    ta.value = `${ta.value.slice(0, start)}  ${ta.value.slice(ta.selectionEnd)}`;
    ta.setSelectionRange(start + 2, start + 2);
    onInput();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
    e.preventDefault();
    wrapSelection('**', '**', '粗体文字');
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    save();
  }
});

el.tabs.addEventListener('click', (e) => {
  const tab = e.target.closest('.tab');
  if (tab) switchPlatform(tab.dataset.platform);
});

el.btnSave.addEventListener('click', () => save());
el.btnNew.addEventListener('click', createNew);
el.btnCopy.addEventListener('click', copy);

window.addEventListener('beforeunload', (e) => {
  if (state.dirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});

/* ---------- 启动 ---------- */
loadPosts().catch((err) => setState(`加载失败：${err.message}`));
