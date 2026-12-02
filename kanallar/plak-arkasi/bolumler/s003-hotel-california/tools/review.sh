#!/bin/bash
# Review sheets from the rendered film: bash tools/review.sh <tag>  → review/contact_<tag>.jpg (12 frames), review/strip_meaning_<tag>.jpg (one meaning screen), review/strip_signature_<tag>.jpg (the ending)
set -e
HERE=$(cd "$(dirname "$0")/.." && pwd); LIB=${LIB:-$HERE/../../../../animasyon/lemo-opuscar}; TAG=${1:-final}; V="$HERE/out/video.mp4"
DUR=$(python3 -c "import json;print(json.load(open('$HERE/script/lines.json'))['dur'])")   # film length incl. the end logo (timeline.json dur + fade.tail_beats; 2026-11-18)
TIMES=$(python3 -c "d=$DUR;print(' '.join(f'{d*(i+.5)/12:.2f}' for i in range(12)))")
# strip A: one meaning screen (bars 10–12: mirrors → champagne), every 0.4 s; strip B: the ending (the last two bars), every 0.2 s. Times come from the timeline.
STRIP_A=$(python3 -c "
import json;j=json.load(open('$HERE/timeline.json'));d=j['downbeats'];a=d[9]-0.4;b=d[12]-0.05
n=int((b-a)/0.4);print(' '.join(f'{a+0.4*i:.2f}' for i in range(n+1)))")
STRIP=$(python3 -c "
import json;j=json.load(open('$HERE/timeline.json'));d=j['downbeats'];a=d[j.get('bars',len(d)-1)-2]-0.4;b=json.load(open('$HERE/script/lines.json'))['dur']-0.05
n=int((b-a)/0.2);print(' '.join(f'{a+0.2*i:.2f}' for i in range(n+1)))")
D="$HERE/out/review_$TAG"; rm -rf "$D"; mkdir -p "$D" "$HERE/review"
for t in $TIMES $STRIP $STRIP_A; do nice -n 15 ffmpeg -v error -y -threads 2 -ss $t -i "$V" -frames:v 1 -q:v 3 "$D/t_$t.jpg"; done
cd "$LIB"
set --; for t in $TIMES; do set -- "$@" "$D/t_$t.jpg"; done; .venv/bin/python core/render/sheet.py "$HERE/review/contact_$TAG.jpg" "$@" --cols 6 --w 320
set --; for t in $STRIP; do set -- "$@" "$D/t_$t.jpg"; done; .venv/bin/python core/render/sheet.py "$HERE/review/strip_signature_$TAG.jpg" "$@" --cols 9 --w 210
set --; for t in $STRIP_A; do set -- "$@" "$D/t_$t.jpg"; done; .venv/bin/python core/render/sheet.py "$HERE/review/strip_meaning_$TAG.jpg" "$@" --cols 9 --w 210
