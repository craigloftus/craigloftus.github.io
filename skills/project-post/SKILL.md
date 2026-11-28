---
name: project-post
description: Write a short, visual project post about the repo you are in and open a PR that adds it to craigloftus.github.io. Run it from the project's repo with a one-paragraph brief on the idea or value behind the thing. Manual only.
disable-model-invocation: true
argument-hint: "<brief: the itch, the idea, what it was for> [url] [date] [tags]"
---

# Project post

You are in the repo of something Craig made. Write a post about it for the
projects section of his site, then open a PR that adds it. The post is
short, plain, and carried by pictures you take yourself. It shows the thing
doing its job and says why it exists. It does not sell it.

Brief: use the text supplied with the skill invocation. In Claude Code this is `$ARGUMENTS`.

If the brief is empty, stop and ask for one. One paragraph is enough: what
itch or idea led to the thing, who it was for, and whether it worked. Do not
write a post from the repo alone. The brief is the one thing the repo can't
tell you and the post is built around it.

## Config

- Site checkout: `$SITE_REPO_DIR`, default `~/dev/craigloftus.github.io`.
  If it doesn't exist the prepare script clones `craigloftus/craigloftus.github.io` instead.
- Base branch: `master`, unless `content/projects/` doesn't exist there yet,
  in which case `redesign`. The prepare script picks this and prints it.
- Work dir: `$PROJECT_POST_WORK`, default `~/.cache/project-post/<slug>`.
- Post location in the site: `content/projects/<slug>/index.md` plus a
  `cover.jpg|png|svg`, the figures, and an optional `story.json`, all in that one folder.

## Steps

### 1. Gather facts from the repo

Read the README, the top of the git log (`git log --reverse --format='%ad %s' --date=short | head`, then the last dozen commits), the package or build file, and any docs or screenshots folder. You want:

- What the thing is, in one sentence, from the user's side.
- When it was made. First commit to the last substantial commit. If the repo is still moving, the month of the latest commit.
- A live URL if there is one (README, config, deploy workflow). Check it loads.
- How to run it locally, because you are about to.
- Anything that is plainly the hard or interesting part. Keep it to one thing.

Do not modify the project repo. Everything you write goes into the site worktree.

### 2. Make the pictures

This is most of the work and it comes before the prose. You make the
pictures; do not ask Craig for screenshots of software. A post with a weak
cover and no figures is not done.

Use whatever capture you have in this session. Every environment Craig works
in has a way to screenshot what was built:

- A web app: run it (dev server, or the live URL) and capture with the browser tools you have (the in-app browser, Playwright if the project already has it, headless Chrome `--headless=new --screenshot=out.png --window-size=1440,900 <url>`). Set the viewport deliberately, at 2x where you can.
- A mobile app: the simulator or emulator screenshot tool.
- A CLI or data job: run the real thing, then render the real output. Terminal output goes into a small styled HTML page that you screenshot, or use a terminal screenshot. Plots come from the real numbers (`uv run --with matplotlib python plot.py` works on this machine). Never type fake output.
- A physical thing: photos are the one asset you cannot make. If there are none and the thing is physical, ask for photos or a path before writing. Otherwise never block.

Whatever the tool, the result must be files on disk in the post folder. If your screenshot tool only shows you the image, find the variant that writes a file.

What to capture:

- The real thing with real data, not a mockup, not a blank first-run screen (unless blank is the point). Seed a few honest rows first if you need to.
- Cropped to the content. No browser chrome, no dev tools, no cursor, no dock. Light theme unless dark is the point.
- States that tell the story: the moment before, the action, the result. Three to six of these, consistent viewport and zoom, are worth more than one hero shot. These become the story (step 3).

Cover. It is cropped to 4:3 on the grid and 16:9 on the page, centre-anchored, so put the subject in the middle 60 percent. Raster at least 1200 by 900. SVG is fine and used as-is (see the existing covers for the palette: warm off-white `#f0ece4`, ink `#911400`, pale `#f5b8a5`). Name it `cover.jpg`, `cover.png` or `cover.svg`.

Figures. Name them by what they show (`fig-week-view.png`, `step-2-form.png`), never `image2.png`. Resize to at most 1600 px wide and keep each under about 300 KB. JPEG for photos, PNG for UI. On macOS:

```bash
sips -Z 1600 in.png --out fig-week-view.png
sips -s format jpeg -s formatOptions 80 -Z 1600 photo.HEIC --out cover.jpg
```

Prefer stills. A short MP4 only if motion is the point, under 2 MB, with a caption.

### 3. Write the story (when there is a flow to show)

If the thing has a sequence worth walking through, write `story.json`
alongside the screenshots. The site renders it as a scroll-driven walkthrough
inside a pared-back browser frame: the frame pins to the viewport showing one
screenshot with its caption in a pill at the bottom, a cursor leaves the top
bar and travels to the tap point, clicks, and the view slides sideways to the
next screenshot as you scroll; after the last step the page unpins and scrolls
on. Use it for three to six states. Skip it for a single-screen thing or a
physical object.

