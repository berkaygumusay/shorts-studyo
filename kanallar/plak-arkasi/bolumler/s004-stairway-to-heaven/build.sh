#!/bin/sh
# Stairway to Heaven (Şarkıların Hikâyeleri No. 003, stained-glass) — one command re-renders everything from timeline.json.
#   sh build.sh            full build: lines → events → checks → film → publish copy (+ voice) → cover → contact sheet → strips → previews
#   sh build.sh cover      publish/cover.jpg only (src/cover.js, index.html?cover=1); no film render
#   sh build.sh check      lines, events and the render-free checks only (gen_lines, beatcheck, factlint, textcheck, readcheck)
#   sh build.sh proxy      low-cost picture test: the film at 2 fps as stills → out/proxy.mp4 → motioncheck + black share
# Schedule: src/schedule.js. Without audio/voice/dur.json the G13 reading schedule of narration.json; with it the voice schedule (G15).
# Re-timing: replace timeline.json (beats[], downbeats[], dur) and run this again. No seconds live in the code.
# Load: nice -n 15, 2 render workers, ffmpeg -threads 2 (LEMO_FF_THREADS=2); never run two builds at once.
# Voice (G15, CLAUDE.md rule 9): when audio/voice/dur.json exists, publish/final.mp4 carries ONLY the narration voice
#   (tools/voice_track.py: each clip placed so its first word lands on its sentence beat, two-pass loudnorm −14 LUFS / TP −1.5,
#   48 kHz dual mono; AAC 192 kb/s here, the AAC priming (1024 samples) trimmed so the voice is not 21 ms late without an edit list).
#   tools/voicecheck.py checks the delivered file. VOICE=0 sh build.sh forces a silent publish copy.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
LIB=${LIB:-$ROOT/../../animasyon/lemo-opuscar}
export LIB
export LEMO_FF_THREADS=2                                           # render-time ffmpeg/x264 threads (engine patch in core/render/video.mjs)
[ -f "$LIB/core/render/video.mjs" ] || { echo "set LIB to the lemo-opuscar folder"; exit 1; }
SIZE="--size 1080x1920"
PY="$LIB/.venv/bin/python"
mkdir -p "$HERE/out" "$HERE/publish" "$HERE/review" "$HERE/preview"
# cover (2026-11-18): drawn on its own by src/cover.js (index.html?cover=1): no narration block, no künye, the title 10 % larger, the scene carried on
# to the foot of the frame. The film's first frame is not the cover any more and does not change. `sh build.sh cover` makes only this file.
make_cover() {
  ( cd "$LIB" && nice -n 15 node core/render/still.mjs "$HERE" 0.1 $SIZE --q 'cover=1' --out "$HERE/out/cover" >/dev/null )
  ffmpeg -v error -y -threads 2 -i "$HERE/out/cover/t_0.1.jpg" -q:v 2 "$HERE/publish/cover.jpg"
}
[ "$1" = "cover" ] && { make_cover; echo "cover: $HERE/publish/cover.jpg"; exit 0; }
FADE_T0() { python3 -c "import json;print(json.load(open('$HERE/script/lines.json')).get('fade',{}).get('t0',1e9))"; }

node "$HERE/tools/gen_lines.mjs"                                   # narration.json + texts.json + timeline.json [+ voice] → script/lines.json
# the film's length (proxy range, AAC/mux -t, contact sheet): script/lines.json dur = timeline.json dur + narration.json fade.tail_beats
# (2026-11-18: the end logo holds ~2 s; was timeline.json dur, which would cut the film back to the end of its last bar)
DURS=$(python3 -c "import json;print(json.load(open('$HERE/script/lines.json'))['dur'])")
cd "$LIB"

if [ "$1" = "proxy" ]; then
  # 2 fps stills of the whole film → a small proxy video, encoded like the publish copy; motioncheck reads it at 2 fps
  rm -rf "$HERE/out/proxy"; mkdir -p "$HERE/out/proxy"
  nice -n 15 node core/render/still.mjs "$HERE" --range "0:$DURS:0.5" $SIZE --out "$HERE/out/proxy" >/dev/null
  ls "$HERE/out/proxy"/t_*.jpg | python3 -c "
