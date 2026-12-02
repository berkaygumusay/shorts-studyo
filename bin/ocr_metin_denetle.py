"""Yapımın karelerindeki okunur metni onaylı sözcüklerle karşılaştırır."""

import argparse
import json
import math
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
import unicodedata

from ocr import kareleri_oku


def sozcukler(metin):
    # Unicode casefold, Türkçe büyük İ'nin birleşik noktasını ayrı bırakır.
    metin = unicodedata.normalize("NFKC", metin).casefold().replace("i\u0307", "i").replace("ı", "i")
    return {sozcuk for sozcuk in re.findall(r"[^\W_]+", metin) if len(sozcuk) >= 3}


def sayi(deger):
    if type(deger) not in (int, float) or not math.isfinite(deger):
        raise ValueError("geçersiz kare zamanı")
    return deger


def ornekler(video, zamanlama):
    sure = sayi(zamanlama["dur"])
    satirlar = zamanlama["lines"]
    if not isinstance(satirlar, list) or not 1 <= len(satirlar) <= 60:
        raise ValueError("anlatım satırları geçersiz")
    kareler = []
    for satir in satirlar:
        bas, son = sayi(satir["t0"]), sayi(satir["t1"])
        if not 0 <= bas < son <= sure:
            raise ValueError("anlatım kare zamanı geçersiz")
        kareler.append((video, (bas + son) / 2))
    kunye = sayi(zamanlama["fade"]["t1"])
    if not kareler[-1][1] < kunye < sure:
        raise ValueError("künye kare zamanı geçersiz")
    kapak = video.with_name("cover.jpg")
    return [*kareler, (kapak if kapak.is_file() else video, 0), (video, (kunye + sure) / 2)]


def kare_cikar(kaynak, zaman, hedef):
    subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-threads", "2", "-ss", f"{zaman:.6f}",
         "-protocol_whitelist", "file", "-i", str(kaynak), "-map", "0:v:0", "-frames:v", "1",
         "-vf", "scale=720:720:force_original_aspect_ratio=decrease", "-filter_threads", "2",
         "-threads", "2", str(hedef)],
        capture_output=True, check=True, timeout=30,
    )
    if not hedef.is_file() or not hedef.stat().st_size:
        raise ValueError("örnek kare çıkarılamadı")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("lines", type=Path)
    parser.add_argument("--izinli", required=True, type=Path)
    args = parser.parse_args(argv)
    try:
        zamanlama = json.loads(args.lines.read_text(encoding="utf-8"))
        izinli = json.loads(args.izinli.read_text(encoding="utf-8"))
        if not isinstance(izinli, list) or any(not isinstance(metin, str) for metin in izinli):
            raise ValueError("izinli metin listesi geçersiz")
        kareler = ornekler(args.video.resolve(), zamanlama)
        izinli.extend(satir["text"] for satir in zamanlama["lines"])
        izinli_sozcukler = set().union(*(sozcukler(metin) for metin in izinli))
        with TemporaryDirectory(prefix="bid-ocr-") as gecici:
            zamanlar = {}
            for sira, (kaynak, zaman) in enumerate(kareler):
                kare = Path(gecici) / f"{sira}.jpg"
                kare_cikar(kaynak, zaman, kare)
                zamanlar[kare] = zaman
            okunan = kareleri_oku(list(zamanlar))
            if okunan is None:
                raise ValueError("Vision çalıştırıcısı bulunamadı")
            onaysiz = [
                {"t": zamanlar[kare], "metin": metin} for kare, guven, metin in okunan
                if guven >= 0.5 and sozcukler(metin) - izinli_sozcukler
            ]
    except (OSError, subprocess.SubprocessError, ValueError, TypeError, KeyError, OverflowError) as hata:
        print(f"OCR yapılamadı: {hata}", file=sys.stderr)
        return 2
    if onaysiz:
        print(json.dumps({"onaysiz": onaysiz}, ensure_ascii=False))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
