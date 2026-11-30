#!/bin/sh
# Kullanım: sh karistir.sh <EP> — sessiz ana kopyadan platform çıktılarını üretir.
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
for executable in nice ffmpeg ffprobe; do
    if ! command -v "$executable" >/dev/null; then
        printf 'karistir: komut bulunamadı: %s\n' "$executable" >&2
        exit 2
    fi
done
exec "$PY" -B - "$ARACLAR" "$1" <<'PYTHON'
import json
import math
import os
import re
from pathlib import Path
import subprocess
import sys
import tempfile

tools, ep = (Path(path).resolve() for path in sys.argv[1:])
sys.path.insert(0, str(tools))

from ortak import SES_HIZI, calistir, ffmpeg, ffprobe, loudness, muzik_kapisi, onay_gecerli, profil, read_json, ses_gecerli
from stil_sec import stil_gecerli


def run_check(name, *args):
    return subprocess.run(["nice", "-n", "15", sys.executable, "-B", tools / name, *args]).returncode


def mix_music(voice, temp, duration, sound):
    music, mix = temp / "music.wav", temp / "mix.wav"
    rate = str(SES_HIZI)
    fade = min(1.5, duration)
    ffmpeg("-v", "error", "-i", ep / "audio/music.wav", "-map", "0:a:0", "-t", str(duration),
           "-af", f"afade=t=out:st={duration - fade}:d={fade}", "-ar", rate, "-ac", "2",
           "-threads", "2", "-c:a", "pcm_f32le", music)
    voice_lufs, voice_peak = loudness(voice)
    music_lufs, _ = loudness(music)
    gain = voice_lufs - sound["muzik_db_alti"] - music_lufs
    threshold = max(0.00097563, min(1, 10 ** ((voice_peak - sound["muzik_db_alti"]) / 20)))
    filters = (f"[1:a]volume={gain:.5f}dB[bed];[0:a]asplit=2[speech][key];"
               f"[bed][key]sidechaincompress=threshold={threshold:.7f}:ratio=4:attack=15:release=250[duck];"
               "[speech][duck]amix=inputs=2:duration=first:normalize=0[audio]")
    ffmpeg("-v", "error", "-i", voice, "-threads", "2", "-i", music, "-filter_complex", filters,
           "-map", "[audio]", "-threads", "2", "-c:a", "pcm_f32le", mix)
    return mix


def mux(video, source, final, duration, sound):
    normalize = f"loudnorm=I={sound['lufs']:g}:TP={sound['tp_max'] - 0.5:g}:LRA=11"
    measured = ffmpeg("-i", source, "-af", normalize + ":print_format=json", "-f", "null", "-").stderr
    stats = json.loads(measured[measured.rindex("{"):measured.rindex("}") + 1])
    second_pass = (f"{normalize}:measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
                   f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
                   f"offset={stats['target_offset']}:linear=true")
    aac_frame = 1024
    packet_count = round(duration * SES_HIZI) // aac_frame
    samples = (packet_count - 1) * aac_frame
    rate = str(SES_HIZI)
    aac = final.with_suffix(".aac")
    ffmpeg("-v", "error", "-i", source, "-af",
           f"{second_pass},aresample={rate},atrim=start_sample={aac_frame},asetpts=PTS-STARTPTS,"
           f"apad,atrim=end_sample={samples}",
           "-threads", "2", "-c:a", "aac", "-b:a", "192k", "-ar", rate, "-ac", "2", aac)
    ffmpeg("-v", "error", "-i", video, "-threads", "2", "-i", aac, "-map", "0:v:0", "-map", "1:a:0",
           "-c", "copy", "-t", str(duration), "-use_editlist", "0", "-movflags", "+faststart", final)