```json
{
  "ratio": "16 / 10",
  "steps": [
    { "image": "step-1-list.png",
      "alt": "The list view with two entries and a New button bottom right",
      "tap": [88, 87],
      "text": "The list. Everything starts from the **New** button, which is the only control on the screen." },
    { "image": "step-2-form.png",
      "alt": "The form: one title field, a notes box, Save bottom right",
      "tap": [87, 87],
      "text": "A title, some notes, Save. Nothing else to fill in on purpose." },
    { "image": "step-3-done.png",
      "alt": "Back on the list with the new entry highlighted at the top",
      "text": "Back to the list with the new entry on top. That is the whole loop, about four seconds on a phone." }
  ]
}
```

- `image`, `alt`, `text` are required. `tap` is `[x, y]` as percent of the image, the point the cursor clicks to reach the next step; leave it off the last step. `ratio` is optional and defaults to the first image's.
- Find tap coordinates from the element's bounding box (`getBoundingClientRect` against the capture viewport, or the capture tool's element coordinates), not by eye. Percent of the cropped image, not of the screen.
- Every step image has the same viewport and crop, or the stack judders.
- `text` is one or two sentences, Markdown allowed. It is a caption, not a paragraph. Say what the reader is looking at and what it shows.
- Place `{{< story >}}` in the body where the walkthrough belongs, usually straight after the opening. Do not also put the step images in as figures.

### 4. Prepare the site worktree

```bash
bash ~/.agents/skills/project-post/scripts/prepare.sh <slug>
```

Slug is lowercase, hyphenated, the thing's name, and is also the URL and the branch `post/<slug>`. The script fetches, picks the base branch, creates a worktree on a new branch, and prints `WORKTREE=<path>` and `BASE=<branch>`. Copy the cover, figures and `story.json` into `<WORKTREE>/content/projects/<slug>/`.

### 5. Write the post

Read `references/voice.md` first. It is short and it is the standard the post is held to. `references/example.md` is the model to match, with a bad version for contrast. Ignore existing posts in the site marked `placeholder: true`; they are layout filler.

Front matter:

```yaml
---
title: "Bus stop display"            # the thing's name, plain, at most five words
date: 2025-03-01T12:00:00Z          # when it was made, not when you write this
summary: "an e-ink sign by the door showing the next three buses"   # lowercase, one line, what it does for whom
link: "https://example.org"          # omit if there is no live site
repo: "https://github.com/craigloftus/bus-display"   # omit if private
tags: [hardware, home]               # two or three, lowercase, reuse existing tags where one fits
---
```

Leave `pinned` and `weight` out. Craig sets those by hand.

Body, 120 to 350 words, in this order. Headings are optional below 200 words and sentence case above.

1. Why it exists. One or two sentences from the brief, first person, concrete. The itch, not the mission.
2. The pictures. `{{< story >}}` if there is one, otherwise the first figure, which should show something the cover does not. Captioned figures use Hugo's shortcode:
   `{{< figure src="fig-week-view.png" alt="A week of departures, one row per bus, the late ones in red" caption="A week of departures. The 07:42 was late four days out of five." >}}`
3. What it does, from the user's side. A short paragraph, or at most three bullets. Numbers over adjectives. If the story already said it, skip this.
4. How it's made, only if that is central to why it is interesting. One paragraph, the real names of the tools. No code unless the code is the thing. Link the README for the rest.
5. What happened. Did it work, does it still run, did anyone use it, what would you change. One to three honest sentences. Unfinished is fine. Say so.

Then run the checklist at the end of `references/voice.md` on what you wrote. Fix, don't explain.

### 6. Check

```bash
bash ~/.agents/skills/project-post/scripts/check.sh <WORKTREE> <slug>
```

It builds the site with Hugo, confirms the page renders with its cover, figures and story, validates `story.json`, and prints word count and image sizes. An em dash anywhere in the post fails the check. Fix anything it flags. If you can, open the built page and look at it; a caption that reads fine in Markdown can still be wrong under the image, and a tap ring two percent off sits on the wrong button.

### 7. Open the PR

Write the PR body to a file, then:

```bash
bash ~/.agents/skills/project-post/scripts/open-pr.sh <WORKTREE> <slug> <body-file>
```

The script commits, pushes `post/<slug>`, opens the PR against the base branch, removes the worktree, and prints the PR URL. The PR body is the review surface; use this shape:

```
Adds content/projects/<slug>/ from <project repo name>.

**Summary line:** <the summary>
**Date:** <date>, because <first commit / last commit / brief said so>
**Link / repo:** <what you set, or "none">
**Tags:** <tags>
**Images:** cover.<ext> (<how captured>, <w>x<h>, <KB>), fig-..., story: <n> steps

Things I assumed or left out: <one or two lines, or "nothing">

Preview: `git fetch && git checkout post/<slug> && hugo server`
```

If Craig said "local only" or "no PR", stop after `check.sh`, leave the worktree in place, and print its path and the branch name.

### 8. Reply

Two or three lines: the PR URL, the summary line, and anything you assumed. No recap of the steps.
