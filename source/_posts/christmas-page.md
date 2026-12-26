---
title: 圣诞页迭代记录
date: 2026-12-26 11:40:00
categories: 项目
tags: [Three.js, Cloudflare, 圣诞]
index_img: /img/cover-christmas.jpg
banner_img: /img/cover-christmas.jpg
---

[christmas.zatursure.com](https://christmas.zatursure.com) 是一个公开的圣诞主题网页：冬夜房间、3D 圣诞树、飘雪、壁炉、留言板，部署在 Cloudflare Workers，推 main 走 Workers Builds 自动部署。

## 从 2D 到 3D

第一版是纯 CSS/SVG：紫蓝渐变、玻璃拟态卡片、emoji 按钮，模板味太重，推翻。第二版墨绿冬夜加衬线字体，树是分层枝条的 2D 画法，轮廓还是简。最终版上了 Three.js 真 3D：几千张针叶卡片堆树身，9 层扇贝形轮廓，枝条轮生下垂，彩灯带光晕，装饰球垂挂在枝面下方，相机可轨道旋转。

设计原则一条：公开页面写给所有访客，文案通用，不针对具体某个人；页脚一行署名。

## 音乐

坂本龙一的《Merry Christmas Mr. Lawrence》，WebAudio 现场合成，无外部音频文件：降 B 小调，左手分解和弦，16 小节一轮，带混响。

## 性能

彩灯光晕一开始是 85 个 Sprite，85 个 draw call，压成一个 Points 着色器之后全在 GPU 算。飘雪从每帧 CPU 更新 1800 个粒子改成 GPU 循环。动态分辨率每 2.5 秒测一次帧率，低于 42 就降像素比，流畅了再升回来。手机上关阴影、降针叶密度。

## 留言板

参考 Decor My Tree 那类站：留言不做成评论区，而是挂到树上。提交一张纸条，树上长出一颗金球，点它看留言。存储用 Cloudflare D1——先试了 KV，最终一致导致刚发的留言读不到，换 D1 立刻正常。限制：名字 20 字、留言 140 字、禁链接、同 IP 30 秒一条，IP 只存加盐哈希。

## 移动端

两个真机问题：双击会放大页面（iOS 忽略 viewport 的 user-scalable，要拦 gesturestart 事件，输入框字号 16px 防聚焦缩放）；底栏按钮文字竖排（flex 挤压加没写 nowrap）。底栏最终换成 SVG 图标按钮，56×56 触控区。

左上角日期按访客本地时间动态显示，分享卡片有 1200×630 的 OG 图。
