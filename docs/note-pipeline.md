# 屏幕照片 → 系列笔记 → 博客与三平台：整理与发布方法

> 依据 2026-12-26 ~ 12-28 四篇（读懂 dsh / 读懂 Agent / 读懂 dsh 进阶 / 读懂子代理）的实际做法整理。所有命令都在本仓库根目录 `D:\缓存\workbuddy\spaces\2026_11_25_17-46-37` 实测跑通过。

## 0. 总览

| 阶段 | 输入 | 输出 |
| --- | --- | --- |
| 读稿 | 剪贴板里的屏幕照片（一批 8~11 张） | `<slug>-notes/读懂xxx.md` 初稿 |
| 核查 | 初稿 + 公开资料 | 修订稿（矛盾/数字/断言都过一遍） |
| 配图 | 原稿里的示意图 | `<slug>-notes/diagrams/*.svg` + `images-hd/*.png` |
| 外链化 | 定稿 md | `<slug>-notes/读懂xxx.upload.md` + `public/images/<slug>/` |
| 博客 | 定稿 md | `content/posts/<date>-<slug>.md` |
| 三平台 | 发布源 md | `publisher/out/<date>-<slug>/{juejin.md,csdn.md,zhihu.html,CHECKLIST.md,meta.json}` |
| 验收 | 远端 | 外链 200 + 字节一致、`npm run build` 通过、当天 memory 日志 |

## 1. 目录与产物约定

```
<slug>-notes/
  读懂xxx.md                 # 主笔记：图用相对路径 diagrams/figN-*.svg
  读懂xxx.upload.md          # 外链图版，webmd 生成，不手改
  diagrams/figN-kebab.svg    # 手写 SVG 源图
  images-hd/figN-kebab.png   # 3x 渲染图，宽 2580
  publish/<date>-<slug>.md   # 带 frontmatter + 外链图，publisher 的输入
content/posts/<date>-<slug>.md
public/images/<slug>/        # 博客用的 SVG + 外链用的 PNG
publisher/out/<date>-<slug>/ # 三平台产物（.gitignore 忽略，只在本地）
```

命名：`figN` 按正文出现顺序；`N` 从 1 开始，文件名用英文小写短横线（如 `fig4-who-decides-axis.svg`）。

## 2. 读稿（屏幕照片 → 初稿）

1. **找素材**：`ls -lat "C:/Users/11024/.workbuddy/clipboard-images/" | head -20`，取最新一批 `clipboard-*.jpg`。
2. **排顺序**：文件名时间戳是粘贴时间，不等于阅读顺序；按页面内容（标题、目录、上一页结尾接下一页开头）重排。
3. **读不清就裁**：用 PIL 裁正文区域、上下半页分切；小字放大 2~3 倍（`resize(..., Image.LANCZOS)`）再读，**不要猜**。裁切临时文件放 `.tmp-crops/`，收尾删掉。
4. **拼初稿**：保持原稿章节和小标题，按原意用口语改写；不加自己的观点、不加原稿没有的结论。原稿的数字、术语、引用先照抄，交给下一步核。

```python
from PIL import Image
im = Image.open(src).crop((60, 80, 1780, 900))          # 上/下半页
im.resize((im.width*2, im.height*2), Image.LANCZOS).save(out)  # 模糊字放大
```

## 3. 内容核查（核心，别跳过）

分三类，逐项过：

**A. 前后矛盾与系列一致**

- 篇内前后对不上（例：dsh 进阶篇「六步 vs 七步」）→ **不静默抹平**，单列一小节解释两种讲法的视角，给统一记法
- 篇间术语要对齐上一篇（Session / 账本 / Preset / 子代理…），不能换个词

**B. 外部事实**

- 数字、模型名、论文/报告名逐条 `WebSearch` 核对，能对上才保留
- 本次核对过的例子：Anthropic 多智能体 +90.2% / ≈15x token / 方差约 80%；Chroma《Context Rot》18 个模型 19 万次调用；Lost in the Middle 第 1/10/20 位 75.8%/53.8%/63.2%；Chain of Agents +10%；AgentWorld 多代理成功率 52.0%；MAST 1600+ 轨迹 14 类失败
- 核实后在正文保留出处名，文末一行 `**说明**：本文基于公开材料…整理；配图为示意，不追求与源码逐行对应。`

**C. 过度断言 → 加限定**

