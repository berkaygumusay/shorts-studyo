"""Kullanım: python ses_izi.py <EP> <out_voice.wav> — anlatımı normalleştirmeden PCM stereo yazar."""

from pathlib import Path
import re

from ortak import (ANLATIM_ARASI, KELIME_TOL, SES_HIZI, SON_ANLATIM_PAYI, Parser,
                   calistir, ffmpeg, narration_lines, profil, read_json)


def clip_path(ep, identity):
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]*", identity):
        raise ValueError(f"geçersiz satır kimliği: {identity}")
    return ep / "audio/voice" / f"{identity}.wav"


def read_clip(path):
    import soundfile as sf

    try:
        samples, rate = sf.read(path, always_2d=True)
    except sf.SoundFileError as error:
        raise ValueError(f"ses klibi okunamadı: {path}: {error}") from None
    return samples.mean(axis=1), rate


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    import numpy as np
    import soundfile as sf

    schedule = read_json(args.ep / "script/lines.json")
    words = read_json(args.ep / "audio/voice/words.json")
    lines = narration_lines(schedule)
    duration = schedule["dur"]
    fade = schedule["fade"]["t0"]
    if not lines or not 0 <= fade <= duration or not 0 < duration <= profil(args.ep)["kare"]["azami_sure_sn"]:
        print("BAD anlatım satırı, süre ya da kapanış zamanı geçersiz")
        return 1
    rate, stem = None, None
    previous_end = 0
    bad = 0
    print("anlatım yerleşimi (ilk kelime / satır başlangıcı):")
    for index, line in enumerate(lines):
        identity = line["id"]
        path = clip_path(args.ep, identity)
        if not path.is_file() or not words.get(identity):
            print(f"BAD {identity}: klip veya ilk kelime zamanı eksik")
            bad += 1
            continue
        samples, clip_rate = read_clip(path)
        if rate is None:
            rate = clip_rate
            stem = np.zeros(round(duration * rate), dtype="<f4")
        if clip_rate != rate:
            print(f"BAD {identity}: örnekleme hızı farklı")
            bad += 1
            continue
        lead = words[identity][0]["start"]
        at = line.get("voice_at", line["t0"] - lead)
        start = round(at * rate)
        end = start + len(samples)
        word = start / rate + lead
        offset = word - line["t0"]
        hold, rounding = 0.3, 1e-9
        if schedule.get("mode") == "voice":
            hold = SON_ANLATIM_PAYI if index == len(lines) - 1 else ANLATIM_ARASI
            # The TTS duration JSON is rounded to milliseconds.
            rounding = 0.0005 + 0.5 / rate + 1e-9
        ok = (len(samples) > 0 and 0 <= lead < len(samples) / rate and abs(offset) <= KELIME_TOL + 1e-9
              and start >= previous_end and end <= len(stem)
              and end / rate + hold <= line["t1"] + rounding and end / rate <= fade)
        print(f"  {identity:4s} t0 {line['t0']:7.3f} sn · klip {start / rate:7.3f}–{end / rate:7.3f} · "
              f"ilk kelime {word:7.3f} ({offset * 1000:+5.1f} ms) · t1 {line['t1']:7.3f} {'ok' if ok else 'BAD'}")
        if not ok:
            bad += 1
            continue
        stem[start:end] = samples
        previous_end = end
    if bad:
        return 1
    if rate != SES_HIZI:
        raw = ffmpeg("-v", "error", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "pipe:0",
                     "-ar", str(SES_HIZI), "-f", "f32le", "-threads", "2", "pipe:1", text=False,
                     input=stem.tobytes()).stdout
        stem = np.frombuffer(raw, dtype="<f4")
    frames = round(duration * SES_HIZI)
    if len(stem) < frames:
        stem = np.pad(stem, (0, frames - len(stem)))
    sf.write(args.out, np.repeat(stem[:frames, None], 2, axis=1), SES_HIZI, subtype="PCM_16")
    print(f"anlatım izi: {len(lines)} klip · {duration:.3f} sn → {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(calistir(main))
