"""Kullanım: python sescheck.py <EP> [publish/final.mp4] — teslim sesi, anlatım ve müzik lisansını denetler."""

import math
from pathlib import Path

from ortak import KELIME_TOL, Parser, calistir, ffprobe, loudness, music_error, narration_lines, profil, read_json
from ses_izi import clip_path, read_clip


def envelope(samples, rate):
    import numpy as np

    hop = round(rate * 0.005)
    size = len(samples) - len(samples) % hop
    return np.abs(samples[:size]).reshape(-1, hop).max(axis=1), hop / rate


def onset(samples):
    if len(samples) and (peak := samples.max()) > 0:
        return next(index for index, value in enumerate(samples) if value > 0.12 * peak)
    return None


def check_voice(ep):
    import numpy as np
    import soundfile as sf

    schedule = read_json(ep / "script/lines.json")
    words = read_json(ep / "audio/voice/words.json")
    try:
        samples, rate = sf.read(ep / "out/voice.wav", always_2d=True)
    except sf.SoundFileError:
        print("BAD out/voice.wav eksik veya okunamadı")
        return 1
    env, step = envelope(samples.mean(axis=1), rate)
    lines = narration_lines(schedule)
    fade = schedule["fade"]["t0"]
    bad = 0
    if not lines or not 0 <= fade <= len(samples) / rate:
        print("BAD anlatım satırı veya kapanış zamanı geçersiz")
        return 1
    previous_end = 0
    for line in lines:
        identity = line["id"]
        lead = words[identity][0]["start"]
        clip, clip_rate = read_clip(clip_path(ep, identity))
        at = line.get("voice_at", line["t0"] - lead)
        scan_from = max(previous_end, at - 0.3)
        scan_to = min(fade, at + len(clip) / clip_rate)
        previous_end = scan_to
        start, end = max(0, math.floor(scan_from / step)), max(0, math.floor(scan_to / step))
        found = onset(env[start:end])
        clip_env, clip_step = envelope(clip, clip_rate)
        clip_start = onset(clip_env)
        acoustic = None if found is None else (start + found) * step
        first_word = None if acoustic is None or clip_start is None else acoustic - clip_start * clip_step + lead
        offset = None if first_word is None else first_word - line["t0"]
        ok = offset is not None and abs(offset) <= KELIME_TOL + 1e-9
        measured = "—" if first_word is None else f"{first_word:.3f} sn ({offset * 1000:+.0f} ms)"
        acoustic_label = "—" if acoustic is None else f"{(acoustic - line['t0']) * 1000:+.0f} ms"
        print(f"  {identity:4s} t0 {line['t0']:7.3f} sn · ilk kelime {measured} · "
              f"akustik başlangıç {acoustic_label} · {'ok' if ok else 'BAD'}")
        bad += not ok
    peak = np.max(np.abs(samples[math.ceil(fade * rate):]), initial=0)
    tail = 20 * math.log10(peak) if peak else -math.inf
    ok = tail < -50
    print(f"{'ok' if ok else 'BAD'} kapanış {fade:.3f} sn: tepe {tail:.1f} dBFS (< −50)")
    return bad + (not ok)


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep", type=Path)
    parser.add_argument("video", type=Path, nargs="?", default=Path("publish/final.mp4"))
    parser.add_argument("--muzik", type=int, choices=(0, 1), default=1)
    args = parser.parse_args()
    video = args.ep / args.video
    if not video.is_file():
        raise FileNotFoundError(video)
    streams = ffprobe(video, "-select_streams", "a", "-show_entries", "stream=index").get("streams", [])
    print(f"{'ok' if len(streams) == 1 else 'BAD'} ses izi: {len(streams)}")
    if len(streams) != 1:
        return 1
    target = profil(args.ep)["ses"]
    integrated, peak = loudness(video)
    ok = abs(integrated - target["lufs"]) <= target["lufs_tol"] and peak <= target["tp_max"]
    print(f"{'ok' if ok else 'BAD'} ses yüksekliği: {integrated:.1f} LUFS "
          f"(hedef {target['lufs']:g} ± {target['lufs_tol']:g}) · {peak:.1f} dBTP (≤ {target['tp_max']:g})")
    music_issue = music_error(args.ep) if args.muzik else None
    if args.muzik:
        print(f"BAD {music_issue}" if music_issue else "ok müzik lisansı ve SHA-256")
    bad = (not ok) + bool(music_issue) + check_voice(args.ep)
    print("sescheck: " + (f"{bad} ihlal" if bad else "ok"))
    return int(bool(bad))


if __name__ == "__main__":
    raise SystemExit(calistir(main))
