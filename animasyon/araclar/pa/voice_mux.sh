#!/bin/sh
# Kullanım: sh tools/voice_mux.sh <bölüm> [yerel şarkı dosyası]
# publish/final.mp4 sessiz olmalı. Şarkı girdisi yalnız yerel önizlemeye bağlanır.
set -eu
EP=$(cd "$1" && pwd)
T=$(cd "$(dirname "$0")" && pwd)
PY="$T/../../lemo-opuscar/.venv/bin/python"
F="$EP/publish/final.mp4"
SONG=${2:-}
if [ -z "$SONG" ]; then
  for ext in mp3 m4a aac wav flac; do
    if [ -f "$EP/audio/song.$ext" ]; then SONG="$EP/audio/song.$ext"; break; fi
  done
fi
if [ -n "$SONG" ] && [ ! -f "$SONG" ]; then
  echo "voice_mux: yerel şarkı dosyası bulunamadı" >&2
  exit 1
fi

AST=$(ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$F")
if [ -n "$AST" ]; then echo "voice_mux: final.mp4 zaten ses taşıyor (önce sessiz kodlama)"; exit 1; fi
mkdir -p "$EP/out" "$EP/preview"
WORK=$(mktemp -d "$EP/out/voice-mux.XXXXXX")
trap 'rm -rf "$WORK"' 0
trap 'exit 1' HUP INT TERM

# B-kare olmayan görüntü ve ADTS ses ayrı ayrı sıfırdan başlar. MP4 edit list kullanmaz.
VST=$(ffprobe -v error -select_streams v:0 -show_entries stream=start_time -of csv=p=0 "$F")
"$PY" -c 'import sys; sys.exit(abs(float(sys.argv[1])) >= 1e-6)' "$VST" ||
  { echo "voice_mux: final.mp4 görüntüsü $VST s anında başlıyor"; exit 1; }
nice -n 15 "$PY" "$T/voice_track.py" "$EP" "$WORK/voice.wav"
DURS=$("$PY" -c 'import json, sys; print(json.load(open(sys.argv[1]))["dur"])' "$EP/script/lines.json")
nice -n 15 ffmpeg -v error -y -threads 2 -i "$WORK/voice.wav" -af "atrim=start_sample=1024,asetpts=PTS-STARTPTS,apad" \
  -c:a aac -b:a 192k -ar 48000 -ac 2 -t "$DURS" "$WORK/voice.aac"
nice -n 15 ffmpeg -v error -y -threads 2 -i "$F" -i "$WORK/voice.aac" -map 0:v -map 1:a -c:v copy -c:a copy -t "$DURS" \
  -movflags +faststart -use_editlist 0 "$WORK/final_av.mp4"

"$PY" -c '
import json, subprocess, sys
packets = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
  "packet=pts_time", "-read_intervals", "%+#8", "-of", "json", sys.argv[1]])
pts = sorted(float(p["pts_time"]) for p in json.loads(packets)["packets"])[:4]
ok = bool(pts) and all(abs(x-i/30) < 1e-4 for i, x in enumerate(pts))
print("voice_mux: first picture pts", " ".join(f"{x:.4f}" for x in pts), "ok" if ok else "BAD")
sys.exit(not ok)' "$WORK/final_av.mp4"

LOG="$WORK/voicecheck.log"
kod=0
"$PY" "$T/voicecheck.py" "$EP" "$WORK/final_av.mp4" >"$LOG" 2>&1 || kod=$?
cat "$LOG"
durum=gecti
[ "$kod" -eq 0 ] || durum=kaldi
printf 'PA_KONTROL voicecheck %s %s\n' "$durum" "$(tail -n 2 "$LOG" | tr '\n' ' ')"
[ "$kod" -eq 0 ] || exit "$kod"

if [ -n "$SONG" ]; then
  SS=$("$PY" -c 'import json, sys; print(json.load(open(sys.argv[1])).get("song_start", 0))' "$EP/timeline.json")
  nice -n 15 ffmpeg -v error -y -threads 2 -i "$WORK/final_av.mp4" -ss "$SS" -i "$SONG" -filter_complex \
    "[1:a]loudnorm=I=-24:TP=-3,aresample=48000,aformat=channel_layouts=stereo[s];[0:a][s]amix=inputs=2:duration=first:normalize=0[a]" \
    -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k "$WORK/sync_preview.mp4"
  if [ "$#" -eq 1 ]; then
    nice -n 15 ffmpeg -v error -y -threads 2 -i "$WORK/sync_preview.mp4" -vf "scale=720:1280:flags=lanczos" \
      -c:v libx264 -preset medium -crf 23 -maxrate 3M -bufsize 6M -c:a copy "$WORK/sync_preview_small.mp4"
    mv "$WORK/sync_preview_small.mp4" "$EP/preview/"
  fi
  mv "$WORK/sync_preview.mp4" "$EP/preview/"
  echo "yerel önizleme: preview/sync_preview.mp4"
fi
mv "$WORK/final_av.mp4" "$F"