| 原稿说法 | 改后 |
| --- | --- |
| 用了 Cordis 卸载就无残留 | 框架只撤登记过的东西，自己开的定时器/连接/外部写入要 `ctx.effect()` 或自救 |
| compact 是把旧聊天删了 | 账本不删不改，只重写「给模型看」的那份上下文 |
| Preset 是模型能力档位 | 换的是工具、提示词和执行方式，不是模型智力 |
| 子代理是小模型 | 同一套模型/工具/主循环，另开的一次会话 |

**处理原则**

- 明显口误、病句 → 直接改，不用问
- 放大后仍读不出的字 → 按最接近读数录入，在日志里标「待用户对照原稿确认」，不编造
- 自己补的类比、Q&A 只能帮助理解，不能改变原稿立场

## 4. 正文规范

- **H1 标题**：统一 `读懂 <对象>：<副标题>`；系列第二篇用 `读懂 dsh 进阶：…` 区分。标题和 frontmatter `title` 必须一致
- **写在前面**：一段承接上一篇 + 一段列本篇要回答的问题 + `如果只记四句话：` 编号 1~4
- 可选 `> 用词约定：…` 一行
- **分节**：`## 一、…`；先给结论/打比方，再给细节；多用列表和表格，少写长段
- **插图**：`![图 N 一句说明](diagrams/figN-name.svg)`，下一行 `图：……`（图注一行）
- **附**：`附：几个可能被追问的小问题`，Q1~Q5，每问 2~4 行
- **不写**原报告的作者/署名页信息；参考来源只体现在文末说明行
- **frontmatter**：`title / date / description / tags / draft`；`description` 就是掘金摘要，**≤100 字**（实测 99 字内最稳）

## 5. 插图重绘（SVG → 3x PNG）

1. **读原图版式**：框、列、箭头、坐标轴、图例、脚注、层级关系，先在草稿纸上列出来
2. **手写 SVG**：
   - `width` / `height` / `viewBox` 用同一组数；宽固定 860，高按内容（460~580）
   - 加 `role="img"` + `aria-label="图的标题"`
   - 风格：暖底 `#fffdf9` 圆角画布、浅色卡块 + 深色字、`rx=7`、细边框、`<marker>` 箭头
   - **坑**：`<style>` 里不要写全局 `text{fill:#1f2430}`，会覆盖各 `<text>` 的内联 `fill`，深色块里的白字会变黑字
   - 坐标轴/刻度/标签要对齐，箭头要指到目标框边，不要压字
3. **渲染 3x**（Edge 无头，每张独立 `--user-data-dir` 防并发锁）：

```bash
EDGE="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
"$EDGE" --headless=new --disable-gpu --hide-scrollbars --no-first-run --disable-extensions \
  --force-device-scale-factor=3 --default-background-color=00000000 \
  --user-data-dir="$TEMP/edge-rnd-1" \
  --screenshot="$PWD/<slug>-notes/images-hd/fig1-name.png" \
  --window-size=860,470 \
  "file:///$PWD/<slug>-notes/diagrams/fig1-name.svg"
```

   - `--window-size` 必须等于 SVG 的 `width,height`，否则留白或截边
   - 产出宽 2580 像素（860 × 3）
4. **目检**：每张 `ViewImage` 看一遍——文字溢出、重叠、错位、拼写、箭头方向；修完重渲染，直到干净

## 6. 发布链路（顺序有依赖）

```bash
# 0) 先确认博客稿与发布源的 frontmatter
#    博客稿：content/posts/<date>-<slug>.md     图路径 /images/<slug>/figN.svg
#    发布源：<slug>-notes/publish/<date>-<slug>.md   图路径 gcore.jsdelivr.net 外链

# 1) 生成外链版 + 渲染 PNG 到 public/images/<slug>/
npm run webmd -- "<slug>-notes/读懂xxx.md" --slug <slug>

# 2) 把 SVG 源图也复制进 public（博客本地用 SVG）
cp <slug>-notes/diagrams/*.svg public/images/<slug>/

# 3) 构建校验
npm run build

# 4) 生成三平台产物
cd publisher && node src/cli.mjs build ../<slug>-notes/publish/<date>-<slug>.md && cd ..

# 5) 提交推送（外链 push 之后才生效）
git add <slug>-notes public/images/<slug> content/posts/<date>-<slug>.md
git commit -m "post: 读懂xxx（xxx）与 N 张配图"
git push origin main

# 6) 验收
for f in fig1-x fig2-x; do curl -sS -o /dev/null -w "%{http_code} %{size_download}\n" -L \
  "https://gcore.jsdelivr.net/gh/godzhou/blog@main/public/images/<slug>/$f.png"; done
```

