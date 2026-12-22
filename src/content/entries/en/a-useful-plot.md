---
title: "A Plot That Saves the Reader a Step"
description: "Practical choices on comparison, uncertainty, color and whitespace for readable scientific figures, with a Python template that reads real data from CSV."
date: 2026-07-29
kind: blog
category: "Scientific figures"
tags: ["Python", "Matplotlib", "data visualization", "scientific writing"]
cover: "ridge"
links: ["reading-a-crystal", "negative-space"]
featured: false
---

A figure in a paper or talk has one job, to let a reader make a particular comparison accurately. Most extra mental steps readers are forced to take come from an ambiguous axis scale, an unexplained error bar or ten curves separated only by color. Before plotting, ask which two things a reader should compare in the first glance.

## Choose the comparison before the chart type

Magnitude, trend and distribution call for different marks. A bar chart with a truncated baseline exaggerates proportional differences, while a line connecting discrete categories with no continuous order implies a transition that does not exist. Dual y axes deserve special caution. Once two series are rescaled independently, an apparent crossing or divergence can look like a physical relationship.

Axis labels should name both quantity and unit, and legends should name samples or conditions rather than `sample1` and `sample2`. Keep significant figures consistent with the stated precision instead of printing every digit returned by a script. If a figure compares structure parameters, make sure they share a cell setting or reference state, and cross-check coordinate conventions against [Reading a Crystal Between Lattice and Coordinates](/en/blog/reading-a-crystal/).

## Error bars are promises

As soon as error bars appear, the figure makes a statistical promise. Readers are entitled to know whether they show standard deviation, standard error or a confidence interval at a stated level, and what sample size $n$ they summarize. Plotting standard deviations from three replicates alongside standard errors from thirty replicates without saying so makes stability look entirely different from what was measured.

Lines should be honest too. A straight segment connecting experimental points is usually a visual guide, not a fitted model. When a fit is shown, name the functional form and parameter source in the caption or legend rather than letting a smoothed curve pass for raw observations.

## A template that reads real files

The Python script below reads data with the standard `csv` module and contains no invented experimental numbers. Prepare a `data.csv` with headers `group,x,y,yerr`, where `yerr` is a non-negative uncertainty computed from your stated statistical convention. The script groups by `group`, sorts each group by `x` and writes vector PDF and SVG files.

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

Replace the example axis labels with the real quantity and unit, and state the error-bar convention and sample size in the caption. Setting `pdf.fonttype` to 42 helps font embedding, while `svg.fonttype` set to `none` keeps text editable in vector editors. Matplotlib's public documentation covers export and drawing parameters in detail.[^1]

## Give readers more than color

Color should help group data, never carry grouping alone. Red-green contrast fails many color-vision-deficient readers, and two colors with similar luminance can merge completely in grayscale printing. The template above also changes marker shapes so groups remain distinguishable on a black-and-white page or a washed-out projector.

Across related panels, reuse axis ranges and color scales wherever comparisons are intended. Letting every panel autoscale independently makes each one look dramatic, but takes away the common reference a reader needs. Vector formats suit lines and text. When a journal requests raster images, export TIFF or PNG at sufficient resolution for the final printed size.

## Remove what does not help a decision

Gridlines, background boxes, heavy frames and 3D shading rarely improve reading accuracy, yet keep competing for attention. If gridlines are needed, use thin light-gray lines behind the data. When labels can sit at the ends of curves, a reader does not have to look back and forth to a legend box.

Whitespace on a figure is not wasted layout. It is the space that lets groups separate and the eye pause. The broader instinct behind that spacing is collected in [Negative Space Gives Relationships Room](/en/garden/negative-space/). A useful figure leaves the reader able to state one clear comparison, not merely the impression that a lot was plotted.

[^1]: The [Matplotlib documentation](https://matplotlib.org/stable/) documents `errorbar`, font embedding, vector backends and colormaps. For color accessibility, see M. Okabe and K. Ito, *Color Universal Design*, 2008.
