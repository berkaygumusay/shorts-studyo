#!/bin/sh
# Seslendirmeyi (G15) sessiz publish/final.mp4'e ekler: anlatım izi → AAC → mux → voicecheck → yerel şarkılı önizlemeler.
# Kullanım: sh tools/voice_mux.sh <bölüm>     (publish/final.mp4 sessiz olmalı; audio/voice/{<id>.wav,dur.json,words.json} hazır)
# Yalnız anlatım sesi girer (müzik/şarkı yok). Şarkı yalnız preview/ altındaki yerel önizlemelere, sesin ~10 dB altında karışır.
set -e
EP=$(cd "$1" && pwd); T=$(cd "$(dirname "$0")" && pwd); PY="$T/../../lemo-opuscar/.venv/bin/python"   # animasyon/araclar/pa (2026-11-30 taşıma)
F="$EP/publish/final.mp4"
if ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$F" | grep -q .; then echo "voice_mux: final.mp4 zaten ses taşıyor (önce sessiz kodlama)"; exit 1; fi
mkdir -p "$EP/out" "$EP/preview"
# 2026-11-17: the voice is placed in file time from 0, so the picture must start at 0 too (encode with -bf 0: x264 B-frames without
# an edit list present the first picture at 2 frames = 0.0667 s, 2 frames behind the voice). Refuse a video that does not.
VST=$(ffprobe -v error -select_streams v:0 -show_entries stream=start_time -of csv=p=0 "$F")
python3 -c "import sys;sys.exit(0 if abs(float('$VST'))<1e-6 else 1)" || { echo "voice_mux: final.mp4 picture starts at $VST s, not 0 (encode with -bf 0)"; exit 1; }
nice -n 15 "$PY" "$T/voice_track.py" "$EP" "$EP/out/voice.wav"
DURS=$(python3 -c "import json;print(json.load(open('$EP/script/lines.json'))['dur'])")
# AAC ön dolgusu (1024 örnek) kesilir; edit list yok → ses dosya zamanında 0'dan başlar.
# 2026-11-17: AAC önce ayrı (ADTS) kodlanır, sonra iki iz kopyalanarak birleştirilir. AAC kodlayıcı mux içinde çalışınca paketleri
# −1024 örnekten başlar ve mp4 muxer (edit list yok) bütün izleri +21,3 ms kaydırıyordu: ilk kare 0'da kalırken sonraki kareler
# 21 ms geç (0, 0.0547, 0.0880 …). ADTS'te negatif zaman yok → kareler 0, 1/30, 2/30 …; ses sıfırdan, örnek örnek aynı (tık testiyle ölçüldü).
nice -n 15 ffmpeg -v error -y -threads 2 -i "$EP/out/voice.wav" -af "atrim=start_sample=1024,asetpts=PTS-STARTPTS,apad" \
  -c:a aac -b:a 192k -ar 48000 -ac 2 -t "$DURS" "$EP/out/voice.aac"
nice -n 15 ffmpeg -v error -y -threads 2 -i "$F" -i "$EP/out/voice.aac" -map 0:v -map 1:a -c:v copy -c:a copy -t "$DURS" \
  -movflags +faststart -use_editlist 0 "$EP/out/final_av.mp4"
mv "$EP/out/final_av.mp4" "$F"
python3 -c "
import subprocess,sys
p=subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','packet=pts_time','-read_intervals','%+#8','-of','csv=p=0','$F'],capture_output=True,text=True).stdout.split()
p=sorted(float(x) for x in p)[:4];ok=all(abs(x-i/30)<1e-4 for i,x in enumerate(p));print('voice_mux: first picture pts',' '.join(f'{x:.4f}' for x in p),'ok' if ok else 'BAD');sys.exit(0 if ok else 1)" || { echo "voice_mux: the picture's timestamps moved in the mux"; exit 1; }
python3 "$T/voicecheck.py" "$EP"
if [ -f "$EP/audio/song.mp3" ]; then
  SS=$(python3 -c "import json;print(json.load(open('$EP/timeline.json')).get('song_start',0))")
  nice -n 15 ffmpeg -v error -y -threads 2 -i "$F" -ss "$SS" -i "$EP/audio/song.mp3" -filter_complex \
    "[1:a]loudnorm=I=-24:TP=-3,aresample=48000,aformat=channel_layouts=stereo[s];[0:a][s]amix=inputs=2:duration=first:normalize=0[a]" \
    -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k "$EP/preview/sync_preview.mp4"
  nice -n 15 ffmpeg -v error -y -threads 2 -i "$EP/preview/sync_preview.mp4" -vf "scale=720:1280:flags=lanczos" -c:v libx264 -preset medium -crf 23 -maxrate 3M -bufsize 6M -c:a copy "$EP/preview/sync_preview_small.mp4"
  echo "yerel önizleme (anlatım + şarkı ~10 dB altında): preview/sync_preview.mp4 · preview/sync_preview_small.mp4"
fi
rm -f "$EP/out/voice.wav" "$EP/out/voice.aac"
