---
title: "在纯文本里留下可以回访的连接"
description: "用普通 Markdown、稳定 slug 与少量显式关系维护笔记，让链接帮助理解，而不是把思考锁进某款软件。"
date: 2026-09-27
kind: blog
category: "笔记方法"
tags: ["Markdown", "纯文本", "知识管理", "可链接笔记"]
cover: "pine"
links: ["preview-first", "reading-log"]
featured: true
---

纯文本笔记最吸引人的地方，是它很少承诺什么。一个 `.md` 文件不需要专用数据库才能打开，十年后也未必依赖今天的编辑器。但“能打开”不等于“能找回”，更不等于“能看懂当时的思路”。要让笔记经得起回访，重点不在囤积多少条目，而在命名、链接和边界是否清楚。

## 文件名先承担一半索引工作

与其让标题承担检索和定位的全部任务，不如给每篇笔记一个稳定、可读的 slug。标题可以修改措辞，slug 尽量不动。中文笔记用简短英文词组命名文件，正文里保留自然的中文标题，跨语言对应也会轻松许多。

本站笔记的 frontmatter 同时记录元数据与显式关系。`links` 写成同语言文章的 slug 数组，而不是难以维护的完整 URL。

```yaml
---
title: "在纯文本里留下可以回访的连接"
kind: blog
tags: ["Markdown", "知识管理"]
links: ["preview-first", "reading-log"]
---
```

slug 只表达这篇笔记是谁，不把日期和分类都塞进文件名。日期会修订，分类会调整，主题名称则相对稳定。若确实需要改 slug，先全局搜索旧引用，再一次改完。

## 链接要说明为什么相连

双向链接很容易制造一种充实感，仿佛连得越多，知识就越成体系。实际重读时，十个没有上下文的入链往往不如一个写清理由的链接有用。出站链接表达“读到这里需要去看什么”，反向链接回答“哪些后来的想法引用了这里”。两者不必完全对称，也不该为了显得密集而让每两篇文章互指。

正文中适合用自然语言把关系写出来。比如讨论批量修改链接时，我会直接写到[先预览，再让改动发生](/garden/preview-first/)里的预览原则。frontmatter 中的 `links` 则给脚本和页面模板提供干净的数据入口，方便生成关联阅读与反向链接，同时可以用 schema 检查目标 slug 是否存在、是否误链到自己。

下面是一段只用 Python 标准库统计反向链接的小脚本。它约定 `links` 写成单行 JSON 兼容数组，正式项目若允许跨行 YAML 数组，应换用可靠的 YAML 解析器。

```python
import json
from pathlib import Path

def read_links(path):
    text = path.read_text(encoding="utf-8")
    if not text.startswith("---\n"):
        return []
    frontmatter = text.split("---", 2)[1]
    for line in frontmatter.splitlines():
        if line.startswith("links:"):
            return json.loads(line.split(":", 1)[1].strip())
    return []

root = Path("src/content/entries/zh")
notes = {p.stem: read_links(p) for p in root.glob("*.md")}
backlinks = {slug: [] for slug in notes}
for source, targets in notes.items():
    for target in targets:
        if target in backlinks and target != source:
            backlinks[target].append(source)
```

这段代码刻意短小，也刻意暴露了自己的假设。读代码的人一眼能看出输入格式与过滤规则，不会被黑箱式的“智能整理”替代判断。修改链接列表之前，先用同样思路做一次干跑预览，比直接覆盖文件安心得多。

## 给笔记留一张有呼吸感的图

纯文本不排斥图像，只是要求图像与文字各自清楚。图片放在静态目录里，用固定的公开路径引用，alt 文本描述画面本身，正文再说明它为什么出现在这里。

![薄雾漫过山坡，深色的松林由近及远渐渐隐入灰白](/images/pine.webp)

雾中的松林很适合提醒我写作者一件事，远处看不见的部分不必急着用线条填满。笔记里那些暂时没想清楚的关系，可以留成空白。强行给每个概念找一个归属，反而会让后来重读的人分不清哪些是观察，哪些只是当时顺手贴上的标签。关于留白的更多想法，记在[留白给关系让出位置](/garden/negative-space/)里。

## 纯文本不替你保管一切

纯文本只是载体，不自动带来同步、备份与检索。文件放在本地硬盘里，仍可能随磁盘损坏一起丢失，版本控制能记录修改历史，却不能代替异地备份。图片和 PDF 这样的二进制附件也会带来体积与路径问题。

我能长期维持的做法，是把格式约束得足够简单，把链接写得足够克制，并定期抽查几篇旧笔记的链接是否还能指向真实存在的文件。阅读相关的笔记尤其适合这种朴素格式，[把阅读记录写成证据索引](/garden/reading-log/)里谈到的页码、图表编号与判断依据，本来就是纯文本最擅长保存的东西。
