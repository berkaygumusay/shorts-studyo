"""Check black frames before the closing fade and report frozen stretches."""

from pathlib import Path
import re
import sys

sys.path.insert(0, sys.argv[1])
from ortak import calistir, ffmpeg, profil, read_json


def main():
    ep, video = map(Path, sys.argv[2:])
    rate = profil(ep)["kare"]["fps"]
    fade = read_json(ep / "script/lines.json")["fade"]["t0"]
    black_log = ffmpeg("-i", video, "-vf", "blackdetect=d=0.03:pix_th=0.08", "-an", "-f", "null", "-").stderr
    starts = [float(value) for value in re.findall(r"black_start:([\d.]+)", black_log)]
    (ep / "out/blackdetect.txt").write_text("".join(f"{start:g}\n" for start in starts), encoding="utf-8")
    outside = [start for start in starts if start < fade - 1 / rate]
    print(f"blackdetect: fade dışında {outside or 'yok'}")
    if outside:
        return 1
    freeze_log = ffmpeg("-i", video, "-vf", "freezedetect=n=0.001:d=2", "-an", "-f", "null", "-").stderr
    freezes = re.findall(r"freeze_start:\s*([\d.]+)", freeze_log)
    print(f"WARN freezedetect (≥ 2 sn): {', '.join(freezes)}" if freezes else "freezedetect: ≥ 2 sn donma yok")
    return 0


if __name__ == "__main__":
    raise SystemExit(calistir(main))
