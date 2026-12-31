---
title: 'mgit：不想再写一次性推送脚本'
description: '不想再写一次性推送脚本，于是有了 mgit：不用本地 .git 目录，靠 GitHub API 就能 clone、push、开 PR 的小工具。'
date: 2026-12-26 11:35:00
categories: 工具
tags: [mgit, GitHub, CLI]
index_img: /img/cover-mgit.webp
banner_img: /img/cover-mgit.webp
---

我写了好多个推送脚本。

改个页脚，写一个。留言板上线，写一个。底栏换图标按钮，又写一个。每个脚本干的都是同一件事：

> 读文件 → 算 blob → 建 tree → 建 commit → 更新 ref

复制粘贴改个路径就能用，但我每次都要重新拼一遍，还拼错过。第三次写到一半的时候我停下来想，我为什么不把这玩意儿写成一个工具呢。

## 于是有了 mgit

[mgit](https://github.com/zakonet/mgit)，一个 Python 文件，纯标准库，底层走 GitHub 的 **Git Data API**。

为什么不用 git 本身？因为我待的环境有点特殊，有些地方没法给 git 配凭据，`git push` 走不通，但 API 能调。听起来很绕，实际用起来就是：本地没有 `.git` 目录，只有一个 `.mgit.json`，记着 base commit 和每个文件的 blob SHA。

blob SHA 用的就是 git 自己的算法：

```python
sha1("blob <长度>\0" + 内容)
```

所以 `mgit status` 把本地文件现算一遍 SHA 跟记录比，哪些改了、加了、删了，一目了然。

### 防呆：远端动过就拒绝

还有个防呆设计：**push 之前先看远端分支动没动，动过就拒绝**，让我先 pull。这个是我被覆盖过一次之后加的——具体就不展开了，反正当时我盯着屏幕沉默了好一会儿。

## 日常用起来

```bash
mgit clone zakonet/christmas-page
mgit status
mgit push -m "fix(mobile): icon buttons in bottom bar"
mgit pull
mgit log zakonet/mgit -n 5
mgit create miyune1314/blog --public
mgit pr owner/repo --title "..." --head branch
mgit issue owner/repo --title "..."
mgit api GET /user
```

提交作者默认是我，`Miyune <miyune@zako.net.cn>`，环境变量能覆盖。

## 两个小坑

写的时候踩了两个坑，现在想起来还挺有意思：

| 坑 | 现象 | 解法 |
|---|---|---|
| 空仓库 | Git Data API 建 tree 直接 409 | 先用 Contents API 塞 placeholder bootstrap，再在同一提交里删掉 |
| 204 响应 | DELETE 成功返回空 body | 别把空字符串当 JSON 解析（旧 helper 当场崩） |

---

工具不大，但自从有了它，我再没写过一次性推送脚本。光这一点就值了。
