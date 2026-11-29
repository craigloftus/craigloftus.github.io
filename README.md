# craigloftus.github.io

Source for <https://craigloftus.net/>, built with [Hugo](https://gohugo.io/).

## Layout

- `content/projects/<slug>/index.md` — project write-ups (page bundles; put a
  `cover.jpg|png|svg` alongside for the card image; `pinned: true` shows it on
  the home page, `weight` orders it, `link` adds an external ↗, `summary` is the
  one-liner)
- `content/blog/` — blog posts (dated, tagged)
- `content/recipes/` — recipes (undated, listed alphabetically)
- `content/about/index.md` — the about page (bundle; drop `portrait.jpg` next to it)
- `content/archive.md` — the everything-by-year archive (no content needed)
- `layouts/` — templates; `assets/css/main.css` — the stylesheet (plain CSS,
  set in self-hosted Doves Type from `static/fonts/doves/`), bundled with
  `assets/css/story.css` by Hugo Pipes
- `assets/js/terrain3d.js`, `assets/js/hero.js` — the ridgeline drawing on the
  home and about pages: a small WebGL2 renderer over a LIDAR heightmap of
  Faceby in `assets/terrain/` (published fingerprinted), cut by `scripts/terrain/terrain.py`
- `hugo.toml` — site config (nav lives in `[menus.main]`, home-page copy in `[params]`)

Blog posts and recipes publish at the site root (`/<filename>/`) to keep the
URLs of the old Jekyll site.

## Working locally

```bash
brew install hugo      # or see https://gohugo.io/installation/
hugo server            # live-reloading dev server on http://localhost:1313/
hugo --gc --minify     # production build into ./public
```

## Writing a project post from another repo

`skills/project-post/` is a Claude Code skill that writes a short, visual
project post about whichever repo you run it in and opens a PR here adding
`content/projects/<slug>/`. Install it once by symlinking it into your user
skills, then run `/project-post <brief>` from the project's repo:

```bash
ln -s "$PWD/skills/project-post" ~/.claude/skills/project-post
```

It works in a throwaway `git worktree` of this checkout (`~/dev/craigloftus.github.io`
by default; set `SITE_REPO_DIR` to override, or it clones if missing), so your
working tree here is left alone. PRs target `master`. The voice it writes in is spelled out in
`skills/project-post/references/voice.md`.

Posts can include a scroll-driven walkthrough: drop `story.json` (steps of
`image`, `alt`, `text`, optional `tap: [x%, y%]`) next to the screenshots and
put `{{< story >}}` in the body. `layouts/_shortcodes/story.html` renders it
as a pared-back browser frame; `assets/js/story.js` (loaded only on pages that
use it) pins the frame to the viewport and maps scroll progress to steps: a
cursor leaves the top bar, travels to the tap point and clicks, and the view
slides sideways to the next screenshot, then the page scrolls on;
`assets/css/story.css` does the look. Without JavaScript it is a plain list of
captioned figures. `#story-step-N` deep-links to a step.

## Deploying

Pushes to `master` run `.github/workflows/hugo.yml`, which builds the site and
deploys it to GitHub Pages. The repository's Pages source must be set to
"GitHub Actions" (Settings → Pages → Build and deployment).
