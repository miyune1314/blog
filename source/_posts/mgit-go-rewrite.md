---
title: mgit 用 Go 重写
date: 2026-12-26 13:57:00
categories: 工具
tags: [mgit, Go, GitHub, CLI]
index_img: /img/cover-mgit-go.webp
banner_img: /img/cover-mgit-go.webp
---

[mgit](https://github.com/zakonet/mgit) 第一版是 Python 写的，上一篇刚介绍过。能用，但用了一天就开始别扭：它本质上是个到处要跑的 CLI，Python 版却要求环境里有解释器，启动慢不说，文件传输还是串行的——clone 一个带 vendored 主题的仓库，几百个文件一个一个下，30.9 秒；push 改动多一点，46.2 秒。等待的时间比思考的时间还长。

于是当天就用 Go 重写了。不是换语言炫技，是这几个问题 Go 恰好都能解决。

## 只用标准库，一个静态二进制

重写时给自己定了一条规矩：零第三方依赖。mgit 干的事其实很窄——发 HTTP 请求、算 SHA-1、拼 JSON、读写文件——全在标准库里。`net/http`、`crypto/sha1`、`encoding/json` 就够了，`go.mod` 里一行 require 都没有。

好处是交叉编译白送。一条命令出四个平台的二进制：

```bash
GOOS=linux   GOARCH=amd64 go build
GOOS=linux   GOARCH=arm64 go build
GOOS=darwin  GOARCH=arm64 go build
GOOS=windows GOARCH=amd64 go build
```

v0.3.0 起每个 release 都附这四个平台的产物，下载下来 chmod 就能跑，不用装运行时。Python 版则保留在仓库的 `legacy/` 目录里，当参考实现。

## 兼容性：.mgit.json 一个字节都不改

重写最怕的是把已经在用的工作副本弄坏。mgit 的本地状态全在一个 `.mgit.json` 里：base commit 加每个文件的 blob SHA。Go 版直接复用了这个格式，字段、语义都不动，所以 Python 版 clone 下来的目录，Go 版接着就能 status、push，反过来也行。两个实现互为备份，这点让我改得很安心。

认证也照旧：有 `MGIT_TOKEN` 环境变量就用它；没有的话走凭据代理注入，token 不落盘、不打印，工具本身从头到尾都看不到明文。Go 版把这条链路原样复刻了一遍——这部分是最不能出错的，写的时候对着 Python 版逐行核对。

## 并发传输：8 路并行

速度的大头在这里。clone 和 push 都是大量小文件的独立请求，天然适合并行。Go 版用一个 8 路的 worker 池传 blob，channel 分发任务，任一失败就整体报错、不留半成品状态。

实测同一个仓库（就是这个博客，vendored 了整个 Stellar 主题）：

| 操作 | Python 版 | Go 版 |
| --- | --- | --- |
| clone | 30.9s | 6.9s |
| push | 46.2s | 9.2s |

差不多是 4.5 到 5 倍。没有到 8 倍也正常——建 tree、建 commit、更新 ref 这些步骤本身是串行的，API 延迟也摊不掉。但从「泡杯茶」变成「眨个眼」，够了。

## diff 是手写的 Myers

Python 版没有 diff 命令，改了什么只能靠 status 的文件名猜。Go 版加了 `mgit diff`，输出 unified diff。零依赖的规矩在这里咬人了：没有现成的 diff 库可用，只能自己实现 Myers 算法。

好在 Myers 的核心不长：沿着编辑图的对角线贪心推进，记录每一步的路径，最后回溯出增删序列。写的时候最容易错的是回溯时对角线编号的偏移，拿几个已知结果的小例子对拍了一遍才放心。文本文件走行级 diff，二进制和新增、删除的文件只列一行摘要，不刷屏。

## 顺手补的 PR 命令

重写顺带把 PR 流程补全了。之前只能开 PR，现在：

```bash
mgit pr list   owner/repo
mgit pr review owner/repo#12 --reviewer someone
mgit pr merge  owner/repo#12 --squash
```

加上原有的 clone / status / diff / branch / push / pull / log / create / issue / api，日常往 GitHub 落东西基本不用再写一次性脚本了——这正是 mgit 存在的理由。v0.4.0 就是这一批命令的版本。

## 一点体会

这次重写最省心的决定是「格式不变」。`.mgit.json` 不动，意味着重写和旧实现可以并存、可以互相对拍、随时能退回去。语言可以换，数据格式是承诺。

另外，零依赖在小工具上真的很香：没有供应链要操心，编译快，二进制小，几年后回来 `go build` 还能过。mgit 这种体量的工具，就该长这样。
