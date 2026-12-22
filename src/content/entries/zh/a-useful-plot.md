---
title: "让图表替读者省一步推理"
description: "从比较对象、误差口径、色彩与留白讨论科研绘图的可读性，并给出读取真实数据文件的 Python 绘图模板。"
date: 2026-07-29
kind: blog
category: "科研绘图"
tags: ["Python", "Matplotlib", "数据可视化", "科研写作"]
cover: "ridge"
links: ["reading-a-crystal", "negative-space"]
featured: false
---

一张图放进论文或汇报里，任务并不是把数据“装进去”，而是让读者准确完成一次比较。读者最常被迫多做的推理，往往来自含糊的坐标尺度、没有交代的误差棒，或是只靠颜色区分的十条曲线。绘图之前的第一个问题应当是，我希望读者在这一眼里比较哪两件事。

## 先选定比较任务

比较大小、观察趋势、查看分布，适合不同的图形。柱状图从非零基线截断后会夸大比例差异，折线图连接没有连续意义的离散类别也会暗示不存在的过渡。双 y 轴尤其需要克制，两条曲线各自缩放之后，视觉上相交或背离很容易被读成机制上的关联。

坐标轴标签写清物理量与单位，图例写清样品或条件，不要只写 `sample1`、`sample2`。有效数字与误差精度保持一致，不必把程序输出的每一位小数都印到图上。若图形对应材料结构参数，先确认比较的量确实在相同晶胞设置或相同参考态下定义，坐标读法可以参考[在晶格与坐标之间读一颗晶体](/blog/reading-a-crystal/)。

## 误差棒不是装饰

误差棒出现的瞬间，图就许下了一个统计承诺。读者有权知道它代表标准差、标准误，还是某个置信水平的置信区间，也有权知道样本量 $n$ 是多少。把三次重复测量的标准差与三十个平行样本的标准误画在同一尺度上，而不加说明，会让稳定性看起来完全不同。

线型也要诚实。连接实验点的直线通常只是视觉引导，不是拟合模型。如果确实画了拟合曲线，就在图注或图例里说明拟合形式与参数来源，不要把平滑后的曲线当成原始测量点本身。

## 一份可直接替换数据的模板

下面的 Python 脚本使用 `csv` 标准库读取数据，不内置任何虚构实验数值。准备一个 `data.csv`，表头为 `group,x,y,yerr`，其中 `yerr` 应是你根据真实统计口径预先算好的非负不确定度。脚本按 `group` 分组并按 `x` 排序，同时导出 SVG 与 PDF 矢量文件。

```python
import csv
from collections import defaultdict
import matplotlib.pyplot as plt

def load_groups(path):
    groups = defaultdict(list)
    with open(path, newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        required = {"group", "x", "y", "yerr"}
        if not reader.fieldnames or not required.issubset(reader.fieldnames):
            raise ValueError("CSV must contain group, x, y and yerr columns")
        for row in reader:
            err = float(row["yerr"])
            if err < 0:
                raise ValueError("yerr must be non-negative")
            groups[row["group"]].append(
                (float(row["x"]), float(row["y"]), err)
            )
    for rows in groups.values():
        rows.sort(key=lambda item: item[0])
    return dict(groups)

plt.rcParams.update({
    "font.size": 9,
    "axes.linewidth": 0.8,
    "pdf.fonttype": 42,
    "svg.fonttype": "none",
})

fig, ax = plt.subplots(figsize=(3.5, 2.6))
markers = ["o", "s", "^", "D"]
for index, (label, rows) in enumerate(load_groups("data.csv").items()):
    x, y, err = zip(*rows)
    ax.errorbar(
        x, y, yerr=err,
        label=label,
        marker=markers[index % len(markers)],
        markersize=3.5,
        linewidth=1.0,
        elinewidth=0.8,
        capsize=2.5,
    )

ax.set_xlabel("Composition x (fraction)")
ax.set_ylabel("Property (unit)")
ax.spines[["top", "right"]].set_visible(False)
ax.legend(frameon=False, fontsize=8)
fig.tight_layout()
fig.savefig("figure.pdf")
fig.savefig("figure.svg")
```

把横轴文字换成真实的物理量与单位，并在图注里补上误差棒口径和样本量。`pdf.fonttype` 设为 42 便于字体嵌入，`svg.fonttype` 设为 `none` 则保留文字为可编辑文本，后续在矢量软件里微调时不必重描字母。Matplotlib 的公开文档提供了完整的绘图参数与导出说明。[^1]

## 颜色之外再给一条线索

颜色应该帮助分组，而不是成为唯一线索。红绿对比对部分色觉读者并不友好，把明度差异相近的两种颜色缩成灰度打印后，曲线也可能彻底混在一起。上面的模板同时改变标记形状，正是为了在黑白打印或投影泛白时仍然能区分组别。

同类图在多张并列时尽量共用坐标范围和色标，不要每张都自动缩放到最满。自动缩放能让每张图都显得变化剧烈，却剥夺了读者跨图比较的基准。矢量格式适合线条与文字，若期刊要求位图，再按最终排版尺寸导出足够分辨率的 TIFF 或 PNG。

## 删掉不影响判断的东西

网格线、背景色块、粗边框和立体阴影很少帮助读数，却会持续争夺注意力。网格若确有必要，用浅灰细线并放在数据下层。图例能直接放在曲线末端时，读者就少一次来回对照。

图表里的空白不是没排满版面的遗憾，而是给眼睛留出分组与停顿的位置。关于留白的直觉，可以延伸到[留白给关系让出位置](/garden/negative-space/)这篇短札。一张有用的图，最后留下的不是“画了很多”的印象，而是读者看完能复述一个清楚的比较结果。

[^1]: [Matplotlib 官方文档](https://matplotlib.org/stable/) 介绍了 `errorbar`、字体嵌入、矢量后端与颜色映射选项。色彩无障碍设计可参考 M. Okabe and K. Ito, *Color Universal Design*, 2008。
