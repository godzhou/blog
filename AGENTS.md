# 项目说明

纯静态 Markdown 博客：Astro 6 + Markdown + Cloudflare Pages。

## 常用命令

```bash
npm run dev        # 本地预览（默认 4321 端口）
npm run build      # 构建到 dist/
npm run new        # 新建草稿
npm run publish    # 把草稿改成已发布
npm run status     # 查看草稿与已发布清单
```

## 约定

- 文章一律放 `content/posts/`，一个 `.md` 一篇，文件名即 URL（`/posts/<文件名>/`）。
- frontmatter 由 `src/content.config.ts` 的 schema 校验，字段不符会构建失败。
- `draft: true` 的文章不参与构建，也不会进 RSS / sitemap。
- 站点文案集中在 `src/consts.ts`，样式集中在 `src/styles/global.css`。
- 不引入 UI 框架和 CSS 框架，保持零运行时 JS（主题切换除外）。

## 环境

Node ≥ 22.12.0（Astro 6 的硬性要求）。
