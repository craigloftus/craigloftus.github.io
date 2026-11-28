#!/usr/bin/env bash
# Create a branch + worktree of the site repo for a new project post.
# Usage: prepare.sh <slug>
# Prints WORKTREE=<path> BASE=<branch> on success.
set -euo pipefail

slug="${1:-}"
if [[ -z "$slug" || ! "$slug" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]]; then
	echo "usage: prepare.sh <slug>   (lowercase, digits, hyphens)" >&2
	exit 2
fi

SITE_REPO_DIR="${SITE_REPO_DIR:-$HOME/dev/craigloftus.github.io}"
SITE_GH_REPO="${SITE_GH_REPO:-craigloftus/craigloftus.github.io}"
WORK="${PROJECT_POST_WORK:-$HOME/.cache/project-post}/$slug"
branch="post/$slug"

if [[ -e "$WORK" ]]; then
	echo "work dir already exists: $WORK" >&2
	echo "remove it (and 'git -C <site> worktree prune') or pick another slug" >&2
	exit 1
fi
mkdir -p "$(dirname "$WORK")"

if [[ -d "$SITE_REPO_DIR/.git" ]]; then
	git -C "$SITE_REPO_DIR" fetch --quiet origin
	if git -C "$SITE_REPO_DIR" cat-file -e "origin/master:content/projects/_index.md" 2>/dev/null; then
		base=master
	else
		base=redesign
	fi
	if git -C "$SITE_REPO_DIR" show-ref --verify --quiet "refs/heads/$branch"; then
		echo "branch $branch already exists in $SITE_REPO_DIR" >&2
		exit 1
	fi
	if git -C "$SITE_REPO_DIR" show-ref --verify --quiet "refs/remotes/origin/$base"; then
		start="origin/$base"
	else
		start="$base"
		echo "NOTE: origin/$base does not exist; branching from local $base. Push $base before open-pr.sh." >&2
	fi
	git -C "$SITE_REPO_DIR" worktree add --quiet -b "$branch" "$WORK" "$start"
	echo "MODE=worktree"
else
	git clone --quiet "git@github.com:$SITE_GH_REPO.git" "$WORK"
	if git -C "$WORK" cat-file -e "origin/master:content/projects/_index.md" 2>/dev/null; then
		base=master
	else
		base=redesign
	fi
	git -C "$WORK" checkout --quiet -b "$branch" "origin/$base"
	echo "MODE=clone"
fi

mkdir -p "$WORK/content/projects/$slug"
echo "WORKTREE=$WORK"
echo "BASE=$base"
echo "BRANCH=$branch"
echo "POST_DIR=$WORK/content/projects/$slug"
