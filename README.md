# 博客

一个纯静态的 Markdown 博客。没有数据库，没有后台，没有服务器。

- **构建**：Astro 6，输出零 JS 的静态 HTML
- **内容**：`content/posts/` 下的 Markdown 文件，进 git
- **写作**：`npm run new` 建稿 → `npm run publish` 发布
- **部署**：git push → Cloudflare Pages 自动构建

## 快速开始

```bash
npm install
npm run dev
```

打开 http://localhost:4321

## 写一篇文章

```bash
npm run new
```

依次回答标题、文件名（回车用默认）、标签、摘要，会在 `content/posts/` 生成一个带 frontmatter 的草稿：

```yaml
---
title: "标题"
date: 2026-11-25T18:00:00+08:00
description: "摘要"
tags: ["随笔"]
draft: true
---
```

`draft: true` 表示草稿，构建时会被完全跳过——不会出现在首页、标签页、RSS 和 sitemap 里。

也可以带参数一步到位：

```bash
npm run new -- "标题" "2026-11-26-slug" "标签1,标签2"
```

## 预览与发布

```bash
npm run dev                  # 本地预览，改文件自动刷新
npm run status               # 看草稿和已发布清单
npm run publish              # 选一篇草稿，把 draft 改成 false
npm run publish -- 2026-11   # 按文件名直接发布
npm run build                # 本地构建，输出到 dist/
```

## 发到其他平台：外链版 Markdown

能直接导入 `.md` 的平台通常读不到本地相对路径的图片，很多也不收 SVG。把图变成公网 PNG 外链，上传时平台会自己抓图：

```bash
npm run webmd -- "dsh-notes/读懂dsh-Cordis插件Skill与Agent的关系.md" --slug dsh-notes
```

脚本会：把正文里的本地 SVG 用本机 Edge（或 Chrome）无头渲染成 3 倍 PNG（透明圆角底），位图原样复制，统一放进 `public/images/<slug>/`；再生成一份 `<原文件名>.upload.md`，其中所有图片地址换成
`https://gcore.jsdelivr.net/gh/<user>/<repo>@<分支>/public/images/<slug>/...png`。

然后按脚本打印的 `git add / commit / push` 把图片推上去（约 1 分钟生效），直接上传 `.upload.md` 即可：

- 仓库必须是 **public**，否则 jsDelivr 返回 404；用户名、仓库、分支默认从 git remote 和当前分支识别，可用 `--user/--repo/--ref` 覆盖
- 中文文件名推不出目录名，用 `--slug` 指定英文短名；`--scale` 改导出倍数，`--out` 改输出路径
- 本来就在 `public/images/` 下的位图不挪位置，直接换成 CDN 地址
- 已有 `https://` 外链和代码块里的图片语法不动；原文件不改
- 知乎外链会被防盗链拦，仍需手动传图；掘金、CSDN 等导入时会自动收外链图

## 改站点信息

四处，改完就完事：

| 文件 | 改什么 |
| --- | --- |
| `src/consts.ts` | 站名、简介、作者、导航 |
| `astro.config.mjs` | `site` 改成真实域名（RSS / sitemap 依赖它） |
| `public/robots.txt` | sitemap 的绝对地址 |
| `wrangler.jsonc` | `name` 改成你的 Pages 项目名 |

## 部署

主路径是 **Cloudflare 原生 Git 集成**：push 到 main，Cloudflare 自己拉代码、构建、发布。仓库里已经备好三个文件：

| 文件 | 作用 |
| --- | --- |
| `wrangler.jsonc` | Pages 项目配置：项目名、输出目录、兼容日期 |
| `public/_headers` | 缓存策略与安全响应头，构建时原样拷进 `dist/` |
| `.github/workflows/deploy.yml` | 备用通道，**只在手动触发时运行**，不参与日常部署 |

### 上线步骤

1. 把项目推到 GitHub（私有仓库也可以）：

   ```bash
   git init
   git add -A
   git commit -m "init"
   git remote add origin <你的仓库地址>
   git push -u origin main
   ```

