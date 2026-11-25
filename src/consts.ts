/** 站点信息：改这里就能换站名、简介和导航文案。 */
export const SITE = {
  title: '我的博客',
  description: '记录一些想法、笔记和折腾过程。',
  author: '站长',
  lang: 'zh-CN',
};

/** 顶部导航。after 里可以加新页面，例如 { href: '/archive', label: '归档' } */
export const NAV = [
  { href: '/', label: '首页' },
  { href: '/tags', label: '标签' },
  { href: '/about', label: '关于' },
];
