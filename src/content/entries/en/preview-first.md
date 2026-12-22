---
title: "Preview First, Then Change"
description: "A short note on a habit shared by batch edits and software updates, separating eligible changes, skips and reasons before writing to disk."
date: 2026-09-08
kind: garden
category: "Technical note"
tags: ["preview", "batch processing", "reversibility"]
cover: "pine"
links: ["a-useful-plot", "quiet-updates"]
featured: false
---

## Preview is not a different pipeline

A real preview runs the same selection logic as execution and stops just before writing. If preview uses loose filters to list candidates and execution quietly applies stricter ones, the list on screen makes a false promise. SilentUpdate's public documentation defines **Check for updates** as a preview that installs nothing and leaves the queue unchanged. That standard is just as useful in a batch script.

## Keep skipped items next to the result

Reporting only "ready to modify 12 files" leaves the reader guessing about the three files left out. Were they deliberately excluded, or did a path pattern miss them? A more useful report separates actions into three groups, namely changes to apply, items already up to date and items skipped by policy. A short reason beside each skipped item, such as a missing field or an unverified source, turns a count into something you can check.

## Give differences a readable form

For text edits, inspect a line-by-line diff. For configuration changes, show keys side by side before and after. Once a preview finishes, do not let it tidy up caches or overwrite sorted input files on the side, or "no side effects" becomes an empty phrase. When renaming images in batches or moving paths for [scientific figures](/en/blog/a-useful-plot/), save a manifest of planned moves before executing so rollback has somewhere to start.