def encode_platforms(video, voice, temp, outputs, duration, config):
    sound = config["ses"]
    music_mix = mix_music(voice, temp, duration, sound) if any(item["muzik"] for item in outputs) else None
    finals = []
    for item in outputs:
        with_music = item["muzik"]
        final = temp / f"{item['ad']}.mp4"
        mux(video, music_mix if with_music else voice, final, duration, sound)
        packets = ffprobe(final, "-select_streams", "v:0", "-show_entries", "packet=pts_time",
                          "-read_intervals", "%+#8").get("packets", [])
        pts = sorted(float(packet["pts_time"]) for packet in packets)[:4]
        fps = config["kare"]["fps"]
        ok = len(pts) == 4 and all(abs(time - index / fps) < 1e-4 for index, time in enumerate(pts))
        print("karistir: ilk görüntü PTS", " ".join(f"{time:.4f}" for time in pts),
              "ok" if ok else "BAD", flush=True)
        if not ok:
            return 1
        status = (run_check("sescheck.py", ep, final, "--muzik", str(int(with_music)))
                  or run_check("teslimcheck.py", ep, final))
        if status:
            return status
        finals.append(final)
    for final in finals:
        path = video.parent / final.name
        final.replace(path)
        print(path)
    return 0


def mix_platforms(video, out, outputs, duration, config):
    voice = out / "voice.wav"
    with tempfile.TemporaryDirectory(dir=video.parent) as pending:
        temp = Path(pending)
        voice_tmp = temp / "voice.wav"
        status = run_check("ses_izi.py", ep, voice_tmp)
        if status:
            return status
        previous = temp / "previous-voice.wav"
        if voice.exists():
            os.link(voice, previous)
        voice_tmp.replace(voice)
        status = 1
        try:
            status = encode_platforms(video, voice, temp, outputs, duration, config)
            return status
        finally:
            if status and previous.exists():
                previous.replace(voice)
            elif status:
                voice.unlink(missing_ok=True)


def mix(out, outputs, config):
    video = ep / "publish/final.mp4"
    if not video.is_file():
        raise FileNotFoundError(video)
    streams = ffprobe(video, "-show_entries", "stream=codec_type,start_time,duration").get("streams", [])
    if any(stream["codec_type"] == "audio" for stream in streams):
        print("karistir: final.mp4 zaten ses taşıyor (önce sessiz kodlama)", file=sys.stderr)
        return 1
    picture = next((stream for stream in streams if stream["codec_type"] == "video"), {})
    start = float(picture.get("start_time", "nan"))
    if not math.isfinite(start) or abs(start) >= 1e-6:
        print(f"karistir: final.mp4 görüntüsü 0'da başlamıyor ({start:g} sn; -bf 0 ile kodlayın)", file=sys.stderr)
        return 1
    duration = read_json(ep / "script/lines.json")["dur"]
    if not 0 < duration <= config["kare"]["azami_sure_sn"]:
        raise ValueError("karistir: zamanlama süresi geçersiz")
    picture_duration = float(picture.get("duration", "nan"))
    if not math.isfinite(picture_duration) or abs(picture_duration - duration) > 1e-3:
        print("karistir: final.mp4 görüntü süresi zamanlamayla eşleşmiyor", file=sys.stderr)
        return 1
    return mix_platforms(video, out, outputs, duration, config)


def main():
    for gate, validate in (("stil", stil_gecerli), ("onay", onay_gecerli), ("ses", ses_gecerli)):
        valid, issue = validate(ep)
        if not valid:
            print(f"karistir: {gate}: {issue}", file=sys.stderr)
            return 1
    config = profil(ep)
    outputs = config["ciktilar"]
    names = [item["ad"] for item in outputs]
    if not names or len(names) != len(set(names)) or any(
            not re.fullmatch(r"[a-z0-9][a-z0-9-]*", name) or name == "final" for name in names):
        raise ValueError("karistir: profil çıktı adları geçersiz")
    if any(type(item["muzik"]) is not bool for item in outputs):
        raise ValueError("karistir: profil müzik bayrağı geçersiz")
    if any(item["muzik"] for item in outputs):
        valid, issue = muzik_kapisi(ep)
        if not valid:
            print(f"karistir: müzik: {issue}", file=sys.stderr)
            return 1
    out = ep / "out"
    out.mkdir(exist_ok=True)
    lock = out / ".kilit"
    try:
        lock.mkdir()
    except FileExistsError:
        print("karistir: bu bölümde başka bir yapım veya karışım çalışıyor (out/.kilit)", file=sys.stderr)
        return 1
    try:
        return mix(out, outputs, config)
    finally:
        lock.rmdir()


raise SystemExit(calistir(main))
PYTHON
