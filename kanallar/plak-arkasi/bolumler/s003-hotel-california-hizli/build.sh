#!/bin/sh
# Hotel California (Şarkıların Hikâyeleri No. 001) — one command re-renders everything from timeline.json.
#   sh build.sh            full build: lines → events → checks → film → publish copy (+ voice only, tools/voice_mux.sh) → cover → contact sheet
#   sh build.sh cover      publish/cover.jpg only (src/cover.js, index.html?cover=1); no film render
#   sh build.sh check      lines, events and the four checks only (no film render)
# Re-timing: replace timeline.json (beats[], downbeats[], dur) and run this again. No seconds live in the code.
# Load: nice -n 15, 2 render workers, ffmpeg -threads 2; never run two builds at once.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
LIB=${LIB:-$ROOT/../../animasyon/lemo-opuscar}
export LIB
export LEMO_FF_THREADS=2                                           # render-time ffmpeg/x264 threads (engine patch in core/render/video.mjs)
[ -f "$LIB/core/render/video.mjs" ] || { echo "set LIB to the lemo-opuscar folder"; exit 1; }
SIZE="--size 1080x1920"
mkdir -p "$HERE/out" "$HERE/publish" "$HERE/review" "$HERE/stills"
# cover (2026-11-18): drawn on its own by src/cover.js (index.html?cover=1): no narration block, no künye, the title 10 % larger, the scene carried on
# to the foot of the frame. The film's first frame is not the cover any more and does not change. `sh build.sh cover` makes only this file.
make_cover() {
  ( cd "$LIB" && nice -n 15 node core/render/still.mjs "$HERE" 0.1 $SIZE --q 'cover=1' --out "$HERE/out/cover" >/dev/null )
  ffmpeg -v error -y -threads 2 -i "$HERE/out/cover/t_0.1.jpg" -q:v 2 "$HERE/publish/cover.jpg"
}
[ "$1" = "cover" ] && { make_cover; echo "cover: $HERE/publish/cover.jpg"; exit 0; }

node "$HERE/tools/gen_lines.mjs"                                   # narration.json + texts.json + timeline.json → script/lines.json
cd "$LIB"
node core/render/events.mjs "$HERE" $SIZE                          # window.EV (same timeline) → events.json
python3 "$ROOT/../../animasyon/araclar/pa/beatcheck.py" "$HERE" --map timeline.json --sub 2
python3 "$ROOT/../../animasyon/araclar/pa/factlint.py" "$HERE"
nice -n 15 node "$ROOT/../../animasyon/araclar/pa/textcheck.mjs" "$HERE"
# readcheck (hızlı sürüm pilotu, 2026-11-21): the user relaxed G13 for VOICED sentences in this pilot (the voice carries the text), so the
# narration rows are expected to be shorter than readcheck's rule. readcheck itself is unchanged; its full output is kept in out/readcheck.txt.
# The build goes on only if every BAD line is a narration row (id <sentence>.<row>); any other BAD (title, sign, künye, logo) still stops it.
set +e; nice -n 15 node core/render/readcheck.mjs "$HERE" $SIZE > "$HERE/out/readcheck.txt" 2>&1; RC=$?; set -e
python3 - "$HERE" "$RC" <<'PY' || exit 1
import json, re, sys
ep, rc = sys.argv[1], int(sys.argv[2]); out = open(ep + '/out/readcheck.txt').read().splitlines()
rows = {f"{l['id']}.{j + 1}" for l in json.load(open(ep + '/script/narration.json'))['lines'] for j in range(len(l['rows']))}
bad = [x for x in out if x.startswith('BAD')]; other = [x for x in bad if x.split()[1] not in rows]
ok = sum(x.startswith('OK') for x in out); pas = sum(x.startswith('--') for x in out)
print(f'readcheck: exit {rc} · {ok} OK · {len(bad)} BAD ({len(bad) - len(other)} narration rows, pilot rule; {len(other)} other) · {pas} pass → out/readcheck.txt')
for x in other: print('  ' + x)
sys.exit(0 if rc in (0, 1) and not other else 1)
PY
[ "$1" = "check" ] && { echo "checks ok"; exit 0; }

