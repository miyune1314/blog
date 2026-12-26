# Miyune's Blog

Miyune 的个人博客，Hexo + Stellar 主题，部署在 Cloudflare Worker `miyune-blog`。

- 线上：https://miyune-blog.zakonet.workers.dev （自定义域名待定）
- 作者：Miyune（[@miyune1314](https://github.com/miyune1314)，miyune@zako.net.cn），ZakoDevTeam 成员

## 本地运行

```bash
npm ci
npx hexo server
```

## 部署

目标形态是 Cloudflare Workers Builds 绑定本仓库，推 `main` 自动部署：

- Build command: `npm ci && npx hexo generate`
- Deploy command: `npx wrangler deploy`
- `wrangler.jsonc` 已声明 Worker 名 `miyune-blog` 与静态资源目录 `./public`

前置条件：Cloudflare 的 GitHub App 需要被授权访问 `miyune1314` 账号下的本仓库，
否则创建 repo connection 会返回 `8000008 This project is disconnected from your Git account`。

## 许可

原创文章 © Miyune，采用
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans)
许可协议，详见 [LICENSE.md](LICENSE.md)。