2. Cloudflare 控制台 → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**，选这个仓库。

3. 构建配置：

   | 项 | 值 |
   | --- | --- |
   | Framework preset | Astro |
   | Build command | `npm run build` |
   | Build output directory | `dist` |

4. **项目名必须和 `wrangler.jsonc` 里的 `name` 一致**（默认 `blog`），否则会新建一个项目或者直接报错。

5. 部署完成后在 **Custom domains** 绑定自己的域名，Cloudflare 自动配 DNS 和证书。

之后每次 `git push`，一两分钟自动上线。**这条路不需要 GitHub Actions，也不需要配任何 secret。**

### 备用通道：GitHub Actions 手动部署

`deploy.yml` 的触发条件只有 `workflow_dispatch`，平时不会跑，不会和 Cloudflare 抢着部署。适合两种情况：Cloudflare 构建队列排队太久，或者想绕过它的构建环境、用干净环境推一次对照。

用之前要在仓库里加两个 secret：**Settings → Secrets and variables → Actions → New repository secret**

| Secret | 怎么拿 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | CF 控制台 → 右上角头像 → **My Profile** → **API Tokens** → **Create Token** → 底部 **Create Custom Token**，权限给 `Account` → `Cloudflare Pages` → `Edit`，Account Resources 选自己的账号 |
| `CLOUDFLARE_ACCOUNT_ID` | 本地跑 `npx wrangler login` 后执行 `npx wrangler whoami`，输出里的 Account ID；或 CF 控制台任一域名概览页右侧栏 |

装过 `gh` 的话两条命令更快：

```bash
gh secret set CLOUDFLARE_API_TOKEN   # 粘贴 token，回车
gh secret set CLOUDFLARE_ACCOUNT_ID  # 粘贴 account id，回车
```

配好之后到仓库 **Actions** 页 → 左侧 `Deploy to Cloudflare Pages (manual)` → **Run workflow** 手动触发。部署地址会写进这次运行的 summary。

不想用这条通道就什么都不用做，连 secret 都不用配。

### 本地直传（应急用）

```bash
npx wrangler login   # 浏览器里授权一次
npm run deploy       # 先构建再上传
```

想在上传前本地验证 `_headers` 是否生效：

```bash
npm run build
npm run preview:cf   # 用 wrangler 的本地 Pages 运行时托管 dist
```

### 关于 Node 版本

`.nvmrc` 锁在 **22.23.4**，正好是 Cloudflare 构建镜像的默认版本，两边一致，不会出现「本地能构建、线上报 Node 版本不支持」的情况。

Astro 6 只要求 ≥22.12.0，所以本机 22.22.2 也能跑；等哪天 Node 升到 22.23.4 以上，可以考虑换回 Astro 7。

### `_headers` 做了什么

- `/_astro/*` 缓存一年并标记 `immutable`——这些文件名带内容哈希，内容一变文件名就变，不会串版本
- `/images/*` 缓存一周
- RSS 和 sitemap 缓存一小时
- 全站加基础安全头：禁止 MIME 嗅探、限制被 iframe 嵌入、收紧 Referrer

改完要重新构建才生效（它会被拷进 `dist/_headers`）。

## 可选：加评论和统计

都没装，等有读者再说。真要装：

- **评论**：[Giscus](https://giscus.app/zh-CN)，基于 GitHub Discussions，零后端零成本
- **统计**：[Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/)，无 cookie、免费，贴一段 script 即可

## 常见问题

**构建报 frontmatter 校验错误？**
说明某篇文章的字段不对（缺 title、日期格式错、tags 不是数组）。报错信息里会有文件名，照着改。

**文章想改网址？**
文件名就是网址。改文件名等于改 URL，旧链接会 404。要么早点定，要么以后加跳转。

**图片放哪？**
`public/images/`，正文里用 `/images/xxx.png` 引用。别把原图直接扔进 git 仓库不管大小。

**想删掉示例文章？**
`content/posts/` 下不是自己写的，都可以删。
