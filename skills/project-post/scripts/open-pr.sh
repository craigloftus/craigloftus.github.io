#!/usr/bin/env bash
# Commit the post, push the branch, open the PR, tidy the worktree.
# Usage: open-pr.sh <worktree> <slug> <pr-body-file>
set -euo pipefail

wt="${1:-}"; slug="${2:-}"; body="${3:-}"
if [[ -z "$wt" || -z "$slug" || ! -f "${body:-/nonexistent}" ]]; then
	echo "usage: open-pr.sh <worktree> <slug> <pr-body-file>" >&2; exit 2
fi
SITE_GH_REPO="${SITE_GH_REPO:-craigloftus/craigloftus.github.io}"
branch="post/$slug"
dir="content/projects/$slug"

cd "$wt"
[[ "$(git rev-parse --abbrev-ref HEAD)" == "$branch" ]] || { echo "worktree is not on $branch" >&2; exit 1; }
title=$(sed -n 's/^title: *"\{0,1\}\(.*[^"]\)"\{0,1\}$/\1/p' "$dir/index.md" | head -1)
[[ -n "$title" ]] || { echo "could not read title from $dir/index.md" >&2; exit 1; }

# Base = whatever the branch was cut from (prepare.sh used origin/master or origin/redesign).
if git merge-base --is-ancestor origin/master HEAD && git cat-file -e "origin/master:content/projects/_index.md" 2>/dev/null; then
	base=master
else
	base=redesign
fi

git add "$dir"
if git diff --cached --quiet; then echo "nothing to commit in $dir" >&2; exit 1; fi
git commit --quiet -m "Add project post: $title

Co-Authored-By: Claude <noreply@anthropic.com>"
git push --quiet -u origin "$branch"
url=$(gh pr create --repo "$SITE_GH_REPO" --base "$base" --head "$branch" \
	--title "Project post: $title" --body-file "$body")
echo "PR=$url"

# Tidy. The branch lives on the remote; the worktree was only scaffolding.
if git -C "$wt" rev-parse --git-common-dir >/dev/null 2>&1 && [[ "$(git -C "$wt" rev-parse --git-common-dir)" != "$(git -C "$wt" rev-parse --git-dir)" ]]; then
	common=$(git -C "$wt" rev-parse --git-common-dir)
	main=$(dirname "$common")
	cd "$main" && git worktree remove --force "$wt" && echo "removed worktree $wt (branch $branch kept locally)"
else
	echo "clone left at $wt; delete it when the PR is merged"
fi
