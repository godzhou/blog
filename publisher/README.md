# publisher

一个本地的写作工作台：**左边写 Markdown，右边实时看到它在掘金 / 知乎 / CSDN 上的样子，点一下复制，粘过去就能发。**

不用为每个平台开一个编辑器，也不用反复调格式。

## 它解决什么问题

同一篇文章发三个平台，麻烦的不是复制粘贴，是每个平台要的东西不一样：

| 平台 | 编辑器 | 需要什么 | 痛在哪 |
| --- | --- | --- | --- |
| 掘金 | Markdown 模式 | Markdown 源码 | 外链白名单、标签上限 |
| CSDN | Markdown 模式 | Markdown 源码 | 要选分类专栏、文章类型 |
| 知乎 | 富文本 | **内联样式 HTML** | 粘 Markdown 会变成一堆符号；图片有防盗链 |

所以这个工具做的是「一键准备」而不是「一键发布」：

- 把三个平台的版本一次生成好
- 图片路径、标题重复、模板残留这些坑提前标出来
- 人工只剩「打开、粘贴、点发布」，每个平台 20 秒

**为什么不做全自动**：掘金和知乎都没有稳定的公开写文章接口，模拟浏览器操作有封号风险，而且平台一改版就废。生成可粘贴产物这条路，平台怎么改都不会失效。

## 快速开始

```bash
cd publisher
npm install

npm run preview   # 打开写作工作台（写 + 预览 + 复制）
npm run build     # 批量生成发布清单到 out/
npm run list      # 只看文章清单
```

默认读 `../content/posts`，也可以指定：

```bash
npm run build -- ../content/posts/2026-11-25-hello.md
npm run build -- ../content/posts --out dist
PUB_SOURCE=/path/to/posts npm run preview
```

## 日常怎么用

双击 `start.cmd`，浏览器打开工作台，写和发在同一个界面里完成：

```
┌──────────┬───────────────────┬───────────────┐
│ 文章列表  │  Markdown 编辑器   │  三平台预览    │
└──────────┴───────────────────┴───────────────┘
```

- **左边**：文章列表，点一下就读进来
- **中间**：Markdown 编辑器，带工具栏和快捷键
- **右边**：三个平台的实时预览，切 tab 看不同排版，点复制拿走成品

改完按 `Ctrl + S` 保存。停止输入 300 毫秒后右侧预览自动刷新；2.5 秒无输入还会自动存盘兜底，误关窗口也不会丢。

### 编辑器快捷键

| 操作 | 快捷键 |
| --- | --- |
| 保存 | `Ctrl + S` |
| 加粗 | `Ctrl + B` |
| 缩进 | `Tab` |

工具栏还有 H1 / H2 / H3、行内代码、代码块、引用、列表、链接。新建文章在右上角。

### 为什么预览是准的

预览和最终产物走的是**同一个渲染函数**（放在服务端），所以「右边看到什么」就是「复制出去什么」——不会出现预览漂亮、粘过去变形的情况。

代价是每次输入向本地发一个请求（300ms 防抖），在 localhost 上基本无感。

### 命令行

```bash
npm run preview              # 打开写作工作台
npm run build                # 批量生成发布清单（不写文章，只准备 out/ 里的文件）
NO_OPEN=1 npm run preview    # 不想自动开浏览器
```

`build.cmd` 双击等价于 `npm run build`，生成完会自动打开 `out/` 目录。

### 文章放哪

默认读 `../content/posts`。三种改法，按需要选：

```bash
PUB_SOURCE=D:/notes/blog npm run preview     # 环境变量，最灵活
npm run preview -- ../my-notes               # 命令行传参
```

如果你用 Obsidian，直接让 `PUB_SOURCE` 指向 vault 里的笔记目录，不用把文件复制出来。工具只需要 `title`、`tags`、`draft` 这几个 frontmatter 字段，缺了会用文件名兜底，不会报错。

## 产物长什么样

每篇文章生成一个目录：

```
out/2026-11-25-hello/
├── juejin.md       # 贴进掘金的 Markdown 编辑器
├── csdn.md         # 贴进 CSDN 的 Markdown 编辑器
├── zhihu.html      # 浏览器打开全选复制，或在预览页一键复制富文本
├── CHECKLIST.md    # 每个平台要做哪几步，逐条打勾
└── meta.json       # 标题、摘要、标签、图片清单、字数统计
```

