---
title: "这个博客是怎么搭的"
date: 2026-11-23T21:30:00+08:00
description: "技术选型、目录结构、写作流程，以及需要改的三处配置。"
tags: ["技术", "Astro"]
draft: false
---

这篇既是技术记录，也是这个站的使用说明。以后忘了怎么操作，回来看这篇就行。

## 技术栈

一句话：Astro + Markdown + 静态托管。没有数据库，没有后台，没有服务器。

| 层 | 选择 | 原因 |
| --- | --- | --- |
| 生成器 | Astro | 默认输出零 JS 的静态 HTML，内容集合自带 schema 校验 |
| 内容 | Markdown 文件 | 可以进 git，二十年后还能读，随时能搬走 |
| 样式 | 手写 CSS | 一共几百行，不值得为它引入框架 |
| 托管 | Cloudflare Pages | 免费额度够用，自带 HTTPS，push 即发布 |

选 Astro 而不是 Hugo，主要是那个 schema 校验：frontmatter 少字段、日期格式错、tags 写成字符串，构建时直接报错并告诉你是哪个文件。Hugo 遇到这些往往静默失败，渲染出一个空白页，很难查。

## 目录结构

```
content/posts/        文章，一个 md 一篇
src/content.config.ts frontmatter 的校验规则
src/consts.ts         站名、简介、导航
src/pages/            页面：首页、文章页、标签页、RSS、sitemap
src/styles/global.css 全部样式
scripts/blog.mjs      建稿与发布的命令
```

## 写作流程

### 1. 新建

```bash
npm run new
```

会依次问标题、文件名、标签、摘要，回车用默认值。如果标题是英文，文件名会自动从标题生成；中文标题则默认用当天日期，比如 `2026-11-25`。

也可以一行搞定：

```bash
npm run new -- "标题"、"文件名"、"标签1,标签2"
```

### 2. 写

新文章在 `content/posts/` 下，用任何编辑器打开就能写。开头的 frontmatter 长这样：

```yaml
---
title: "标题"
date: 2026-11-25T18:00:00+08:00
description: "可选，不写会自动从正文截取"
tags: ["标签"]
draft: true
---
```

`draft: true` 表示草稿，构建时会被完全跳过，不会出现在站点、RSS 或 sitemap 里。

### 3. 预览

```bash
npm run dev
```

打开 `http://localhost:4321`。改文件会自动刷新，不用重启。

### 4. 发布

```bash
npm run publish
```

列出所有草稿让你选，选完把 `draft` 改成 `false`。也可以直接指定：

```bash
npm run publish -- 2026-11-25
```

### 5. 上线

```bash
git add -A
git commit -m "post: 标题"
git push
```

Cloudflare Pages 检测到 push 就重新构建，一般一两分钟。

## 要改的三处配置

1. `src/consts.ts` —— 站名、简介、作者、导航
2. `astro.config.mjs` 里的 `site` —— 改成真实域名，RSS 和 sitemap 依赖它生成绝对地址
3. `public/robots.txt` —— 里面的 sitemap 地址

## 为什么先不装评论和统计

装了就要维护。等真的有读者了再说——评论可以用 Giscus（基于 GitHub Discussions，零后端），统计可以用 Cloudflare Web Analytics（无 cookie，免费）。两个都不花钱。

现在的目标只有一个：把东西写出来。
