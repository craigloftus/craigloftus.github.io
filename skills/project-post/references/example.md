# Example

A model post, then a version of the same post that fails the standard, with
notes on why. The project is invented. Do not copy the text; match the
shape, length, and voice.

## The post

Files in `content/projects/bus-stop-display/`:

```
index.md
cover.jpg           photo of the sign by the front door, subject centred
fig-week.png        a week of logged departures, cropped from the real plot
fig-boot.png        the sign's first frame after power-on
```

This one has no story because the sign has one screen. A post about
something with a flow would add `story.json` and `step-1-….png` to
`step-n-….png` (same viewport, same crop) and put `{{< story >}}` right
after the opening paragraph in place of the first figure. The JSON shape is
in SKILL.md, step 3.

`index.md`:

```markdown
---
title: "Bus stop display"
date: 2025-03-01T12:00:00Z
summary: "an e-ink sign by the front door showing the next three buses"
repo: "https://github.com/craigloftus/bus-stop-display"
tags: [hardware, home]
---

The 42 stops outside the house and I kept missing it by a minute, standing in
the hall with one shoe on looking at my phone. So the hall got a sign.

{{< figure src="fig-week.png" alt="A week of departures from the stop, one dot per bus, with late ones in red" caption="One week of the 42 as logged by the sign. The 07:42 was more than three minutes late on four days out of five, which is the one I was always running for." >}}

It shows the next three departures and how late each one is running, pulled
from the TfGM feed every 30 seconds. It sits on a shelf by the door on a
Raspberry Pi Zero and a 2.9 inch e-ink panel, so it draws nothing worth
measuring and never needs a screen lock. Sixty lines of Python, which are in
the repo along with the case I printed for it.

{{< figure src="fig-boot.png" alt="The sign's first frame after power-on, three rows of route, destination and minutes" caption="The whole interface. Route, destination, minutes, and a red number when it is behind." >}}

It has run since last March. The only failure was the feed changing its
timestamp format in August, which took one line to fix. I still miss the bus,
but now I know it in advance, which turns out to be most of what I wanted.
```

About 150 words of prose plus two captions (check.sh counts prose only). Two figures plus the cover. The first sentence is the itch
from the brief. The stack takes one sentence because the point is the sign,
not the Pi. The ending says what happened and has a view.

## The same post, failed

```markdown
---
title: "Real-Time Bus Departure Display System"
date: 2026-08-21T12:00:00Z
summary: "Bus stop display"
tags: [python, raspberry-pi, e-ink, iot, api, home-automation]
---

## Overview

I'm excited to share a project I've been working on: a real-time bus
departure display built with Python, Raspberry Pi, and e-ink technology.
This project leverages the TfGM API to deliver seamless, up-to-date transit
information — right in your hallway!

## Features

- **Real-time updates:** Fetches live departure data every 30 seconds
- **Low power:** E-ink display consumes minimal energy
- **Clean UI:** Simple, intuitive interface showing route, destination, and ETA

## Tech stack

Python 3.11, requests, Pillow, Waveshare e-Paper library, systemd.

## Conclusion

This was a fun and rewarding project that taught me a lot about hardware
integration. The future looks bright for home displays — stay tuned for
more!
```

What fails, in the order the checklist would catch it:

- No itch. "I'm excited to share" is cheer, not a reason. The first sentence should be the hall and the shoe.
- No pictures. Nothing for the reader to look at; the "Features" list is doing a caption's job badly.
- Brag and AI tells: "real-time" twice, "leverages", "seamless", "clean", "intuitive", "minimal", "rewarding", "the future looks bright", "stay tuned", an em dash as a joint, bold-label bullets that restate themselves, Title Case.
- The date is the writing date, not when it was made.
- Title is seven words and a category. Summary repeats the title instead of saying what it does for whom.
- Six tags, four of them the stack. The stack gets its own heading when it is one sentence of the story.
- Nothing happened. No "it has run since", no failure, no view.