- 外链用 **gcore.jsdelivr.net**；`cdn.jsdelivr.net` 会 301 跳 `raw.githubusercontent`，掘金转存会失败
- 博客稿 `draft: true` 时不进构建；要发就 `npm run publish` 或手动改 `draft: false`
- `publisher/out/` 在 `.gitignore` 里，只在本地用
- 验收标准：外链 HTTP 200 且 `size_download` 等于本地 PNG 字节数；`npm run build` 通过；`git status` 只剩历史遗留未跟踪项
- 最后在 `.workbuddy/memory/<当天>.md` 追加一条记录（改了什么、commit 号、待确认项）

## 7. 三平台发布注意

| 平台 | 文件 | 要点 |
| --- | --- | --- |
| 掘金 | `juejin.md` | Markdown 全文粘贴；**标签 ≤5**；摘要 ≤100 字；标题单独填 |
| CSDN | `csdn.md` | 需先建分类专栏才能发；标签 ≤5；可直接导入 `.md` |
| 知乎 | `zhihu.html` | 必须用富文本 HTML；**外链图防盗链，要按 `meta.json` 图片清单逐张重传**；话题 ≤3 |

- 正文不留 H1，从 `## 写在前面` 开始；标题填在平台标题栏
- 知乎编辑器不要 Ctrl+Shift+V，会丢格式
- 表格在手机端会横向滚动，这是平台行为
- 外链被转成链接卡片、代码块没有高亮，也是平台行为，不用管

## 8. 检查清单

- [ ] 读图顺序对，没有漏页/重页
- [ ] 篇内矛盾已单列说明，没静默改掉
- [ ] 每个数字都搜过出处；过度断言都加了限定
- [ ] 标题 `读懂 X：…` 和 frontmatter `title` 一致
- [ ] `description` ≤100 字
- [ ] 每张 SVG `width/height/viewBox` 一致、无全局 `text{fill}` 规则
- [ ] 每张 PNG 目检过（2580 宽）
- [ ] `npm run webmd` 后 6 张外链都写进 upload 与 publish 稿
- [ ] `npm run build` 通过
- [ ] `publisher` 三个产物 + CHECKLIST 都生成
- [ ] 外链 200 且字节一致
- [ ] 当天 memory 日志已追加

## 9. 踩过的坑

| 坑 | 现象 | 处理 |
| --- | --- | --- |
| 用 cdn.jsdelivr.net | 301 到 raw.githubusercontent，掘金转存失败 | 全链路改 gcore.jsdelivr.net（commit 471f807） |
| 摘要超 100 字 | 掘金截断/拒绝 | 压到 99 字（commit d841817） |
| SVG 里全局 `text{fill}` | 深色块内白字变黑字 | 删全局规则，fill 写在每个 text 上 |
| `window-size` 与 viewBox 不一致 | 渲染图留白或裁边 | 两个数取同一组 |
| 标题格式不统一 | 系列看着散 | 统一 `读懂 X：副标题`（commit e62d9e6） |
| 外链 push 前就写进文章 | jsDelivr 404 | 先 push 再验收 |
| 博客稿 `draft: true` | 构建不出页面 | 改 `draft: false` 或 `npm run publish` |
| 知乎粘 Markdown | 变成一堆符号 | 用 `zhihu.html` 富文本 |
| 知乎图裂 | 防盗链 | 按 `meta.json` 清单重传 |

## 10. 系列记录

| 日期 | slug / 目录 | 标题 | 图 | commit |
| --- | --- | --- | --- | --- |
| 2026-12-26 | `dsh-notes` | 读懂 dsh：Cordis、插件、Skill 与 Agent 的关系 | 8 | 607cb0f |
| 2026-12-26 | `agent-notes` | 读懂 Agent：Harness、Session 与一次对话的上下文 | 5 | 5441b49 / d841817 |
| 2026-12-27 | `dsh-adv-notes` | 读懂 dsh 进阶：Skill 加载、Cordis 机制、运行预设与会话记忆 | 5 | 0e436c7 / e62d9e6 |
| 2026-12-28 | `subagent-notes` | 读懂子代理：委派、上下文隔离与各家的分工策略 | 6 | f9864b9 |
| 2026-12-30 | `llm-call-notes` | 读懂 LLM 调用：一次大模型请求的 5 步，与各家 Agent 的改造 | 6 | 83f0195 |
| 2026-12-30 | `token-cache-notes` | 读懂 token 与缓存：大模型怎么计费，缓存怎么省钱 | 7 | 281bb5f |
| 2026-12-31 | `thinking-notes` | 读懂模型思考：大模型的「深度思考」到底在做什么 | 8 | 3182a86 |
