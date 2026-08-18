# craigloftus.github.io

Source for <https://craigloftus.github.io/>, built with [Hugo](https://gohugo.io/).

## Layout

- `content/blog/` — blog posts (dated, tagged)
- `content/recipes/` — recipes (undated, listed alphabetically)
- `layouts/` — templates; `assets/css/main.css` — the single stylesheet, processed by Hugo Pipes
- `hugo.toml` — site config

Both sections publish at the site root (`/<filename>/`) to keep the URLs of the
old Jekyll site.

## Working locally

```bash
brew install hugo      # or see https://gohugo.io/installation/
hugo server            # live-reloading dev server on http://localhost:1313/
hugo --gc --minify     # production build into ./public
```

## Deploying

Pushes to `master` run `.github/workflows/hugo.yml`, which builds the site and
deploys it to GitHub Pages. The repository's Pages source must be set to
"GitHub Actions" (Settings → Pages → Build and deployment).
