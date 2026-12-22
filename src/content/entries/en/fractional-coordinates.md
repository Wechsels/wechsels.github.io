---
title: "Periodicity and Distance in Fractional Coordinates"
description: "A short note on measuring distances across unit-cell boundaries and on why adding or subtracting an integer changes nothing physical."
date: 2026-08-14
kind: garden
category: "Knowledge note"
tags: ["fractional coordinates", "lattice", "periodicity"]
cover: "ridge"
links: ["reading-log", "reading-a-crystal"]
featured: false
---

## Neighbors across a decimal point

Fractional coordinates $x=0.99$ and $x=0.01$ look far apart on paper, yet along that lattice direction they sit only $0.02a$ apart. In a periodic structure, coordinates differing by an integer describe the same position in the repeating cell. Writing $1.12$ as $0.12$ or $-0.04$ as $0.96$ does not move the atom within the crystal.

## Integer translations come before bond lengths

Start with the fractional difference $\Delta\mathbf{f}$ when comparing two sites. Folding each component individually into $[-0.5,0.5)$ is a convenient shortcut, not a universal proof of shortest distance. When cell angles depart strongly from right angles, integer shifts applied component by component may miss the closest image. A safer calculation adds candidate integer vectors $\mathbf{n}$, transforms $\Delta\mathbf{f}+\mathbf{n}$ with the lattice matrix $\mathbf{H}$, and compares Euclidean lengths.

## State the wrapping convention

When reading a CIF or a structure script's output, write down whether coordinates have been wrapped into the home unit cell. Some tools map every site into $[0,1)$, while others preserve positions from before relaxation or use integer offsets that follow atomic ordering. Both tables can describe the same crystal while differing by whole integers. Noting that convention in a [reading log](/en/garden/reading-log/) saves a detour when coordination numbers do not match on a later pass.
