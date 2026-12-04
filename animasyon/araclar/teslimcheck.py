"""Kullanım: python teslimcheck.py <EP> [publish/final.mp4] — teslim biçimini ffprobe ile denetler."""

import math
from pathlib import Path
from struct import unpack

from ortak import Parser, calistir, ffprobe, profil


def mp4_kutulari(stream, start, end):
    while end - start >= 8:
        stream.seek(start)
        size, kind = unpack(">I4s", stream.read(8))
        header = 8
        if size == 1:
            size, = unpack(">Q", stream.read(8))
            header = 16
        elif size == 0:
            size = end - start
        if size < header or start + size > end:
            raise ValueError("geçersiz MP4 kutusu")
        yield kind, start + header, start + size
        start += size


def pa_mp4_duzeni(video_path):
    with video_path.open("rb") as stream:
        top = list(mp4_kutulari(stream, 0, video_path.stat().st_size))
        moov = next(((start, end) for kind, start, end in top if kind == b"moov"), None)
        mdat = next((start for kind, start, _ in top if kind == b"mdat"), None)
        if moov is None or mdat is None:
            raise ValueError("MP4 moov veya mdat kutusu eksik")
        children = mp4_kutulari(stream, *moov)
        edit_list = any(
            kind == b"elst"
            for kind, track_start, track_end in children if kind == b"trak"
            for kind, edit_start, edit_end in mp4_kutulari(stream, track_start, track_end) if kind == b"edts"
            for kind, _, _ in mp4_kutulari(stream, edit_start, edit_end)
        )
        return edit_list, moov[0] < mdat


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep", type=Path)
    parser.add_argument("video", type=Path, nargs="?", default=Path("publish/final.mp4"))
    parser.add_argument("--sessiz", action="store_true")
    parser.add_argument("--pa", action="store_true", help="PA sesli teslim: MP4 kutu düzeni ve iz zamanları")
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
    if args.pa:
        edit_list, faststart = pa_mp4_duzeni(video_path)
    else:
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
    if args.pa:
        audio_rate = [stream.get("sample_rate") for stream in streams if stream["codec_type"] == "audio"]
        starts = [float(stream.get("start_time", "nan")) for stream in streams]
        checks.extend([
            (len(streams) == 2 and audio_rate == ["48000"], f"izler: {len(streams)} · ses örnekleme: {audio_rate}"),
            (len(starts) == 2 and all(abs(start) < 1e-6 for start in starts), f"iz başlangıçları: {starts}"),
            (faststart, f"moov mdat önünde: {faststart}"),
        ])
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
