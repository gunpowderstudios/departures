#!/bin/sh
# Rebuilds the dot-matrix fonts, doto-400.ttf and doto-400-mixed.ttf. See README.md.
set -e
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
out=${1:-$repo}
tmp=$(mktemp -d)
trap 'rm -r "$tmp"' EXIT
# Starting point: the earlier version of our Doto, kept in git history.
git -C "$repo" show 66a99aa:doto-400-mixed.ttf > "$tmp/start.ttf"
python3 "$here/1-round-dots.py" "$tmp/start.ttf" "$tmp/round.ttf" 72
python3 "$here/2-widths-and-shapes.py" "$tmp/round.ttf" "$out/doto-400-mixed.ttf"
python3 "$here/3-capitals.py" "$out/doto-400-mixed.ttf" "$out/doto-400.ttf"
