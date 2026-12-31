---
title: mgit 两天发了七个版本：给 agent 用的 CLI 长什么样
description: 'mgit 两天从 v0.5.0 发到 v0.11.0。发现它的主要用户是编码 agent 而不是人之后，我把输出改成了确定、可解析、报错能定位的样子。'
date: 2026-12-27 21:30:00
categories: 工具
tags: [mgit, CLI, JSON, 插件]
index_img: /img/cover-mgit-go.webp
banner_img: /img/cover-mgit-go.webp
---

上一篇写 mgit 用 Go 重写的时候，它还是个「能 clone、能 push、能开 PR」的小工具。两天过去，版本号从 v0.5.0 一路跳到 v0.11.0。

不是我勤快，是用着用着发现：**这个工具的主要用户根本不是人。**

日常真正敲 `mgit` 的，是各种编码 agent 和脚本。它们不看彩色输出，不领情「✓ Done!」这种话，它们要的是确定的、可解析的、错了能知道错在哪的东西。于是这两天的版本，基本都在回答一个问题：给 agent 用的 CLI 应该长什么样。

## 先把输出变成契约

v0.8.0 给每个命令加了 `--json`。规矩只有三条，但条条是硬的：

- stdout 上**恰好一个** JSON 对象，不多不少
- 出错时 JSON 走 stderr，格式固定是 `{"error": "..."}`，退出码非零
- 人类可读的那套输出一个字不动，不带 `--json` 时照旧

```bash
$ mgit status --json
{"clean":false,"modified":["source/_posts/mgit-agent-cli.md"],"added":[],"deleted":[],"base_sha":"fbc7f28..."}
```

听起来 trivial，做起来全是边角：有的命令以前往 stdout 打进度，有的把警告混在结果里，还有的成功了也要多说一句。agent 解析的时候可不会跟你商量——多一行，它就多一次猜测，猜错一次，后面全歪。

顺带一提，`--json` 可以写进配置文件当默认值，再用 `--no-json` 临时关掉。配置文件在 `~/.config/mgit/config.json`，作者名、默认分支、忽略规则都能放那儿，环境变量和命令行参数优先级更高。

### 一个诚实的坑：它不读 .gitignore

mgit 至今不读 `.gitignore`。生成目录（比如这个博客的 `public/`）得靠内置忽略表加配置里的 `ignore_dirs` / `ignore_files` 排除。

为什么不读？因为 mgit 的工作副本没有 `.git`，`.gitignore` 的语义（嵌套、取反、目录限定）要做对并不便宜，做个半成品比不做更危险——**静默漏推文件**是这类工具最不能犯的错。所以宁可让忽略规则显式写在配置里，白纸黑字。哪天真做了，也得是完整语义。

## pull 不再全量对账

v0.7.0 之前，`pull` 是把远端整棵树拉下来和本地 `.mgit.json` 逐个比 SHA。仓库小的时候无所谓，博客这种 vendored 了整个主题的仓库，每次 pull 都要把几百个文件的清单过一遍。

现在先走 GitHub 的 Compare API：告诉它我的 base commit，它直接返回「这之后变了什么」。改了的下载，删了的删掉，纯改名的本地挪一下连下载都省了。

但 Compare 有它说不清的情况——新增文件、历史分叉、变更集太大。说不清的时候不猜，**回落到全量对账**，还是只下载变了的 blob。快路径负责常见情况，慢路径负责正确性，这个分工在小工具里特别划算。

## 补全和插件：一个给人，一个给未来

v0.10.0 是「长大」的一版，加了两样看起来不搭的东西。

**Shell 补全**是给人的。bash、zsh、fish、PowerShell 四份脚本，全部从同一份命令注册表生成，是静态词表，补全时不回调 mgit 本身。命令加了新子命令，补全自动跟上，不会出现文档和实现各说各话。

**插件**是给未来的。学 git 的老办法：`mgit foo` 如果不是内置命令，就去 `$MGIT_PLUGIN_DIR`（默认 `~/.config/mgit/plugins`）和 `$PATH` 里找一个叫 `mgit-foo` 的可执行文件，参数原样透传，退出码原样返回。插件能从环境变量里看到 `MGIT_VERSION`、`MGIT_PLUGIN=1`，带了 `--json` 时还有 `MGIT_JSON=1`。

有一条底线：**内置命令永远优先，插件不许遮蔽。**不然哪天 PATH 里冒出一个 `mgit-push`，你 push 的就不知道是什么了。`mgit plugin list` 可以看当前发现了哪些插件，出了事好排查。

同一版还补齐了 GitHub 的只读面：`whoami`、`repo view`、`pr view/comment/close`、`issue view/comment/close/reopen`、`release list`、`actions list`、`tag list`，全都支持 `--json`。agent 查状态不用再去啃网页了。

## 把说明书写给 agent 看

v0.8.0 还带了一样东西：仓库里 `skills/mgit/SKILL.md`，一份写给编码 agent 的说明书——命令、JSON 形状、配置、已知坑，全在里面。

这事我想了挺久。以前工具的文档是写给人看的，agent 来用，要么靠 `--help` 猜，要么靠试错。现在既然主要用户是 agent，那就正经给它一份文档，让它第一次用就不用重新发现这个 CLI。`--json` 是机器可读的输出，SKILL.md 是机器可读的说明书，两件事其实是一件事。

## 最后是收拾屋子

v0.11.0 没加任何功能，只做了一件事：把代码搬成正经的 Go 包结构。仓库根目录不再有 `.go` 文件，入口在 `cmd/mgit`，逻辑全在 `internal/mgit`。

代价是安装路径变了：

```bash
go install github.com/zakonet/mgit/cmd/mgit@latest
```

release 二进制不受影响。为什么值得为这种事发一个版本？因为根目录摊着一堆 `.go` 文件的仓库，看着就像个随时会散架的脚本集合。工具要被别人（和别的 agent）长期依赖，先得长得像个正经项目。v0.9.0 补的 CONTRIBUTING、SECURITY、issue 模板、CI 里的 gofmt 和 `-race` 测试，也是同一个道理。

---

回头看这两天，功能清单拉得很长，但主线其实只有一条：**承认你的用户是谁，然后为它设计。**

mgit 的用户一半是 agent。于是输出要成契约，说明书要机器可读，错误要结构化，快路径说不清就回落慢路径，一点不许猜。这些规矩对人也全是好事——人同样讨厌猜工具在干什么。

下一篇再写 mgit 就得等它真干出点新事了。两天七个版本，这种事干多了伤身，也伤读者。