import sys,re;fs=sorted(sys.stdin.read().splitlines(),key=lambda f:float(re.search(r't_([0-9.]+)\.jpg',f).group(1)))
open('$HERE/out/proxy/list.txt','w').write(''.join(f\"file '{f}'\nduration 0.5\n\" for f in fs))"
  nice -n 15 ffmpeg -v error -y -threads 2 -f concat -safe 0 -i "$HERE/out/proxy/list.txt" -r 2 \
    -vf "scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p" \
    -c:v libx264 -preset veryfast -crf 20 "$HERE/out/proxy.mp4"
  python3 "$ROOT/../../animasyon/araclar/pa/motioncheck.py" "$HERE" --video out/proxy.mp4 || true
  F=$(FADE_T0)
  nice -n 15 ffmpeg -threads 2 -i "$HERE/out/proxy.mp4" -vf blackdetect=d=0.03:pix_th=0.08 -an -f null - 2>&1 | grep -o "black_start:[0-9.]*" | cut -d: -f2 | python3 -c "
import sys;s=[float(x) for x in sys.stdin.read().split()];f=$F
print('proxy blackdetect outside the fade:', [x for x in s if x < f-0.5] or 'none', '| in the fade:', [x for x in s if x >= f-0.5] or 'none')"
  rm -rf "$HERE/out/proxy"
  exit 0
fi

node core/render/events.mjs "$HERE" $SIZE                          # window.EV (same timeline) → events.json
python3 "$ROOT/../../animasyon/araclar/pa/beatcheck.py" "$HERE" --map timeline.json --sub 2
python3 "$ROOT/../../animasyon/araclar/pa/factlint.py" "$HERE"
nice -n 15 node "$ROOT/../../animasyon/araclar/pa/textcheck.mjs" "$HERE"
nice -n 15 node core/render/readcheck.mjs "$HERE" $SIZE
[ "$1" = "check" ] && { echo "checks ok"; exit 0; }

nice -n 15 node core/render/video.mjs "$HERE" --fps 30 --workers 2 $SIZE --out "$HERE/out/video.mp4"
# publish copy: limited range BT.709 (accurate swscale rounding: without it colours drift ~1–3 levels), closed 2 s GOP, no edit list,
# moov first (Meta Reels spec). Silent unless VOICE_MUX=1 (then the voice track only).
VF="scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709"
X264="-c:v libx264 -preset slow -crf 17 -maxrate 16M -bufsize 32M -g 60 -keyint_min 60 -sc_threshold 0 -bf 0 -profile:v high -level 4.1 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -r 30"
nice -n 15 ffmpeg -v error -y -threads 2 -i "$HERE/out/video.mp4" -an -vf "$VF" $X264 -movflags +faststart -use_editlist 0 "$HERE/publish/final.mp4"
AUDIO_WANT=0
if [ "${VOICE:-1}" = 1 ] && [ -f "$HERE/audio/voice/dur.json" ]; then
  "$PY" "$HERE/tools/voice_track.py" "$HERE" "$HERE/out/voice.wav"     # placement table + loudnorm (exit 1 on a misplaced clip)
  # audio starts at 0 in file time (the song is laid from file t = 0 in Instagram; first words on their beats in file time).
  # 2026-11-17 (v2): -bf 0 above, so the first picture is presented at t = 0 like the voice (was 2 frames late with B-frames, ctts).
  # 2026-11-17 (v2): AAC encoded on its own (ADTS) and then stream-copied in: encoding AAC inside the mux started its packets at −1024
  # samples and the mp4 muxer (no edit list) then shifted every track by +21.3 ms (picture frames 0, 0.0547, 0.0880 …; measured).
  nice -n 15 ffmpeg -v error -y -threads 2 -i "$HERE/out/voice.wav" -af "atrim=start_sample=1024,asetpts=PTS-STARTPTS,apad" \
    -c:a aac -b:a 192k -ar 48000 -ac 2 -t "$DURS" "$HERE/out/voice.aac"
  nice -n 15 ffmpeg -v error -y -threads 2 -i "$HERE/publish/final.mp4" -i "$HERE/out/voice.aac" -map 0:v -map 1:a -c:v copy -c:a copy -t "$DURS" \
    -movflags +faststart -use_editlist 0 "$HERE/out/final_av.mp4"
  mv "$HERE/out/final_av.mp4" "$HERE/publish/final.mp4"; rm -f "$HERE/out/voice.aac"
  AUDIO_WANT=1
fi
TAGS=$(ffprobe -v error -select_streams v:0 -show_entries stream=pix_fmt,color_range,color_space,color_primaries,color_transfer -of csv=p=0 "$HERE/publish/final.mp4")
echo "colour tags: $TAGS"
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
NA=$(ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$HERE/publish/final.mp4" | grep -c . || true)
echo "audio streams in final.mp4: $NA (want $AUDIO_WANT)"
[ "$NA" = "$AUDIO_WANT" ] || { echo "ERROR: final.mp4 audio streams $NA, want $AUDIO_WANT"; exit 1; }
[ "$AUDIO_WANT" = 1 ] && python3 "$HERE/tools/voicecheck.py" "$HERE"     # one stream, −14 ± 1 LUFS, TP ≤ −1, first words on their beats
# black frames: the film ends by going down to the dark ground on purpose (script/lines.json fade.t0, from the schedule).
# A black stretch counts as an error unless it starts inside the closing fade window (fade.t0 − 1 frame … end).
F=$(FADE_T0)
nice -n 15 ffmpeg -threads 2 -i "$HERE/publish/final.mp4" -vf blackdetect=d=0.03:pix_th=0.08 -an -f null - 2>&1 | grep -o "black_start:[0-9.]*" | cut -d: -f2 > "$HERE/out/blackdetect.txt" || true
BLACK=$(python3 -c "
f=$F;s=[float(x) for x in open('$HERE/out/blackdetect.txt').read().split()]
bad=[x for x in s if x < f-1/30];print(len(bad),' '.join(f'{x:.2f}' for x in bad),'| in the fade window:',' '.join(f'{x:.2f}' for x in s if x>=f-1/30) or 'none')")
echo "blackdetect (outside the fade window from $F s): $BLACK"
[ "${BLACK%% *}" = "0" ] || { echo "ERROR: black frames outside the closing fade ($BLACK)"; exit 1; }
FREEZE=$(nice -n 15 ffmpeg -threads 2 -i "$HERE/publish/final.mp4" -vf freezedetect=n=0.001:d=2 -an -f null - 2>&1 | grep -o "freeze_start: [0-9.]*" | tr '\n' ' ' || true)
[ -z "$FREEZE" ] && echo "freezedetect: no frozen stretch ≥ 2 s" || echo "WARN freezedetect (≥ 2 s still): $FREEZE"
python3 "$ROOT/../../animasyon/araclar/pa/motioncheck.py" "$HERE"                       # picture tempo (G14), the closing fade not measured
# cover (make_cover, above: src/cover.js, not a film frame); contact sheet = 12 frames spread over the film
make_cover
TIMES=$(python3 -c "d=$DURS;print(' '.join(f'{d*(i+.5)/12:.2f}' for i in range(12)))")
rm -rf "$HERE/out/contact"; nice -n 15 node core/render/still.mjs "$HERE" $TIMES $SIZE --out "$HERE/out/contact" >/dev/null
set --; for t in $TIMES; do set -- "$@" "$HERE/out/contact/t_$t.jpg"; done; "$PY" core/render/sheet.py "$HERE/review/contact.jpg" "$@" --cols 6 --w 360
# review strips: the block after each sentence has landed; the closing fade; 0.2 s strips of the key actions (times from lines.json)
STRIP_B=$(python3 -c "
import json;L=json.load(open('$HERE/script/lines.json'));b=[l for l in L['lines'] if l['kind']=='narration']
print(' '.join(f\"{min(l['t0']+1.0,l['t1']-0.05):.2f}\" for l in b))")
STRIP_F=$(python3 -c "
import json;f=json.load(open('$HERE/script/lines.json'))['fade'];d=$DURS;a,b=f['t0'],f['t1']
print(' '.join(f'{x:.2f}' for x in [a-0.2,a+(b-a)*.3,a+(b-a)*.6,b+.05,d-0.05]))")
rm -rf "$HERE/out/strips"; nice -n 15 node core/render/still.mjs "$HERE" $STRIP_B $STRIP_F $SIZE --out "$HERE/out/strips" >/dev/null
set --; for t in $STRIP_B; do set -- "$@" "$HERE/out/strips/t_$t.jpg"; done; "$PY" core/render/sheet.py "$HERE/review/strip_block.jpg" "$@" --cols 11 --w 300
set --; for t in $STRIP_F; do set -- "$@" "$HERE/out/strips/t_$t.jpg"; done; "$PY" core/render/sheet.py "$HERE/review/strip_fade.jpg" "$@" --cols 5 --w 360
for K in s4b s6; do                                                 # 0.2 s strips: the signature (drum → one voice) and the ending
  RNG=$(python3 -c "
import json;L={l['id']:l for l in json.load(open('$HERE/script/lines.json'))['lines']};l=L['$K'];a=l['t0'];b=l['t1'] if '$K'=='s4b' else min(l['t1']+1.5,$DURS)
import math;n=min(30,int((b-a)/0.2));s=max(0.2,round((b-a)/n/0.2)*0.2);print(' '.join(f'{a+i*s:.2f}' for i in range(n)))")
  rm -rf "$HERE/out/strip_$K"; nice -n 15 node core/render/still.mjs "$HERE" $RNG $SIZE --out "$HERE/out/strip_$K" >/dev/null
  set --; for t in $RNG; do set -- "$@" "$HERE/out/strip_$K/t_$t.jpg"; done; "$PY" core/render/sheet.py "$HERE/review/strip_$K.jpg" "$@" --cols 10 --w 216
done
# LOCAL previews (never in publish/): the film (+ voice) + the user's recording cut from song_start, about 10 dB under the voice;
# a 720p copy for the phone (< 30 MiB)
if [ -f "$HERE/audio/song.mp3" ]; then
  SS=$(python3 -c "import json;print(json.load(open('$HERE/timeline.json')).get('song_start',0))")
  if [ "$AUDIO_WANT" = 1 ]; then
    nice -n 15 ffmpeg -v error -y -threads 2 -i "$HERE/publish/final.mp4" -ss "$SS" -i "$HERE/audio/song.mp3" -filter_complex \
      "[1:a]loudnorm=I=-24:TP=-3,aresample=48000,aformat=channel_layouts=stereo[s];[0:a][s]amix=inputs=2:duration=first:normalize=0[a]" \
      -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k "$HERE/preview/sync_preview.mp4"
  else
    nice -n 15 ffmpeg -v error -y -threads 2 -i "$HERE/publish/final.mp4" -ss "$SS" -i "$HERE/audio/song.mp3" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -shortest "$HERE/preview/sync_preview.mp4"
  fi
  nice -n 15 ffmpeg -v error -y -threads 2 -i "$HERE/preview/sync_preview.mp4" -vf "scale=720:1280:flags=lanczos" -c:v libx264 -preset medium -crf 23 -maxrate 3M -bufsize 6M -c:a copy "$HERE/preview/sync_preview_small.mp4"
  echo "local previews (voice + the song from song_start=$SS s, ~10 dB under): preview/sync_preview.mp4 · preview/sync_preview_small.mp4 ($(du -m "$HERE/preview/sync_preview_small.mp4" | cut -f1) MiB)"
fi
rm -rf "$HERE/out/video.mp4" "$HERE/out/voice.wav" "$HERE/out/contact" "$HERE/out/strips" "$HERE/out/strip_s4b" "$HERE/out/strip_s6" "$HERE/out/cover"   # no large intermediates left behind
echo "done: publish/final.mp4 (voice only, or silent) · cover.jpg · review/contact.jpg · review/strip_*.jpg"
