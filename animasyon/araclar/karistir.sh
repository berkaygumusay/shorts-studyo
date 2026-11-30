#!/bin/sh
# Kullanım: sh karistir.sh <EP> — sessiz videoya anlatım ve lisanslı müzik ekler.
set -eu
if [ "$#" -ne 1 ] || [ "${1#-}" != "$1" ]; then
    printf '%s\n' 'Kullanım: sh karistir.sh <EP>' >&2
    exit 2
fi
ARACLAR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PY="$ARACLAR/../lemo-opuscar/.venv/bin/python"
if [ ! -x "$PY" ]; then
    printf '%s\n' 'karistir: lemo-opuscar Python ortamı yok' >&2
    exit 2
fi
exec "$PY" -B - "$ARACLAR" "$1" <<'PYTHON'
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import tempfile

tools, ep = (Path(path).resolve() for path in sys.argv[1:])
sys.path.insert(0, str(tools))

from ortak import SES_HIZI, calistir, ffmpeg, ffprobe, guvenli_alan, loudness, music_error, read_json


def run_check(name, *args):
    return subprocess.run(["nice", "-n", "15", sys.executable, "-B", tools / name, *args]).returncode


def main():
    video = ep / "publish/final.mp4"
    if not video.is_file():
        raise FileNotFoundError(video)
    streams = ffprobe(video, "-show_entries", "stream=codec_type,start_time").get("streams", [])
    if any(stream["codec_type"] == "audio" for stream in streams):
        print("karistir: final.mp4 zaten ses taşıyor (önce sessiz kodlama)", file=sys.stderr)
        return 1
    picture = next((stream for stream in streams if stream["codec_type"] == "video"), {})
    start = float(picture.get("start_time", "nan"))
    if not math.isfinite(start) or abs(start) >= 1e-6:
        print(f"karistir: final.mp4 görüntüsü 0'da başlamıyor ({start:g} sn; -bf 0 ile kodlayın)", file=sys.stderr)
        return 1
    if issue := music_error(ep):
        print(f"karistir: {issue}", file=sys.stderr)
        return 1
    config = guvenli_alan()
    duration = read_json(ep / "script/lines.json")["dur"]
    if not 0 < duration <= config["kare"]["azami_sure_sn"]:
        raise ValueError("karistir: zamanlama süresi geçersiz")
    out = ep / "out"
    out.mkdir(exist_ok=True)
    voice = out / "voice.wav"
    status = run_check("ses_izi.py", ep, voice)
    if status:
        return status
    with tempfile.TemporaryDirectory(dir=video.parent) as pending:
        temp = Path(pending)
        music, mix, aac, final = (temp / name for name in ("music.wav", "mix.wav", "mix.aac", "final.mp4"))
        rate = str(SES_HIZI)
        fade = min(1.5, duration)
        ffmpeg("-v", "error", "-i", ep / "audio/music.wav", "-map", "0:a:0", "-t", str(duration),
               "-af", f"afade=t=out:st={duration - fade}:d={fade}", "-ar", rate, "-ac", "2",
               "-threads", "2", "-c:a", "pcm_f32le", music)
        voice_lufs, voice_peak = loudness(voice)
        music_lufs, _ = loudness(music)
        sound = config["ses"]
        gain = voice_lufs - sound["muzik_db_alti"] - music_lufs
        threshold = max(0.00097563, min(1, 10 ** ((voice_peak - sound["muzik_db_alti"]) / 20)))
        filters = (f"[1:a]volume={gain:.5f}dB[bed];[0:a]asplit=2[speech][key];"
                   f"[bed][key]sidechaincompress=threshold={threshold:.7f}:ratio=4:attack=15:release=250[duck];"
                   "[speech][duck]amix=inputs=2:duration=first:normalize=0[audio]")
        ffmpeg("-v", "error", "-i", voice, "-threads", "2", "-i", music, "-filter_complex", filters,
               "-map", "[audio]", "-threads", "2", "-c:a", "pcm_f32le", mix)
        normalize = f"loudnorm=I={sound['lufs']:g}:TP={sound['tp_max'] - 0.5:g}:LRA=11"
        measured = ffmpeg("-i", mix, "-af", normalize + ":print_format=json", "-f", "null", "-").stderr
        stats = json.loads(measured[measured.rindex("{"):measured.rindex("}") + 1])
        second_pass = (f"{normalize}:measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
                       f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
                       f"offset={stats['target_offset']}:linear=true")
        aac_frame = 1024
        packet_count = round(duration * SES_HIZI) // aac_frame
        samples = (packet_count - 1) * aac_frame
        ffmpeg("-v", "error", "-i", mix, "-af",
               f"{second_pass},aresample={rate},atrim=start_sample={aac_frame},asetpts=PTS-STARTPTS,"
               f"apad,atrim=end_sample={samples}",
               "-threads", "2", "-c:a", "aac", "-b:a", "192k", "-ar", rate, "-ac", "2", aac)
        ffmpeg("-v", "error", "-i", video, "-threads", "2", "-i", aac, "-map", "0:v:0", "-map", "1:a:0",
               "-c", "copy", "-t", str(duration), "-use_editlist", "0", "-movflags", "+faststart", final)
        packets = ffprobe(final, "-select_streams", "v:0", "-show_entries", "packet=pts_time",
                          "-read_intervals", "%+#8").get("packets", [])
        pts = sorted(float(packet["pts_time"]) for packet in packets)[:4]
        fps = config["kare"]["fps"]
        ok = len(pts) == 4 and all(abs(time - index / fps) < 1e-4 for index, time in enumerate(pts))
        print("karistir: ilk görüntü PTS", " ".join(f"{time:.4f}" for time in pts), "ok" if ok else "BAD", flush=True)
        if not ok:
            return 1
        status = run_check("sescheck.py", ep, final)
        if status:
            return status
        os.replace(final, video)
    return 0


raise SystemExit(calistir(main))
PYTHON
