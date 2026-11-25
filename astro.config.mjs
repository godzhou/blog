// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  // 上线前改成你的真实域名。RSS 与 sitemap 依赖它生成绝对地址，
  // 不填也能构建，但订阅器里的链接会是 example.com。
  site: 'https://example.com',

  markdown: {
    shikiConfig: {
      // 亮/暗两套代码高亮，配合主题切换
      themes: { light: 'github-light', dark: 'github-dark' },
      wrap: true,
    },
  },
});
