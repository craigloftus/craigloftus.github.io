#!/usr/bin/env bash
# Build the site and sanity-check one project post.
# Usage: check.sh <worktree> <slug>
set -uo pipefail

wt="${1:-}"; slug="${2:-}"
if [[ -z "$wt" || -z "$slug" ]]; then echo "usage: check.sh <worktree> <slug>" >&2; exit 2; fi
dir="$wt/content/projects/$slug"
fail=0
warn() { echo "WARN  $*"; }
bad()  { echo "FAIL  $*"; fail=1; }
ok()   { echo "ok    $*"; }

[[ -f "$dir/index.md" ]] || { bad "missing $dir/index.md"; exit 1; }

# Front matter
fm=$(awk 'NR==1 && $0!="---"{exit} NR>1 && $0=="---"{exit} NR>1{print}' "$dir/index.md")
for key in title date summary; do
	grep -q "^$key:" <<<"$fm" && ok "front matter has $key" || bad "front matter missing $key"
done
grep -q "^placeholder:" <<<"$fm" && bad "front matter still has placeholder:"
grep -Eq "^pinned:|^weight:" <<<"$fm" && warn "pinned/weight set; Craig usually sets those by hand"
title=$(sed -n 's/^title: *"\{0,1\}\(.*[^"]\)"\{0,1\}$/\1/p' <<<"$fm" | head -1)
tw=$(wc -w <<<"$title" | tr -d ' ')
[[ $tw -le 5 ]] && ok "title is $tw words" || warn "title is $tw words (aim for at most 5): $title"
summary=$(sed -n 's/^summary: *"\{0,1\}\(.*[^"]\)"\{0,1\}$/\1/p' <<<"$fm" | head -1)
[[ "$summary" =~ ^[a-z] ]] && ok "summary starts lowercase" || warn "summary should start lowercase: $summary"
sw=$(wc -w <<<"$summary" | tr -d ' ')
[[ $sw -le 14 ]] || warn "summary is $sw words (aim for about 12)"

# Body
body=$(awk 'BEGIN{c=0} /^---$/{c++; next} c>=2{print}' "$dir/index.md")
words=$(sed -E 's/\{\{<[^>]*>\}\}//g' <<<"$body" | wc -w | tr -d ' ')
if   [[ $words -lt 100 ]]; then warn "body is $words words (aim for 120 to 350)"
elif [[ $words -gt 400 ]]; then warn "body is $words words (aim for 120 to 350)"
else ok "body is $words words"; fi
figs=$(grep -c '{{< *figure' <<<"$body")
[[ $figs -ge 1 ]] && ok "$figs figure shortcode(s) in body" || warn "no figures in the body; the cover alone is thin"
grep -q 'alt="' <<<"$body" || [[ $figs -eq 0 ]] || warn "a figure has no alt text"
grep -Eiq '\b(seamless|robust|powerful|blazing|leverag|delve|showcase|testament|cutting-edge|production-ready|excited to share|stay tuned)' <<<"$body" && warn "brag/AI-tell word found; see references/voice.md"
em=$(grep -o '—' "$dir/index.md" | wc -l | tr -d ' ')
[[ $em -eq 0 ]] && ok "no em dashes" || bad "$em em dash(es) in index.md; none allowed, rewrite with full stops or commas"
grep -Eq ' -- | – ' "$dir/index.md" && warn "spaced hyphen or en dash used as a dash; rewrite"

# Story
if [[ -f "$dir/story.json" ]]; then
	if python3 - "$dir" <<'PY2'
import json,os,sys
d=sys.argv[1]; bad=0
try: s=json.load(open(os.path.join(d,'story.json')))
except Exception as e: print("FAIL  story.json does not parse:",e); sys.exit(1)
steps=s.get('steps') or []
if not (2<=len(steps)<=8): print(f"WARN  story has {len(steps)} steps (aim for 3 to 6)")
for i,st in enumerate(steps,1):
    for k in ('image','alt','text'):
        if not st.get(k): print(f"FAIL  story step {i}: missing {k}"); bad=1
    img=st.get('image')
    if img and not os.path.exists(os.path.join(d,img)): print(f"FAIL  story step {i}: {img} not in post folder"); bad=1
    tap=st.get('tap')
    if tap is not None and not (isinstance(tap,list) and len(tap)==2 and all(isinstance(v,(int,float)) and 0<=v<=100 for v in tap)):
        print(f"FAIL  story step {i}: tap must be [x, y] percentages"); bad=1
    if i==len(steps) and tap is not None: print(f"WARN  story: last step has a tap; usually nothing left to press")
    if '—' in (st.get('text','')+st.get('alt','')): print(f"FAIL  story step {i}: em dash in text/alt"); bad=1
    if len(st.get('text','').split())>45: print(f"WARN  story step {i}: text is long ({len(st['text'].split())} words); it is a caption")
