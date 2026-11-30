"""Kullanım: python motioncheck.py <EP> [--video dosya] [--end sn] — nesne bandında görüntü temposunu ölçer."""

from pathlib import Path

from ortak import Parser, calistir, ffmpeg, profil, read_json


def runs(mask):
    start = None
    for index, active in enumerate(mask):
        if active and start is None:
            start = index
        if not active and start is not None:
            yield start, index
            start = None
    if start is not None:
        yield start, len(mask)


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep", type=Path)
    parser.add_argument("--video", type=Path, default=Path("publish/final.mp4"))
    parser.add_argument("--y0", type=int)
    parser.add_argument("--y1", type=int)
    parser.add_argument("--end", type=float)
    parser.add_argument("--max-still", type=float, default=2.5)
    parser.add_argument("--max-still-share", type=float, default=20)
    parser.add_argument("--window", type=float, default=5)
    parser.add_argument("--min-new", type=float, default=20)
    args = parser.parse_args()
    config = profil(args.ep)
    band = config["nesne_bandi"]
    y0 = band["y0"] if args.y0 is None else args.y0
    y1 = band["y1"] if args.y1 is None else args.y1
    if not 0 <= y0 < y1 <= config["kare"]["h"] or args.window < 0.5:
        parser.error("nesne bandı veya karşılaştırma penceresi geçersiz")
    import numpy as np

    video = args.ep / args.video
    if not video.is_file():
        raise FileNotFoundError(video)
    end = args.end
    schedule = args.ep / "script/lines.json"
    if end is None and schedule.is_file():
        end = read_json(schedule).get("fade", {}).get("t0")
    width, height = config["kare"]["w"], y1 - y0
    small_w, small_h = max(1, round(width / 10)), max(1, round(height / 10))
    sample_rate = 2
    raw = ffmpeg("-v", "error", "-i", video, "-vf",
                 f"crop={width}:{height}:0:{y0},scale={small_w}:{small_h},fps={sample_rate},format=gray",
                 "-threads", "2", "-f", "rawvideo", "-", text=False).stdout
    frames = np.frombuffer(raw, np.uint8).reshape(-1, small_h, small_w).astype(np.int16)
    if end is not None:
        frames = frames[:max(2, int(end * sample_rate))]
    if len(frames) < 2:
        print("motioncheck: ölçüm için yeterli kare yok")
        return 2
    changed = (np.abs(np.diff(frames, axis=0)) > 12).mean(axis=(1, 2)) * 100
    still = changed < 2
    still_runs = [(start / sample_rate, stop / sample_rate) for start, stop in runs(still)]
    longest = max((stop - start for start, stop in still_runs), default=0)
    share = still.mean() * 100
    window = int(args.window * sample_rate)
    differences = [(np.abs(frames[index] - frames[index - window]) > 20).mean() * 100
                   for index in range(window, len(frames))]
    bad = 0
    for start, stop in still_runs:
        if stop - start > args.max_still:
            bad += 1
            print(f"STILL  {start:.1f}–{stop:.1f} sn: {stop - start:.1f} sn durağan (sınır {args.max_still:g})")
    if share > args.max_still_share:
        bad += 1
        print(f"SHARE  durağan pay %{share:.0f} (sınır %{args.max_still_share:.0f})")
    for start, stop in runs([difference < args.min_new for difference in differences]):
        bad += 1
        first = (start + window) / sample_rate - args.window
        last = (min(stop, len(differences) - 1) + window) / sample_rate
        print(f"SAME   {first:.1f}–{last:.1f} sn: görüntü {args.window:g} sn öncesine çok benziyor (< %{args.min_new:.0f} fark)")
    print(f"motioncheck: ölçülen {len(frames) / sample_rate:.1f} sn · durağan pay %{share:.0f} · "
          f"en uzun durağan {longest:.1f} sn · {args.window:g} sn pencerede en düşük fark "
          f"%{min(differences, default=100):.0f} · ihlal {bad}")
    return int(bool(bad))


if __name__ == "__main__":
    raise SystemExit(calistir(main))
