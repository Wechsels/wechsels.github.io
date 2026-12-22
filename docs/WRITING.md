# 写作指南

本站为 Wechsels 个人网站（署名 He Yurui），中文为主站，英文位于 `/en/`。文章使用 Astro 内容集合与原生 Markdown，无需后端。

## 1. 双语文件与路径

同一篇文章必须建两个同名文件，`slug` 只用小写字母、数字和连字符：

- 中文：`src/content/entries/zh/{slug}.md`，正式地址 `/blog/{slug}/` 或 `/garden/{slug}/`
- 英文：`src/content/entries/en/{slug}.md`，正式地址 `/en/blog/{slug}/` 或 `/en/garden/{slug}/`

`slug` 取自文件名（不含 `.md`），中英文必须一致。两版的 `kind`、`date`、`cover` 建议保持一致，`draft` 状态发布前同步改为 `false`。

## 2. YAML Frontmatter

字段由 `src/content.config.ts` 校验：

```yaml
---
title: 文章标题
description: 一两句话摘要，会出现在列表、搜索结果和页面描述中。
date: 2026-12-22
kind: blog          # 只能是 blog 或 garden
category: 研究笔记
tags:
  - VASP
  - 晶体结构
cover: ridge        # 必填；仅允许小写字母、数字、连字符（^[a-z0-9-]+$），不带路径和扩展名
links:
  - reading-a-crystal
featured: false     # 可选，默认 false
draft: false        # 可选，默认 false；true 时不在正式列表和构建产物中显示
---
```

英文版字段结构相同，`title`、`description`、`category`、`tags` 写英文。

## 3. 内链、`links` 与反向链接

- `links` 填目标文章的 `slug`（纯文件名，不带语言、路径或 `.md`），声明本篇指向哪些文章。
- `links` 中的目标必须是**同语言**已存在且非草稿（`draft: false`）的条目，不能指向自身；生产构建会检查并报错。开发模式（`npm run dev`）放宽此检查，方便先写草稿。
- 反向链接无需手动填写。阅读页会自动汇总：
  - 其他同语言文章 `links` 中指向本篇 `slug` 的条目；
  - 正文里出现 `/blog/{slug}/` 或 `/garden/{slug}/` 路径的链接；
  - 正文里以 `[[{slug}` 开头的 wiki 式引用文本。
- 正文跨篇引用建议直接写标准 Markdown 链接，中文写 `[阅读记录](/garden/reading-log/)`，英文写 `[Reading log](/en/garden/reading-log/)`。正文的 `[[slug]]` 不会自动渲染成链接，需稳定跳转时请用标准链接或 `links`。

## 4. 公式与 Mermaid 图

数学公式由 `remark-math` + `rehype-katex` 渲染为 KaTeX：

行内公式用 `$...$`，例如晶格矩阵 $\mathbf{H}$；独立公式把 `$$` 单独成行：

```markdown
笛卡尔坐标与分数坐标满足 $\mathbf{r} = \mathbf{H}\mathbf{f}$。

$$
\mathbf{d}_{ij} = \mathbf{H}(\mathbf{f}_j - \mathbf{f}_i + \mathbf{n})
$$
```

流程图、结构关系图使用 `mermaid` 代码块，构建时会预渲染为内联 SVG，读者无需开启客户端 JS：

````markdown
```mermaid
flowchart LR
    A[输入结构] --> B{检查收敛}
    B -- 是 --> C[记录能量]
    B -- 否 --> A
```
````

- 中英文版本分别翻译节点文字，保持逻辑一致。
- 构建使用 `securityLevel: 'strict'`，不要写 `<script>`、`click` 回调或依赖内联 HTML 的标签。

## 5. 图片规范

frontmatter 的 `cover: {name}` 同时关联封面图和社交分享图，新增封面时需备齐以下三个文件：

| 用途 | 路径 | 要求 |
| --- | --- | --- |
| 封面大图 | `public/images/{name}.webp` | WebP，组件按 `1672×941` 输出，建议按此尺寸与比例导出 |
| 封面小图 | `public/images/{name}-sm.webp` | WebP，移动端 `srcset` 使用（`720w`），与大图同构图、同比例，宽约 `720` px |
| 社交分享图 | `public/images/social/{name}.jpg` | JPG，用于 `og:image` 等分享卡片，建议 `1200×630` |

正文插图放在 `public/images/` 下，用标准 Markdown 引入，务必写有意义的 alt 文本：

```markdown
![图 1：不同掺杂构型的能量对比](/images/my-figure.webp)
```

注意：封面组件的 `alt` 为空（装饰图），正文信息图不要依赖封面传达关键内容；压缩图片体积，避免直接把数 MB 的原图放进 `public/`。

## 6. 提交前检查

在仓库根目录（Node.js `>=22.23.4`）运行：

```powershell
npm test
```

`npm test` 依次执行 `npm run check`（Astro/TypeScript 检查）、`npm run build`（全站静态构建）和 `npm run verify`（校验 `dist/` 中的链接、页面结构等）。全部通过后再提交。本地快速预览用 `npm run dev`。
