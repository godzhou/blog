import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * 这里定义 frontmatter 的"护栏"。
 * 字段写错、日期格式不对、tags 写成字符串，构建时会直接报错并指出文件名，
 * 而不是静默渲染出一个空白页。
 */
const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/posts' }),
  schema: z.object({
    title: z.string().max(120),
    description: z.string().max(200).optional(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { posts };
