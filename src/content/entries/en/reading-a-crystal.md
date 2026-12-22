---
title: "Reading a Crystal Between Lattice and Coordinates"
description: "A careful way to read a CIF through cell parameters, fractional coordinates and space-group symmetry, keeping average structure models distinct from real materials."
date: 2026-12-21
kind: blog
category: "Crystal reading"
tags: ["crystallography", "CIF", "symmetry", "materials research"]
cover: "ice"
links: ["fractional-coordinates", "reading-log"]
featured: true
---

Open a CIF file and the first things on screen are labels, numbers and parentheses. Visualization software turns them into a ball-and-stick model within seconds, yet a tidy model can hide mistakes. An atom may sit on the wrong sublattice, an occupancy may be implausible, or a list may describe only the asymmetric unit. Reading a crystal structure is closer to checking a piece of testimony that obeys strict rules of syntax.[^1]

## Start with the cell before the coordinates

Six parameters define the cell, namely the lengths $a,b,c$ and the angles $\alpha,\beta,\gamma$. Atomic positions are usually given as fractional coordinates $(x,y,z)$, which say how far to move along each lattice vector. If the columns of the lattice matrix $\mathbf{H}$ are the vectors $\mathbf{a},\mathbf{b},\mathbf{c}$ and $\mathbf{f}_i$ is the fractional coordinate column vector of site $i$, Cartesian coordinates follow from a linear map.

$$
\mathbf{r}_i=\mathbf{H}\mathbf{f}_i=x_i\mathbf{a}+y_i\mathbf{b}+z_i\mathbf{c}
$$

Fractional coordinates therefore cannot be used directly as Cartesian coordinates for distance measurements. A difference of $0.1$ along $a$ is not the same physical separation as $0.1$ along a diagonal. Periodicity matters too. For a fractional coordinate difference $\Delta\mathbf{f}_{ij}$, the minimum-image distance is

$$
d_{ij}=\min_{\mathbf{n}\in\mathbb{Z}^3}\left\|\mathbf{H}\left(\Delta\mathbf{f}_{ij}+\mathbf{n}\right)\right\|_2
$$

where $\mathbf{n}$ is an integer translation vector. For common cells, checking translations in $\{-1,0,1\}^3$ is usually sufficient, while highly skewed cells are better left to established periodic-boundary algorithms. Sites at $0.98$ and $0.02$ lie close to the same cell boundary. Subtracting them directly produces a near-full-cell separation that does not exist locally.

## Let space-group symmetry do its work

A coordinate list in a CIF often covers only the asymmetric unit, so rebuilding the full cell requires symmetry operations. Compare the International Tables number, the Hermann–Mauguin symbol and the symmetry-operation loop in the file. Identical symbols can still carry different origin choices or hexagonal and rhombohedral axis settings, for which the International Tables give explicit conventions.[^2] Relying on a bare `P2_1/c` or `R-3m` label risks overlooking origin shifts and axis transformations.

A practical order is to read `_symmetry_space_group_name_H-M` or `_space_group_name_H-M_alt`, inspect the symmetry operations, and check Wyckoff labels and multiplicities. A special position fixed by symmetry elements may carry coordinates such as `0` or `0.5` by necessity rather than rounding. Field definitions are documented in public CIF dictionaries.[^3]

## Occupancy, displacement and disorder

`_atom_site_occupancy` is not decorative metadata. When two species share a site, their occupancies under ordinary interpretation should not sum to more than 1. An occupancy below 1 describes a statistical average, not a crystal where every cell neatly lacks part of an atom.

Displacement parameters belong in the same pass. $U_{\mathrm{iso}}$ describes an isotropic displacement scale, while $U_{\mathrm{eq}}$ condenses an anisotropic displacement tensor into one scalar. Both reflect thermal motion, and both can absorb model error, disorder or restraints. When displacement parameters look large, checking bond lengths, occupancies and restraints for consistency comes before assigning a dynamical mechanism.

## From a structure plot to a materials question

A structure file gives an average model obtained under specific conditions. X-ray diffraction is sensitive to electron density, neutron diffraction often separates light and neighboring elements more clearly, and computational relaxation has its own boundary conditions. Before comparing coordinates, establish whether they came from single-crystal refinement, powder refinement or a relaxed static structure.

I find four questions worth writing down. Which sites are occupied, which bond lengths define coordination, which distortions symmetry allows, and where vacancies or mixed occupancy sit. Recording key distances and their basis in a [reading log](/en/garden/reading-log/) is more durable than saving a screenshot. For periodic-boundary details see [Periodicity and Distance in Fractional Coordinates](/en/garden/fractional-coordinates/), and for axis scales and uncertainty see [A Plot That Saves the Reader a Step](/en/blog/a-useful-plot/).

Tools such as pymatgen and ASE parse structure files and handle neighbor searches.[^4] Even so, checking cell parameters, symmetry operations and a few coordinates by hand before running a script remains the most direct way to see what the model contains, rather than mistaking an assumption for a crystal.

[^1]: C. Giacovazzo et al., *Fundamentals of Crystallography*, 3rd ed., Oxford University Press, 2011. The early chapters give a systematic account of lattice vectors, symmetry operations and reciprocal space.
[^2]: T. Hahn (ed.), *International Tables for Crystallography*, Vol. A, *Space-Group Symmetry*, 5th ed., Kluwer Academic Publishers and IUCr, 2002. Wyckoff positions, symmetry operations, origin choices and axis settings are defined there.
[^3]: The [IUCr core CIF dictionary](https://github.com/COMCIFS/cif_core) gives definitions for coordinates, occupancies and displacement parameters.
[^4]: See the [pymatgen documentation](https://pymatgen.org/) and the [ASE documentation](https://wiki.fysik.dtu.dk/ase/) for public documentation of periodic structure objects, file readers and neighbor search interfaces.
