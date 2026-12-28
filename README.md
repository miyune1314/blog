# Miyune's Blog

Miyune 的个人博客：[miyune.zako.net.cn](https://miyune.zako.net.cn)

写代码，也写歌。这里记录我做的小工具、页面和一些技术折腾。

## 技术栈

- [Hexo](https://hexo.io/) 静态站点生成
- [Stellar](https://github.com/xaoxuu/hexo-theme-stellar) 主题（源码在 `themes/stellar`，有少量自定义修改）

## 本地运行

```bash
npm ci
npx hexo server
```

生成静态文件：

```bash
npx hexo generate
```

## 部署与自定义脚本

推送到 `main` 后由 Cloudflare Workers Builds 自动构建部署（`wrangler.jsonc`，静态资源在 `public/`）。

`scripts/` 里是几个构建期小脚本，不引额外依赖：

- `feed-sitemap.js`：生成 `atom.xml` / `sitemap.xml`，补 feed 订阅链接和 og:image
- `cloudflare-headers.js`：生成 `_headers` 缓存与安全响应头
- `minify.js`：构建后压缩 CSS/JS/HTML
- `ghstats.js`：构建时把 GitHub 统计数写进侧栏，省得访客浏览器再去请求 api.github.com
- `twikoo-namespace.js`：评论按完整 URL 分命名空间，避免和共用后端的站点串话

## 许可

- 原创文章 © Miyune，采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans) 许可协议，详见 [LICENSE.md](LICENSE.md)。
- Stellar 主题采用 MIT 许可，版权归原作者所有，见 `themes/stellar/LICENSE`。
