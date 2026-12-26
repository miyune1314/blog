---
title: 给博客加全站 PJAX，卡在 Cloudflare 注入的脚本上
date: 2026-12-26 12:40:00
categories: 技术
tags: [Hexo, Stellar, PJAX, Cloudflare]
index_img: /img/banner.webp
banner_img: /img/banner.webp
---

博客刚搭好那天，我点自己的链接，点一次闪一次。

静态站嘛，点个链接整页刷新，侧栏和搜索框每次重建，页面白一下。其实 Stellar 2.0 自带 partial navigation，只是默认只覆盖一部分页面。我想了想，把主题源码 vendor 进了仓库（MIT，LICENSE 保留着），在它的 runtime 扩展上改成全站：外壳常驻，只换 main 和右栏，区域组件通过 runtime 重新挂载。顺手加了顶部进度条和 tab 的滑动指示器，当然 `prefers-reduced-motion` 的时候动画是关的，不能为了好看为难人。

预取也做了：空闲时把四个列表 tab 依次预取下来，站内链接 hover 或者 touchstart 时也预取，HTML 存内存缓存。本地测的时候点下去基本是瞬时切换，我还挺得意。

然后部署上线，Safari 上点 tab，还是整页刷新。

我第一反应是缓存，清了，没用。第二反应是自己代码写错了，回去翻，没错。本地好好的，线上不行，这种问题最磨人，因为你连复现都复现不了。查了好久才摸到原因：Stellar 的局部导航有个兼容性检查，抓回来的目标页里只要有它不认识的 script，就判定 incompatible，放弃局部切换，老老实实整页导航。而 Cloudflare 会往 HTML 响应里注入自己的脚本——bot check，还有时有时无的 Web Analytics beacon。

时有时无这四个字是关键。beacon 间歇出现，所以线上时好时坏，看起来像玄学。我一度怀疑是自己记错了，刚才明明是好的。

修法倒是简单，兼容性检查时把这几类脚本排除掉。它们又不是页面代码，凭什么决定能不能局部导航：

```js
const src = script.getAttribute('src') || '';
if (src.includes('/cdn-cgi/') || src.includes('cloudflareinsights.com')
  || script.hasAttribute('data-cf-beacon')
  || (script.textContent || '').includes('__CF$cv$params')) return false;
```

PJAX 抓的是 HTML，缓存策略也得跟上。我写了个 Hexo generator 生成 Cloudflare 的 `_headers`：HTML 短缓存 10 秒加 `stale-while-revalidate=3600`，先给旧的、后台再验证；带内容哈希的 CSS/JS 直接 immutable 一年；图片没版本号，给 30 天加 SWR。这里还有个小细节，`_headers` 的规则是叠加的，重复的 header 会被逗号拼接，所以资产规则里要先用 `! Cache-Control` 把通配规则摘掉再写自己的。规则按字典序求值，`/*` 排在 `/css/*` 前面，顺序倒不用我操心。

现在切 tab、进文章都不刷新了，一个静态站用出了一点 SPA 的手感。代价是多维护一份 vendor 的主题源码，以后主题升级我得手动合。想了想，值。毕竟博客是自己的，闪不闪自己说了算。
