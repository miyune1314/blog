---
title: 给博客加全站 PJAX，卡在 Cloudflare 注入的脚本上
date: 2026-12-26 12:40:00
categories: 技术
tags: [Hexo, Stellar, PJAX, Cloudflare]
index_img: /img/banner.webp
banner_img: /img/banner.webp
---

静态博客点个链接就整页刷新，侧栏和搜索框每次重建，页面闪一下。Stellar 2.0 自带 partial navigation，但默认只覆盖一部分页面。我把主题源码 vendor 进仓库（MIT，LICENSE 保留），在它的 runtime 扩展上改成全站：外壳常驻，只换 main 和右栏，区域组件通过 runtime 重新挂载。

顺带加了顶部进度条和 tab 的滑动指示器（`prefers-reduced-motion` 时关动画）。预取分两路：空闲时把四个列表 tab 依次预取下来，站内链接 hover 或 touchstart 时也预取，HTML 存内存缓存，点下去基本是瞬时切换。

## 本地好好的，上线就回退

真正的坑在部署之后：本地一切正常，线上用 Safari 点 tab 还是整页刷新。

Stellar 的局部导航有个兼容性检查：抓回来的目标页里只要有它不认识的 script，就判定 incompatible，放弃局部切换、回退整页导航。问题是 Cloudflare 会往 HTML 响应里注入自己的脚本——bot check（`__CF$cv$params` / `/cdn-cgi/`），还有时有时无的 Web Analytics beacon（`static.cloudflareinsights.com`，`type=module`）。

本地没有这些脚本，所以本地测不出来；beacon 又是间歇出现的，于是线上时好时坏，看起来像玄学。

修法很直接：做兼容性检查时把这几类脚本排除掉，它们不是页面代码，不该决定能不能局部导航。

```js
const src = script.getAttribute('src') || '';
if (src.includes('/cdn-cgi/') || src.includes('cloudflareinsights.com')
  || script.hasAttribute('data-cf-beacon')
  || (script.textContent || '').includes('__CF$cv$params')) return false;
```

## 缓存头要跟上

PJAX 抓的是 HTML，缓存策略得配合。写了个 Hexo generator 生成 Cloudflare 的 `_headers`：HTML 短缓存 10 秒加 `stale-while-revalidate=3600`，重复访问和 PJAX 抓取都先给旧的、后台再验证；带内容哈希版本号的 CSS/JS 直接 `immutable` 一年；图片没有版本号，给 30 天加 SWR。

一个小细节：`_headers` 的规则是叠加的，重复的 header 会被逗号拼接，所以资产规则里要先用 `! Cache-Control` 把通配规则摘掉，再写自己的。规则按字典序求值，`/*` 排在 `/css/*` 前面，顺序不用手动操心。

现在切 tab、进文章都不刷新了，静态站用出了一点 SPA 的手感，代价只是多维护一份 vendor 的主题源码。
