#!/bin/bash
# Hızlı sürüm pilotu review sheets from the delivered film: bash tools/review_hizli.sh [tag]   (default tag hizli_v1)
#   review/<tag>/contact.jpg     one frame per sentence (62 % into its time on screen; 15 frames) + the logo
#   review/<tag>/new_scenes.jpg  the four new pictures (s2c, y1a, y1b, s5c), 4 frames each across their sentence
#   review/<tag>/strip_<id>.jpg  0.2 s strips: every sentence change ±0.4 s (sweeps), and the ending (s5c → logo)
# Times come from script/lines.json (no seconds written here). Frames are cut from publish/final.mp4.
set -e
HERE=$(cd "$(dirname "$0")/.." && pwd); LIB=${LIB:-$HERE/../../../../animasyon/lemo-opuscar}; TAG=${1:-hizli_v1}; V="$HERE/publish/final.mp4"
D="$HERE/out/review_$TAG"; R="$HERE/review/$TAG"; rm -rf "$D"; mkdir -p "$D" "$R"
grab() { for t in "$@"; do [ -f "$D/t_$t.jpg" ] || nice -n 15 ffmpeg -v error -y -threads 2 -ss "$t" -i "$V" -frames:v 1 -q:v 3 "$D/t_$t.jpg"; done; }
sheet() { local out=$1 cols=$2 w=$3; shift 3; local F=(); for t in "$@"; do F+=("$D/t_$t.jpg"); done; "$LIB/.venv/bin/python" "$LIB/core/render/sheet.py" "$out" "${F[@]}" --cols "$cols" --w "$w" > /dev/null; }
PY="import json;L=json.load(open('$HERE/script/lines.json'));N=sorted([l for l in L['lines'] if l['kind']=='narration'],key=lambda l:l['t0']);by={l['id']:l for l in N}"
C=$(python3 -c "$PY;print(' '.join(f\"{l['t0']+0.62*(l['t1']-l['t0']):.2f}\" for l in N)+f\" {L['dur']-0.3:.2f}\")")
grab $C; sheet "$R/contact.jpg" 8 300 $C
NS=$(python3 -c "$PY;print(' '.join(f\"{by[i]['t0']+f*(by[i]['t1']-by[i]['t0']):.2f}\" for i in ['s2c','y1a','y1b','s5c'] for f in (.2,.45,.7,.95)))")
grab $NS; sheet "$R/new_scenes.jpg" 8 300 $NS
for i in $(python3 -c "$PY;print(' '.join(l['id'] for l in N[1:]))"); do
  S=$(python3 -c "$PY;t=by['$i']['t0'];print(' '.join(f'{t-0.4+0.2*k:.2f}' for k in range(6)))"); grab $S; sheet "$R/strip_$i.jpg" 6 200 $S
done
E=$(python3 -c "$PY;a=by['s5c']['t0'];b=L['dur']-0.05;n=int((b-a)/0.2);print(' '.join(f'{a+0.2*k:.2f}' for k in range(n+1)))"); grab $E; sheet "$R/strip_ending.jpg" 12 160 $E
rm -rf "$D"
echo "review: $R/contact.jpg · new_scenes.jpg · strip_<id>.jpg · strip_ending.jpg"