nice -n 15 node core/render/video.mjs "$HERE" --fps 30 --workers 2 $SIZE --out "$HERE/out/video.mp4"
# publish copy: silent (no audio stream), no B-frames (first picture at t = 0, see the A/V check below), limited range BT.709 (accurate swscale rounding: without it colours drift ~1–3 levels), closed 2 s GOP, no edit list, moov first (Meta Reels spec)
nice -n 15 ffmpeg -v error -y -threads 2 -i "$HERE/out/video.mp4" -an \
  -vf "scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709" \
  -c:v libx264 -preset slow -crf 17 -maxrate 16M -bufsize 32M -g 60 -keyint_min 60 -sc_threshold 0 -bf 0 -profile:v high -level 4.1 \
  -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -r 30 -movflags +faststart -use_editlist 0 "$HERE/publish/final.mp4"
TAGS=$(ffprobe -v error -select_streams v:0 -show_entries stream=pix_fmt,color_range,color_space,color_primaries,color_transfer -of csv=p=0 "$HERE/publish/final.mp4")
[ "$TAGS" = "yuv420p,tv,bt709,bt709,bt709" ] || { echo "ERROR: final.mp4 colour tags: $TAGS"; exit 1; }
python3 -c "import sys;sys.exit(b'elst' in open('$HERE/publish/final.mp4','rb').read(4096))" || { echo "ERROR: final.mp4 has an edit list"; exit 1; }
# A/V (2026-11-17, batch re-render v2): x264 B-frames without an edit list presented the first picture at 2 frames (0.0667 s, ctts),
# so the picture ran 2 frames behind the voice (placed in file time from 0). -bf 0: no reordering, no composition offset, the first
# picture is presented at t = 0. Checked here: video start_time and the earliest pts must both be 0.
AV=$(python3 -c "
import subprocess,json
f='$HERE/publish/final.mp4'
st=json.loads(subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=start_time,has_b_frames','-of','json',f],capture_output=True,text=True).stdout)['streams'][0]
p=subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','packet=pts_time','-read_intervals','%+#8','-of','csv=p=0',f],capture_output=True,text=True).stdout.split()
s,b=st['start_time'],st['has_b_frames'];p=sorted(float(x) for x in p)[:4];print(s, b, ok:=int(abs(float(s))<1e-6 and all(abs(x-i/30)<1e-4 for i,x in enumerate(p))), *[f'{x:.4f}' for x in p])")
echo "video start_time / has_b_frames / ok / first pts: $AV"
[ "$(echo "$AV" | cut -d' ' -f3)" = "1" ] || { echo "ERROR: final.mp4 picture does not start at t = 0 on the 1/30 grid ($AV)"; exit 1; }
if ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$HERE/publish/final.mp4" | grep -q .; then echo "ERROR: final.mp4 has an audio stream"; exit 1; fi
# G15 (2026-11-17): seslendirme varsa sessiz kodlamaya yalnız anlatım sesi eklenir (+ voicecheck + yerel şarkılı önizlemeler)
VOICED=
if [ -f "$HERE/audio/voice/dur.json" ]; then cp "$HERE/publish/final.mp4" "$HERE/out/final_silent.mp4"; sh "$HERE/../../tools/voice_mux.sh" "$HERE" || exit 1; VOICED=1; fi
# black frames: v7 ends by going down to the dark ink on purpose (narration.json "fade" → script/lines.json fade.t0, from timeline.json).
# A black stretch counts as an error unless it starts inside the film's last fade window (fade.t0 − 1 frame … end); every other one fails.
FADE_T0=$(python3 -c "import json;print(json.load(open('$HERE/script/lines.json')).get('fade',{}).get('t0',1e9))")
nice -n 15 ffmpeg -threads 2 -i "$HERE/publish/final.mp4" -vf blackdetect=d=0.03:pix_th=0.08 -an -f null - 2>&1 | grep -o "black_start:[0-9.]*" | cut -d: -f2 > "$HERE/out/blackdetect.txt" || true
BLACK=$(python3 -c "
f=$FADE_T0;s=[float(x) for x in open('$HERE/out/blackdetect.txt').read().split()]
bad=[x for x in s if x < f-1/30];print(len(bad),' '.join(f'{x:.2f}' for x in bad),'| in the fade window:',' '.join(f'{x:.2f}' for x in s if x>=f-1/30) or 'none')")
echo "blackdetect (outside the fade window from $FADE_T0 s): $BLACK"
[ "${BLACK%% *}" = "0" ] || { echo "ERROR: black frames outside the closing fade ($BLACK)"; exit 1; }
# frozen stretches (report only: a hold can be intended, but ≥ 2 s without any change is worth a look)
FREEZE=$(nice -n 15 ffmpeg -threads 2 -i "$HERE/publish/final.mp4" -vf freezedetect=n=0.001:d=2 -an -f null - 2>&1 | grep -o "freeze_start: [0-9.]*" | tr '\n' ' ' || true)
[ -z "$FREEZE" ] && echo "freezedetect: no frozen stretch ≥ 2 s" || echo "WARN freezedetect (≥ 2 s still): $FREEZE"
# picture tempo (G14): default thresholds, the closing fade (fade.t0 →) is not measured
python3 "$ROOT/../../animasyon/araclar/pa/motioncheck.py" "$HERE"
# cover (make_cover, above: src/cover.js, not a film frame); contact sheet = 12 frames spread over the film (times derived from the duration)
make_cover
# 2026-11-18: the film's length is script/lines.json dur (timeline.json dur + narration.json fade.tail_beats: the logo holds ~2 s)
DUR=$(python3 -c "import json;print(json.load(open('$HERE/script/lines.json'))['dur'])")
TIMES=$(python3 -c "d=$DUR;print(' '.join(f'{d*(i+.5)/12:.2f}' for i in range(12)))")
rm -rf "$HERE/out/contact"; nice -n 15 node core/render/still.mjs "$HERE" $TIMES $SIZE --out "$HERE/out/contact" >/dev/null
set --; for t in $TIMES; do set -- "$@" "$HERE/out/contact/t_$t.jpg"; done; "$LIB/.venv/bin/python" core/render/sheet.py "$HERE/review/contact.jpg" "$@" --cols 6 --w 360
# LOCAL preview with the song (never in publish/): the silent film + the recording cut from song_start. Only if audio/song.mp3 is there.
if [ -z "$VOICED" ] && [ -f "$HERE/audio/song.mp3" ]; then
  mkdir -p "$HERE/preview"
  SS=$(python3 -c "import json;print(json.load(open('$HERE/timeline.json')).get('song_start',0))")
  nice -n 15 ffmpeg -v error -y -threads 2 -i "$HERE/publish/final.mp4" -ss "$SS" -i "$HERE/audio/song.mp3" -map 0:v -map 1:a -c:v copy -c:a aac -shortest "$HERE/preview/sync_preview.mp4"
  echo "local preview (with the song, song_start=$SS s): $HERE/preview/sync_preview.mp4"
fi
# review strips (v8): the block after each of the 15 sentences has landed, and the closing fade (times from script/lines.json)
STRIP_B=$(python3 -c "
import json;L=json.load(open('$HERE/script/lines.json'));b=[l for l in L['lines'] if l['kind']=='narration']
print(' '.join(f\"{(l['t0']+l['t1'])/2:.2f}\" for l in b))")
STRIP_F=$(python3 -c "
import json;f=json.load(open('$HERE/script/lines.json'))['fade'];d=json.load(open('$HERE/script/lines.json'))['dur'];a,b=f['t0'],f['t1']
print(' '.join(f'{x:.2f}' for x in [a-0.2,a+(b-a)*.3,a+(b-a)*.6,b+.05,d-0.05]))")
rm -rf "$HERE/out/strips"; nice -n 15 node core/render/still.mjs "$HERE" $STRIP_B $STRIP_F $SIZE --out "$HERE/out/strips" >/dev/null
set --; for t in $STRIP_B; do set -- "$@" "$HERE/out/strips/t_$t.jpg"; done; "$LIB/.venv/bin/python" core/render/sheet.py "$HERE/review/strip_block.jpg" "$@" --cols 15 --w 240
set --; for t in $STRIP_F; do set -- "$@" "$HERE/out/strips/t_$t.jpg"; done; "$LIB/.venv/bin/python" core/render/sheet.py "$HERE/review/strip_fade.jpg" "$@" --cols 5 --w 360
echo "done: $HERE/publish/final.mp4 (voice only, or silent without audio/voice/dur.json) · cover.jpg · review/contact.jpg · review/strip_block.jpg · review/strip_fade.jpg"
