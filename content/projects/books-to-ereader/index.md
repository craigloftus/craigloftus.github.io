---
title: "Books to e-reader"
date: 2025-06-01T12:00:00Z
summary: "a small script that turns public-domain scans into readable EPUBs"
pinned: true
weight: 30
link: "https://example.com/books"
tags:
  - tools
  - books
placeholder: true
---

<!-- PLACEHOLDER CONTENT -->
## What it is

A small script that grew a README and then, reluctantly, a user base. This is placeholder copy to exercise the layout: a couple of short paragraphs, a
list, an image and a little code — the things a real project write-up would include.

The interesting part was less the code than the framing. Once the question was phrased
properly the implementation was a weekend's work, most of which was spent staring at a
plot wondering why Tuesday looked wrong.

## How it works

- A small ingestion script pulls the source data nightly.
- Everything is stored as plain files, because plain files are forever.
- The front end is static; there is no server to fall over.

```python
def tidy(rows):
    return [r for r in rows if r.ok]
```

## What I'd do differently

Start with the ugly version and ship it. Most of the polish here was applied to parts
nobody looks at.