`juejin.md` 和 `csdn.md` 内容相同（两个平台都要 Markdown），但描述和限制不同，所以分开存——将来某个平台的规则变了，各改各的，不会互相影响。

## 预览页

```bash
npm run preview
```

- 左侧切文章、切平台
- 右侧是成品预览，**掘金/CSDN 看的是 Markdown 渲染效果，知乎看的是最终会粘过去的内联样式 HTML**
- 「复制 Markdown」→ 纯文本进剪贴板，直接粘到编辑器
- 「复制富文本」→ 写入 `text/html`，粘到知乎后排版完整保留（这是知乎唯一靠谱的粘贴方式）

预览页每次刷新都重新读文件，改完 Markdown 直接刷新就能看到最新效果，不用重新 build。

## 三个平台的人工步骤

### 掘金

1. 打开 https://juejin.cn/editor/drafts/new ，切到 Markdown 模式
2. 粘贴 `juejin.md`
3. 选分类（必选）、标签（1~5 个）
4. 封面自动取正文第一张图，没图就传一张
5. 发布

坑：掘金有外链白名单，小众域名的链接可能被转成纯文本，发完检查一遍。

### CSDN

1. 打开 https://editor.csdn.net/md/
2. 粘贴 `csdn.md`，或用编辑器的「导入」直接传 `.md` 文件
3. 选文章类型（原创/转载/翻译，必选）和分类专栏
4. 发布

坑：第一次发布必须先创建分类专栏，否则发布按钮是灰的。

### 知乎

1. 在预览页点「复制富文本」
2. 粘到 https://zhuanlan.zhihu.com/write
3. 按 `meta.json` 的图片清单逐张重新上传（知乎有防盗链，外链图会裂）
4. 加 1~3 个话题，发布

坑：必须用富文本复制，粘 Markdown 源码会变成一堆星号和井号。外链会被转成链接卡片，这是知乎的行为，绕不过去。

## 图片怎么处理

工具会自动扫出正文里所有图片，按类型分类：

| 类型 | 含义 | 掘金/CSDN | 知乎 |
| --- | --- | --- | --- |
| `remote` | `https://...` | 直接用 | 要重新上传 |
| `local` | `./img/a.png`、`/images/a.png` | 用不了 | 用不了 |
| `inline` | `data:image/...` | 不推荐 | 不推荐 |

**本地图片三个平台都读不到**，构建时会明确警告并列出路径。正确做法是先传到图床（Cloudflare R2、七牛、腾讯云 COS 都行），把 Markdown 里的地址换成外链，再跑一次 build。

代码块里的 `![示例](/images/x.png)` 不会被误判成真图片——检测前会先剥掉代码块。

## 加一个新平台

只需要两步：

1. 打开 `src/core/platforms.mjs`，在 `PLATFORMS` 里加一项，声明格式、长度限制、图片策略、人工步骤
2. 如果它的格式既不是 Markdown 也不是内联样式 HTML，就在 `src/adapters/index.mjs` 里加一个 `prepare*` 函数

不要在适配器里写 `if (platform === 'xxx')` ——「平台支持什么」是数据，不是代码分支。

新增平台后，`build` 和预览页会自动带上它，不用改别的地方。

## 目录结构

```
src/
├── cli.mjs                 命令入口（list / build / --out）
├── core/
│   ├── platforms.mjs       平台能力表 ← 配置文件，加平台改这里
│   ├── parse.mjs           读文件、拆 frontmatter、抽图片
│   └── markdown.mjs        Markdown → HTML（知乎内联样式）、代码块、清理
├── adapters/
│   └── index.mjs           把文章 + 平台 → 产物；生成 CHECKLIST
└── preview/
    └── server.mjs          本地预览服务（Node 内置 http，无框架）
```

## 做不到的事

- **自动发布**：三个平台都没有可用的发布接口，别指望
- **自动上传图片**：需要图床的 API Key，现在只检测和提示
- **像素级还原知乎排版**：知乎粘贴时会清掉部分 CSS（比如 `border-radius`），重要的一律用内联样式兜住，但个别效果会丢

## 依赖

只有两个，都是纯解析库，没有框架：

- `gray-matter` —— 拆 frontmatter
- `markdown-it` —— Markdown 转 HTML