print(f"ok    story.json: {len(steps)} steps")
sys.exit(bad)
PY2
	then :; else fail=1; fi
	grep -q '{{< *story' "$dir/index.md" && ok "story shortcode present" || bad "story.json exists but index.md has no {{< story >}}"
	em=$(grep -o '—' "$dir/story.json" | wc -l | tr -d ' '); [[ $em -eq 0 ]] || bad "$em em dash(es) in story.json"
else
	grep -q '{{< *story' "$dir/index.md" && bad "index.md uses {{< story >}} but there is no story.json"
fi

# Images
cover=$(ls "$dir"/cover.* 2>/dev/null | head -1)
if [[ -n "$cover" ]]; then
	case "$cover" in
		*.svg) ok "cover is SVG: $(basename "$cover")" ;;
		*) dims=$(sips -g pixelWidth -g pixelHeight "$cover" 2>/dev/null | awk '/pixel/{printf "%s ", $2}')
		   set -- $dims
		   if [[ ${1:-0} -ge 1200 && ${2:-0} -ge 900 ]]; then ok "cover $(basename "$cover") is ${1}x${2}"; else warn "cover $(basename "$cover") is ${1:-?}x${2:-?}; aim for at least 1200x900"; fi ;;
	esac
else
	bad "no cover.* in $dir"
fi
for img in "$dir"/*.png "$dir"/*.jpg "$dir"/*.jpeg "$dir"/*.gif "$dir"/*.mp4; do
	[[ -e "$img" ]] || continue
	kb=$(( $(stat -f %z "$img") / 1024 ))
	name=$(basename "$img")
	if [[ "$img" == *.mp4 ]]; then [[ $kb -le 2048 ]] && ok "$name ${kb}KB" || warn "$name is ${kb}KB (keep video under 2MB)"
	else [[ $kb -le 320 ]] && ok "$name ${kb}KB" || warn "$name is ${kb}KB (aim under 300KB; sips -Z 1600, jpeg q80)"; fi
	[[ "$name" =~ ^(cover|fig-[a-z0-9-]+|step-[0-9]+-[a-z0-9-]+)\.[a-z0-9]+$ ]] || warn "$name: name images fig-<what>.<ext> or step-<n>-<what>.<ext>"
	grep -q "$name" "$dir/index.md" 2>/dev/null || grep -q "$name" "$dir/story.json" 2>/dev/null || [[ "$name" == cover.* ]] || warn "$name is not referenced from index.md or story.json"
done

# Build
out=$(mktemp -d)
if (cd "$wt" && hugo --quiet --gc --minify --destination "$out" >"$out.log" 2>&1); then
	page="$out/projects/$slug/index.html"
	if [[ -f "$page" ]]; then
		ok "hugo built; page at projects/$slug/"
		n=$(grep -o '<img' "$page" | wc -l | tr -d ' ')
		ok "$n <img> tag(s) in the rendered page"
		grep -q 'figure' "$page" || [[ $figs -eq 0 ]] || warn "figure shortcode did not render; check the syntax"
		[[ ! -f "$dir/story.json" ]] || grep -q 'class=story\b\|class="story"' "$page" && ok "story rendered" || { [[ ! -f "$dir/story.json" ]] || bad "story did not render"; }
	else
		bad "hugo built but $page is missing (draft? wrong slug?)"
	fi
else
	bad "hugo build failed:"; cat "$out.log"
fi
rm -rf "$out" "$out.log"

[[ $fail -eq 0 ]] && echo "CHECK PASSED ($words words, $figs figures)" || { echo "CHECK FAILED"; exit 1; }
