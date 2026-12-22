---
title: "Notes That Keep Their Connections in Plain Text"
description: "Design linkable Markdown notes with stable slugs and explicit relationships, keeping ideas readable without locking them into one application."
date: 2026-09-27
kind: blog
category: "Note-taking"
tags: ["Markdown", "plain text", "knowledge management", "linkable notes"]
cover: "pine"
links: ["preview-first", "reading-log"]
featured: true
---

The appeal of plain-text notes is how few promises they make. An `.md` file opens without a proprietary database and is unlikely to depend on today's editor ten years from now. Yet opening a file is not the same as finding it again, and finding it again is not the same as understanding what you meant. Notes survive revisiting because their names, links and boundaries stay legible.

## Let the filename do half the indexing

Rather than asking a title to serve as both wording and permanent address, give each note a short, readable slug. Titles can change when phrasing improves, while slugs stay put. Naming Markdown files with compact English slugs also makes bilingual pairs easier to maintain, leaving the natural-language title to the heading and frontmatter.

In this site's notes, frontmatter stores both metadata and explicit relationships. `links` is an array of slugs in the same language rather than a brittle list of full URLs.

```yaml
---
title: "Notes That Keep Their Connections in Plain Text"
kind: blog
tags: ["Markdown", "knowledge management"]
links: ["preview-first", "reading-log"]
---
```

A slug names what the note is. It does not need to carry dates and categories that will be revised later. If a slug really must change, search the whole collection for old references and update them in one pass.

## Say why two notes are connected

Bidirectional links can create a pleasing illusion of structure, as if density of connections were the same as coherence of thought. When rereading, ten unexplained backlinks are usually less useful than one link whose purpose is stated. An outgoing link says what helps next. A backlink shows which later note referred back here. The two do not have to mirror each other perfectly, and turning every pair of notes into a mutual reference only hides which direction the argument runs.

In prose, write the reason for a link into the sentence. When discussing batch edits, I can point directly to the preview principle in [Preview First, Then Change](/en/garden/preview-first/). In frontmatter, `links` gives templates and scripts clean data for related reading and backlink lists, and a schema check can catch missing targets or self-links before publication.

The small script below computes backlinks using only the Python standard library. It assumes each `links` field is written as a single-line JSON-compatible array. In a general project that permits multiline YAML arrays, use a proper YAML parser instead.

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

root = Path("src/content/entries/en")
notes = {p.stem: read_links(p) for p in root.glob("*.md")}
backlinks = {slug: [] for slug in notes}
for source, targets in notes.items():
    for target in targets:
        if target in backlinks and target != source:
            backlinks[target].append(source)
```

The script is deliberately small and openly states its assumption. A reader can inspect its input format and filtering rules at a glance instead of trusting an opaque organizing feature. Before rewriting link lists in bulk, run the same logic as a dry run, just as [Preview First, Then Change](/en/garden/preview-first/) argues for changes in general.

## Leave room for an image

Plain-text writing does not exclude images. It asks that words and images do their own jobs clearly. Put static images in a stable public directory, reference them by a durable path, and write alt text that describes what is in the picture rather than repeating the caption.

![Mist drifting over a hillside as dark pines fade from near to far into pale gray](/images/pine.webp)

A pine forest in fog is a useful reminder that not every distant outline needs to be filled in with lines. Connections you have not understood yet can remain blank. Forcing every idea into a neat category makes it hard to tell later whether a statement was an observation or a label you applied in passing. I keep a separate note on that instinct in [Negative Space Gives Relationships Room](/en/garden/negative-space/).

## Plain text does not do your backups

Plain text is a medium, not a backup plan. Files on a local drive can still vanish with a disk failure, and version control preserves edit history without replacing off-machine copies. Binary attachments such as images and PDFs also bring file-size and path questions that Markdown alone cannot solve.

A maintainable habit is to keep the format simple, write links sparingly, and audit a few old notes regularly to see whether their links still point to real files. Reading notes suit this plainness especially well. Page numbers, figure numbers and conditions of validity, as discussed in [Turning a Reading Log into an Evidence Index](/en/garden/reading-log/), are exactly the sort of thing plain text preserves without fuss.
