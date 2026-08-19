---
title: "Wireless on the Shuttle XS35GT"
date: 2022-05-01T12:00:00Z
summary: "getting a stubborn little fanless PC onto wifi under Fedora"
pinned: false
weight: 80
tags:
  - linux
placeholder: true
---

<!-- PLACEHOLDER CONTENT -->
## What it is

A fix for a problem that should not have existed. This is placeholder copy to exercise the layout: a couple of short paragraphs, a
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
