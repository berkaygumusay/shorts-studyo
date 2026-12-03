"""Sahne ve bindirme katmanlarının render, doğrulama ve birleştirme araçları."""

from fractions import Fraction
import math
import os
from pathlib import Path
import subprocess
import sys

from ortak import LEMO, Parser, calistir, ffprobe, read_json


VF = ("scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709:"
      "flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p,"
      "setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709")
# Compose in RGB so text and panel colors retain full-resolution chroma up to the delivery grade.
RGB = "scale=in_range=full:in_color_matrix=bt601:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=rgba"


def kare_sayisi(dur, fps):
    if not math.isfinite(dur) or dur <= 0 or fps <= 0:
        raise ValueError("Katman süre ve kare hızı pozitif olmalıdır")
    total = round(dur * fps)
    if total < 1:
        raise ValueError("Katman için en az bir kare gerekir")
    return total


def akis_dogrula(akis, total, w, h, fps):
    for alan, beklenen in (("nb_read_frames", total), ("width", w), ("height", h),
                           ("avg_frame_rate", fps), ("r_frame_rate", fps)):
        deger = akis.get(alan)
        try:
            gercek = Fraction(deger)
        except (ValueError, TypeError, ZeroDivisionError):
            gercek = None
        if gercek != beklenen:
            raise ValueError(f"{alan}: beklenen {beklenen}, ölçülen {deger}")


def video_dogrula(dosya, total, w, h, fps):
    akislar = ffprobe(dosya, "-select_streams", "v", "-count_frames", "-show_entries",
                      "stream=width,height,nb_read_frames,avg_frame_rate,r_frame_rate").get("streams", [])
    try:
        if len(akislar) != 1:
            raise ValueError("tam bir video akışı gerekir")
        akis_dogrula(akislar[0], total, w, h, fps)
    except ValueError as error:
        raise ValueError(f"{dosya.name}: {error}") from error


def ffmpeg(*args):
    subprocess.run(["nice", "-n", "15", "ffmpeg", "-nostdin", "-v", "error", "-y",
                    "-filter_threads", "2", "-filter_complex_threads", "2", *args], check=True)


def video_birlestir(sahne, bindirme, final, review, total, w, h, fps):
    for dosya in (sahne, bindirme):
        video_dogrula(dosya, total, w, h, fps)
    gop = str(2 * fps)
    encode = ["-an", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-maxrate", "16M",
              "-bufsize", "32M", "-g", gop, "-keyint_min", gop, "-sc_threshold", "0", "-bf", "0",
              "-profile:v", "high", "-level", "4.1", "-color_range", "tv", "-colorspace", "bt709",
              "-color_primaries", "bt709", "-color_trc", "bt709", "-r", str(fps), "-threads", "2",
              "-movflags", "+faststart", "-use_editlist", "0"]
    ffmpeg("-threads", "2", "-i", sahne, "-threads", "2", "-i", bindirme, "-filter_complex",
           f"[0:v]{RGB}[scene];[scene][1:v]overlay=format=auto:alpha=straight:shortest=1,{VF}[final]",
           "-map", "[final]", *encode, final)
    if review is not None:
        ffmpeg("-threads", "2", "-i", sahne, "-vf", f"{RGB},{VF}", *encode, review)
        video_dogrula(review, total, w, h, fps)


def render_kareler(sahne, bindirme, out, size, times, *, cover=False, sahne_cikti=None):
    from PIL import Image

    out.mkdir(parents=True, exist_ok=True)
    scene_page = "kapak-sahne.html" if cover else "sahne.html"
    overlay_page = "bindirme-kapak.html" if cover else "bindirme.html"
    for directory, entry, prefix in (
        (sahne, scene_page, "sahne_"),
        (bindirme, overlay_page, "bindirme_"),
    ):
        # Pass local filenames to ffmpeg only on the video path. PIL opens exact still paths.
        subprocess.run([sys.executable, "-B", Path(__file__).with_name("bekci.py"),
                        "--done-sonrasi", os.environ.get("LEMO_DONE_SONRASI_SN") or "60",
                        "--toplam", os.environ.get("LEMO_TOPLAM_SN") or "3600", "--",
                        "nice", "-n", "15", "node", "core/render/still.mjs", directory / entry, *times,
                        "--size", size, "--alfa", "--prefix", prefix, "--out", out],
                       cwd=LEMO, stdout=sys.stderr, check=True)
    for time in dict.fromkeys(times):
        scene = out / f"sahne_{time}.png"
        overlay = out / f"bindirme_{time}.png"
        with Image.open(scene) as base, Image.open(overlay) as top:
            if base.size != top.size or size != f"{base.width}x{base.height}":
                raise ValueError(f"Katman kare boyutu uyuşmuyor: {time}")
            Image.alpha_composite(base.convert("RGB").convert("RGBA"), top.convert("RGBA")).convert("RGB").save(
                out / ("cover.jpg" if cover else f"t_{time}.jpg"), quality=95, subsampling=0)
        if sahne_cikti is not None:
            scene.replace(sahne_cikti)
        else:
            scene.unlink()
        overlay.unlink()


def main():
    parser = Parser(description=__doc__)
    commands = parser.add_subparsers(dest="mode", required=True)
    count = commands.add_parser("adet")
    count.add_argument("lines", type=Path)
    count.add_argument("fps", type=int)
    frames = commands.add_parser("kare")
    for name in ("sahne", "bindirme", "out"):
        frames.add_argument(name, type=Path)
    frames.add_argument("size")
    frames.add_argument("times", nargs="+")
    frames.add_argument("--kapak", action="store_true")
    frames.add_argument("--kapak-sahne", type=Path)
    video = commands.add_parser("video")
    for name in ("sahne", "bindirme", "final"):
        video.add_argument(name, type=Path)
    video.add_argument("total", type=int)
    video.add_argument("size")
    video.add_argument("fps", type=int)
    video.add_argument("--review", type=Path)
    args = parser.parse_args()
    if args.mode == "adet":
        print(kare_sayisi(read_json(args.lines)["dur"], args.fps))
    elif args.mode == "kare":
        if args.kapak_sahne is not None and (not args.kapak or len(args.times) != 1):
            raise ValueError("--kapak-sahne yalnız tek kapak karesiyle kullanılabilir")
        try:
            render_kareler(args.sahne, args.bindirme, args.out, args.size, args.times,
                           cover=args.kapak, sahne_cikti=args.kapak_sahne)
        except subprocess.CalledProcessError as error:
            if error.returncode == 124:
                return 124
            raise
    else:
        w, h = map(int, args.size.split("x"))
        video_birlestir(args.sahne, args.bindirme, args.final, args.review, args.total, w, h, args.fps)
    return 0


if __name__ == "__main__":
    raise SystemExit(calistir(main))
