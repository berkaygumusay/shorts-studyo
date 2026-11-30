"""Kullanım: python teslimcheck.py <EP> [publish/final.mp4] — teslim biçimini ffprobe ile denetler."""

import math
from pathlib import Path

from ortak import Parser, calistir, ffprobe, guvenli_alan


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep", type=Path)
    parser.add_argument("video", type=Path, nargs="?", default=Path("publish/final.mp4"))
    args = parser.parse_args()
    video_path = args.ep / args.video
    if not video_path.is_file():
        raise FileNotFoundError(video_path)
    config = guvenli_alan()["kare"]
    probe = ffprobe(video_path, "-show_streams", "-show_format")
    streams = probe.get("streams", [])
    video = next((stream for stream in streams if stream["codec_type"] == "video"), {})
    audio = [stream.get("codec_name", "?") for stream in streams if stream["codec_type"] == "audio"]
    duration = float(probe.get("format", {}).get("duration", "nan"))
    dimensions = video.get("width", 0), video.get("height", 0)
    rate = video.get("r_frame_rate", "?")
    codec = video.get("codec_name", "?"), video.get("pix_fmt", "?")
    colors = tuple(video.get(field, "?") for field in ("color_range", "color_space", "color_primaries", "color_transfer"))
    with video_path.open("rb") as stream:
        edit_list = b"elst" in stream.read(4096)
    checks = [
        (math.isfinite(duration) and 0 < duration <= config["azami_sure_sn"],
         f"süre: {duration:g} sn (≤ {config['azami_sure_sn']:g})"),
        (dimensions == (config["w"], config["h"]), f"çözünürlük: {dimensions[0]}×{dimensions[1]}"),
        (rate == f"{config['fps']}/1", f"kare hızı: {rate}"),
        (codec == ("h264", "yuv420p"), f"video: {' '.join(codec)}"),
        (colors == ("tv", "bt709", "bt709", "bt709"), f"renk: {','.join(colors)}"),
        (not edit_list, f"edit list: {'var' if edit_list else 'yok'}"),
        (audio == ["aac"], f"ses: {len(audio)} iz ({', '.join(audio) or 'yok'})"),
    ]
    for passed, label in checks:
        print(f"{'ok' if passed else 'BAD'} {label}")
    return int(not all(passed for passed, _ in checks))


if __name__ == "__main__":
    raise SystemExit(calistir(main))
