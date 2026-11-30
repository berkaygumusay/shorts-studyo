"""Kullanım: python teslimcheck.py <EP> [publish/final.mp4] — teslim biçimini ffprobe ile denetler."""

import math
from pathlib import Path

from ortak import Parser, calistir, ffprobe, profil


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep", type=Path)
    parser.add_argument("video", type=Path, nargs="?", default=Path("publish/final.mp4"))
    parser.add_argument("--sessiz", action="store_true")
    args = parser.parse_args()
    video_path = args.ep / args.video
    if not video_path.is_file():
        raise FileNotFoundError(video_path)
    config = profil(args.ep)["kare"]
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
        (audio == ([] if args.sessiz else ["aac"]), f"ses: {len(audio)} iz ({', '.join(audio) or 'yok'})"),
    ]
    if args.sessiz:
        start = float(video.get("start_time", "nan"))
        packets = ffprobe(video_path, "-select_streams", "v:0", "-show_entries", "packet=pts_time",
                          "-read_intervals", "%+#8").get("packets", [])
        pts = sorted(float(packet["pts_time"]) for packet in packets)[:4]
        aligned = (bool(pts) and abs(start) < 1e-6 and video.get("has_b_frames") == 0
                   and all(abs(time - index / config["fps"]) < 1e-4 for index, time in enumerate(pts)))
        checks.append((aligned, f"video start_time: {start:g} · ilk PTS: {' '.join(f'{time:.4f}' for time in pts)}"))
    for passed, label in checks:
        print(f"{'ok' if passed else 'BAD'} {label}")
    return int(not all(passed for passed, _ in checks))


if __name__ == "__main__":
    raise SystemExit(calistir(main))
