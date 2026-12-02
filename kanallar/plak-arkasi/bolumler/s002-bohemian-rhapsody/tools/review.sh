#!/bin/sh
# Review sheets from stills (no video render): sh tools/review.sh <tag>
#   review/<tag>_contact.jpg (12 frames over the film) and 0.2 s strips of the key actions, times from timeline.json (beats);
#   film length from script/lines.json dur (= timeline.json dur + narration.json fade.tail_beats, the end logo; 2026-11-18):
#   v2: one strip per picture change / key action (bars in the strip lines below), the ending (17.2 → end).
set -e
HERE=$(cd "$(dirname "$0")/.." && pwd); LIB=${LIB:-$HERE/../../../../animasyon/lemo-opuscar}; TAG=${1:-r}; PY="$LIB/.venv/bin/python"
D="$HERE/out/review_$TAG"; rm -rf "$D"; mkdir -p "$D" "$HERE/review"
rng() { python3 -c "
import json,sys;j=json.load(open('$HERE/timeline.json'));b=j['beats'];d=j['downbeats'];F=json.load(open('$HERE/script/lines.json'))['dur']
at=lambda bar,beat: (lambda p:(b[int(p)]+(b[int(p)+1]-b[int(p)])*(p-int(p))) if p<len(b)-1 else F)(bar*4-4+beat-1)
a,z=at($1,$2),min(at($3,$4),F-.02);n=int((z-a)/0.2);print(' '.join(f'{a+.2*i:.2f}' for i in range(n+1)))"; }
cd "$LIB"
set --; for t in $T; do set -- "$@" "$D/$name/t_$t.jpg"; done; strip() { name=$1; shift; T=$(rng "$@"); nice -n 15 node core/render/still.mjs "$HERE" $T --size 1080x1920 --out "$D/$name" >/dev/null; "$PY" core/render/sheet.py "$HERE/review/${TAG}_strip_$name.jpg" "$@" --cols 9 --w 220; }
DUR=$(python3 -c "import json;print(json.load(open('$HERE/script/lines.json'))['dur'])")   # film length incl. the end logo
TIMES=$(python3 -c "d=$DUR;print(' '.join(f'{d*(i+.5)/12:.2f}' for i in range(12)))")
nice -n 15 node core/render/still.mjs "$HERE" $TIMES --size 1080x1920 --out "$D/contact" >/dev/null
set --; for t in $TIMES; do set -- "$@" "$D/contact/t_$t.jpg"; done; "$PY" core/render/sheet.py "$HERE/review/${TAG}_contact.jpg" "$@" --cols 6 --w 330
strip hook 1 1 2 3
strip split 2 3.5 3 4.5
strip crown 4 1.5 5 3.5
strip ribbon 5 4.5 7 2
strip dolly 7 3 8 2
strip confess 8 1 9 2
strip door 9 2 10 4.5
strip opera 10 4 11 4
strip rock 12 3 13 3
strip piano 14 1 15 4
strip ghost 15 4 16 4
strip end 17 2 19 3                                  # 19.3 = film end (2 tail beats after bar 18: the end logo); clamped to lines.json dur
