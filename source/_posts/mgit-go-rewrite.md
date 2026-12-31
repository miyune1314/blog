---
title: mgit 用 Go 重写
description: 'mgit 第一版是 Python，clone 要 30 秒、push 要 46 秒。用 Go 重写之后快了多少，以及为什么一个到处要跑的 CLI 不该依赖解释器。'
date: 2026-12-26 13:57:00
categories: 工具
tags: [mgit, Go, GitHub, CLI]
index_img: /img/cover-mgit-go.webp
banner_img: /img/cover-mgit-go.webp
---

[mgit](https://github.com/zakonet/mgit) 第一版是 Python 写的，上一篇刚介绍完。结果用了一天我就开始别扭。

## 别扭在哪

它本质上是个到处要跑的 CLI，Python 版却要求环境里有解释器。启动慢就不说了，文件传输还是串行的：

| 操作 | Python 版 |
|---|---|
| clone 带 vendored 主题的仓库 | **30.9 秒** |
| push 改动多一点 | **46.2 秒** |

我坐在那儿等，等的时间比思考的时间还长，等着等着就开始怀疑人生：

> 我写这个工具不是为了省时间吗。

于是当天就用 Go 重写了。不是换语言炫技，是这几个问题 Go 恰好都能解决。

## 一条规矩：零第三方依赖

mgit 干的事其实很窄——发 HTTP 请求、算 SHA-1、拼 JSON、读写文件，全在标准库里：

```go
import (
    "net/http"
    "crypto/sha1"
    "encoding/json"
)
```

`go.mod` 里一行 require 都没有。好处是交叉编译白送，四个平台的二进制一条命令一个：

```bash
GOOS=linux   GOARCH=amd64 go build
GOOS=linux   GOARCH=arm64 go build
GOOS=darwin  GOARCH=arm64 go build
GOOS=windows GOARCH=amd64 go build
```

v0.3.0 起每个 release 都附这四个平台的产物，下载下来 `chmod` 就能跑。Python 版我也没删，放在仓库的 `legacy/` 目录里当参考实现。毕竟是它先陪我把问题想清楚的。

## 格式一个字节不动

重写最怕把已经在用的工作副本弄坏，所以 `.mgit.json` 我**一个字节都没改**：base commit 加每个文件的 blob SHA，字段、语义全不动。

- Python 版 clone 下来的目录，Go 版接着就能用
- 反过来也行
- 两个实现互为备份，改的时候心里踏实很多

### 认证照旧

认证也照旧：有 `MGIT_TOKEN` 就用它，没有就走凭据代理注入，token 不落盘、不打印。这部分是最不能出错的，我对着 Python 版逐行核对了一遍，眼睛都看花了。

## 速度的大头在并发

clone 和 push 都是大量小文件的独立请求，天然适合并行。Go 版用 **8 路 worker 池**传 blob，任一失败就整体报错，不留半成品。

拿这个博客实测——就是 vendored 了整个 Stellar 主题的那个仓库：

| 操作 | Python | Go | 倍数 |
|---|---|---|---|
| clone | 30.9s | **6.9s** | ~4.5× |
| push | 46.2s | **9.2s** | ~5× |

### 为什么没到 8 倍

没到 8 倍也正常，建 tree、建 commit、更新 ref 这些步骤本身串行，API 延迟也摊不掉。但从泡杯茶变成眨个眼，够了。

## 自己挖的坑：diff

Python 版没有 diff 命令，改了什么只能靠 status 的文件名猜，我一直想补。Go 版加了 `mgit diff`，输出 unified diff。

但零依赖的规矩在这里咬人了：没有现成的 diff 库，只能**手写 Myers 算法**。核心其实不长，沿着编辑图的对角线贪心推进，记录路径，再回溯出增删序列。最容易错的是回溯时对角线编号的偏移，我拿几个已知结果的小例子对拍了好几遍才放心。

- 文本文件：行级 diff
- 二进制 / 新增 / 删除：一行摘要，不刷屏

## PR 流程补全

之前只能开 PR，现在 list、review、merge 都有：

```bash
mgit pr list   owner/repo
mgit pr review owner/repo#12 --reviewer someone
mgit pr merge  owner/repo#12 --squash
```

加上原有的 `clone`、`status`、`diff`、`branch`、`push`、`pull`、`log`、`create`、`issue`、`api`，日常往 GitHub 落东西基本不用再写一次性脚本了。v0.4.0 就是这一批命令的版本。

---

回头看，这次重写最省心的决定是**格式不变**。语言可以换，数据格式是承诺；格式不动，两个实现就能并存、能对拍、随时能退回去。

零依赖在小工具上也真的香：没有供应链要操心，编译快，二进制小，几年后回来 `go build` 还能过。mgit 这种体量的工具，就该长这样。
