# craigloftus.github.io

Source for <https://craigloftus.github.io/>, built with [Hugo](https://gohugo.io/).

## Layout

- `content/projects/<slug>/index.md` — project write-ups (page bundles; put a
  `cover.jpg|png|svg` alongside for the card image; `pinned: true` shows it on
  the home page, `weight` orders it, `link` adds an external ↗, `summary` is the
  one-liner)
- `content/blog/` — blog posts (dated, tagged)
- `content/recipes/` — recipes (undated, listed alphabetically)
- `content/about/index.md` — the about page (bundle; drop `portrait.jpg` next to it)
- `content/archive.md` — the everything-by-year archive (no content needed)
- `layouts/` — templates; `assets/css/main.css` — the single stylesheet,
  processed by Hugo Pipes
- `hugo.toml` — site config (nav lives in `[menus.main]`, home-page copy in `[params]`)

Blog posts and recipes publish at the site root (`/<filename>/`) to keep the
URLs of the old Jekyll site.

> **Placeholders.** The projects, the about copy, the portrait and the
> `strapline`/`intro` params are placeholder content from the redesign
> (`placeholder: true` in front matter). Replace before shipping.

## Working locally

```bash
brew install hugo      # or see https://gohugo.io/installation/
hugo server            # live-reloading dev server on http://localhost:1313/
hugo --gc --minify     # production build into ./public
```

### Design variants

`variants/N/` holds alternative designs as overlays (their `assets/` and
`layouts/` win over the base ones). Build them all side by side:

```bash
sh scripts/serve-variants.sh   # builds ./public, ./public/1 … ./public/5 and serves on :1314
```

then open <http://localhost:1314/variants.html>. A single variant can be
previewed live with `hugo server --config hugo.toml,variants/3/hugo.toml`.
Variants 1 and 2 expect the Doves Type webfonts in `static/fonts/doves/`
(gitignored — unlicensed test copies; buy the licence before shipping).

## Deploying

Pushes to `master` run `.github/workflows/hugo.yml`, which builds the site and
deploys it to GitHub Pages. The repository's Pages source must be set to
"GitHub Actions" (Settings → Pages → Build and deployment).
