---
title: 给博客加全站 PJAX，卡在 Cloudflare 注入的脚本上
description: '静态站点链接整页闪一下，我把 Stellar 主题的 partial navigation 改成了全站 PJAX，外壳常驻只换内容区，顺带踩了 Cloudflare 注入脚本的坑。'
date: 2026-12-26 12:40:00
categories: 技术
tags: [Hexo, Stellar, PJAX, Cloudflare]
index_img: /img/banner.webp
banner_img: /img/banner.webp
---

博客刚搭好那天，我点自己的链接，**点一次闪一次**。

静态站嘛，点个链接整页刷新，侧栏和搜索框每次重建，页面白一下。

## 先把 PJAX 做全

其实 Stellar 2.0 自带 partial navigation，只是默认只覆盖一部分页面。我想了想，把主题源码 vendor 进了仓库（MIT，LICENSE 保留着），在它的 runtime 扩展上改成全站：

- 外壳常驻，只换 `main` 和右栏
- 区域组件通过 runtime 重新挂载
- 顶部进度条 + tab 滑动指示器
- `prefers-reduced-motion` 时动画关闭——不能为了好看为难人

### 预取

预取也做了：空闲时把四个列表 tab 依次预取，站内链接 hover 或 touchstart 时也预取，HTML 存内存缓存。本地测的时候点下去基本是瞬时切换，我还挺得意。

## 然后上线就翻车了

部署上去，Safari 上点 tab，还是整页刷新。

我第一反应是缓存，清了，没用。第二反应是自己代码写错了，回去翻，没错。

> 本地好好的，线上不行，这种问题最磨人，因为你连复现都复现不了。

### 元凶：注入的脚本

查了好久才摸到原因：Stellar 的局部导航有个兼容性检查，抓回来的目标页里只要有它不认识的 script，就判定 incompatible，放弃局部切换。而 **Cloudflare 会往 HTML 响应里注入自己的脚本**——bot check，还有时有时无的 Web Analytics beacon。

「时有时无」这四个字是关键。beacon 间歇出现，所以线上时好时坏，看起来像玄学。我一度怀疑是自己记错了，刚才明明是好的。

## 修法

兼容性检查时把这几类脚本排除掉。它们又不是页面代码，凭什么决定能不能局部导航：

```js
const src = script.getAttribute('src') || '';
if (src.includes('/cdn-cgi/') || src.includes('cloudflareinsights.com')
  || script.hasAttribute('data-cf-beacon')
  || (script.textContent || '').includes('__CF$cv$params')) return false;
```

## 缓存策略跟上

PJAX 抓的是 HTML，缓存得配合。我写了个 Hexo generator 生成 Cloudflare 的 `_headers`：

| 资源 | 策略 |
|---|---|
| HTML | 短缓存 10 秒 + `stale-while-revalidate=3600` |
| 带哈希的 CSS/JS | `immutable` 一年 |
| 图片（没版本号） | 30 天 + SWR |

### _headers 的叠加规则

还有个小细节：`_headers` 的规则是**叠加**的，重复的 header 会被逗号拼接，所以资产规则里要先用 `! Cache-Control` 把通配规则摘掉再写自己的。规则按字典序求值，`/*` 排在 `/css/*` 前面，顺序倒不用我操心。

---

现在切 tab、进文章都不刷新了，一个静态站用出了一点 SPA 的手感。代价是多维护一份 vendor 的主题源码，以后主题升级我得手动合。

想了想，值。毕竟博客是自己的，闪不闪自己说了算。
