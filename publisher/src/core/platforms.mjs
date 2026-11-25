/**
 * 平台能力表。
 *
 * 这是整个工具的配置中心：一个平台支持什么格式、有什么长度限制、
 * 图片能不能用外链、发布时需要人工做什么，全部声明在这里。
 *
 * 加一个新平台 = 在这张表里加一项 + 写一个 prepare 函数。
 * 不要在适配器代码里写 if (platform === 'xxx')。
 */

export const PLATFORMS = {
  juejin: {
    id: 'juejin',
    name: '掘金',
    // 产物形态：markdown 表示直接把源码贴进编辑器的 Markdown 模式
    format: 'markdown',
    titleLimit: 100,
    summaryLimit: 100,
    tagsLimit: 5,
    // hotlink: 外链图片可以直接显示；upload: 必须先把图传到平台，否则裂图
    imageStrategy: 'hotlink',
    editorUrl: 'https://juejin.cn/editor/drafts/new',
    manualSteps: [
      '打开掘金编辑器，切到 Markdown 模式',
      '粘贴 juejin.md 的全文',
      '确认分类（必选）和标签（1~5 个，从 meta.json 的 tags 里挑）',
      '封面会自动取正文第一张图，没有图就手动传一张',
      '点击发布',
    ],
    quirks: [
      '掘金有外链白名单，小众域名的链接可能被转成纯文本，发布后检查一遍',
      '标签最多 5 个，超出会被截断',
    ],
  },

  csdn: {
    id: 'csdn',
    name: 'CSDN',
    format: 'markdown',
    titleLimit: 100,
    summaryLimit: 256,
    tagsLimit: 5,
    imageStrategy: 'hotlink',
    editorUrl: 'https://editor.csdn.net/md/',
    manualSteps: [
      '打开 CSDN Markdown 编辑器',
      '粘贴 csdn.md 的全文（也可以用编辑器里的「导入」直接传 .md 文件）',
      '选择文章类型：原创 / 转载 / 翻译（必选）',
      '选一个分类专栏，标签可选',
      '点击发布',
    ],
    quirks: [
      'CSDN 对代码块和外链的兼容性最好，基本不用改',
      '首次发布需要先创建分类专栏，否则发布按钮不可用',
    ],
  },

  zhihu: {
    id: 'zhihu',
    name: '知乎',
    format: 'html',
    titleLimit: 100,
    summaryLimit: 120,
    tagsLimit: 3,
    // 知乎的图片有防盗链，外链图大概率显示不出来，必须走它自己的上传
    imageStrategy: 'upload',
    editorUrl: 'https://zhuanlan.zhihu.com/write',
    manualSteps: [
      '在预览页点「复制富文本」，或打开 zhihu.html 后全选复制',
      '粘贴到知乎专栏编辑器（不要用 Ctrl+Shift+V，要保留格式）',
      '按 meta.json 的图片清单，逐张重新上传，替换掉裂掉的图',
      '添加 1~3 个话题',
      '点击发布',
    ],
    quirks: [
      '知乎编辑器是富文本，粘 Markdown 源码会变成一堆符号，必须用 HTML',
      '外链会变成链接卡片，这是平台行为，无法绕过',
      '代码块粘贴后没有语法高亮，只保留等宽字体和背景色',
    ],
  },
};

/** 按 id 取平台，取不到直接报错，避免拼错平台名时静默失败 */
export function getPlatform(id) {
  const platform = PLATFORMS[id];
  if (!platform) {
    const known = Object.keys(PLATFORMS).join(', ');
    throw new Error(`未知平台「${id}」，可选：${known}`);
  }
  return platform;
}

export const PLATFORM_IDS = Object.keys(PLATFORMS);
