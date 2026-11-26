#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "opencv-python-headless", "pillow"]
# ///
"""Render edilmiş videodan kapak adayları ve montajın altyazısından SRT üret."""
import json
import os
import signal
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image

from kontrol import kur_modul  # montaj/kur.py içe aktarılırken OpenCV de yüklenir.

ORNEK_BOYUTU = (270, 480)
KAPAK_BOYUTU = (1080, 1920)
FPS = 2
AZAMI_ADAY = 6


def kareleri_oku(video, *giris, filtre, cikis=()):
    r = subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", *giris, "-i", str(video), "-map", "0:v:0",
         "-vf", filtre, *cikis, "-threads:v", "1", "-f", "rawvideo", "pipe:1"],
        capture_output=True,
    )
    if r.returncode:
        satirlar = r.stderr.decode("utf-8", errors="replace").strip().splitlines()
        raise ValueError(f"ffmpeg: {satirlar[-1] if satirlar else r.returncode}")
    return r.stdout


def kapak_adaylari(video):
    w, h = ORNEK_BOYUTU
    ham = kareleri_oku(video, filtre=f"fps={FPS}:start_time=0:round=up,scale={w}:{h},format=gray")
    if not ham:
        raise ValueError("videodan kare okunamadı")
    kareler = np.frombuffer(ham, dtype=np.uint8).reshape(-1, h, w)
    olcumler = []
    for i, kare in enumerate(kareler):
        g = kare.astype(np.float32)
        laplace = g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:] - 4 * g[1:-1, 1:-1]
        olcumler.append((i / FPS, float(laplace.var()), float(g.mean())))

    esik = 0.4 * np.median([netlik for _, netlik, _ in olcumler])
    sirali = sorted(olcumler, key=lambda o: o[1], reverse=True)
    secilenler = []
    for zaman, netlik, parlaklik in sirali:
        if parlaklik >= 25 and netlik >= esik and all(abs(zaman - t) >= 2.0 for t, _ in secilenler):
            secilenler.append((zaman, netlik))
            if len(secilenler) == AZAMI_ADAY:
                break
    if not secilenler:
        zaman, netlik, _ = sirali[0]
        secilenler.append((zaman, netlik))
    return [
        {"sira": n, "zaman": zaman, "netlik": round(netlik, 1), "dosya": f"kapak-{n}.jpg"}
        for n, (zaman, netlik) in enumerate(secilenler, 1)
    ]


def kapak_yaz(video, aday, hedef):
    w, h = KAPAK_BOYUTU
    ham = kareleri_oku(video, "-ss", str(aday["zaman"]),
                      filtre=f"scale={w}:{h},format=rgb24", cikis=("-frames:v", "1"))
    if len(ham) != w * h * 3:
        raise ValueError(f"{aday['zaman']} sn kapak karesi okunamadı")
    with Image.frombytes("RGB", KAPAK_BOYUTU, ham) as im:
        im.save(hedef, quality=90)


def srt_zamani(saniye):
    saniye, ms = divmod(max(0, round(saniye * 1000)), 1000)
    dakika, sn = divmod(saniye, 60)
    saat, dk = divmod(dakika, 60)
    return f"{saat:02d}:{dk:02d}:{sn:02d},{ms:03d}"


def altyazi_srt(is_dizini, A):
    if not A.get("kelimeler"):
        return ""
    try:
        kelimeler = json.loads((is_dizini / A["kelimeler"]).read_text(encoding="utf-8")).get("words", [])
    except FileNotFoundError:
        return ""
    if not kelimeler:
        return ""
    kur = kur_modul()
    kur.stil_yukle(A, fontu_sabitle=False)
    cfg = {**(A.get("altyazi") or {}), **kur.STIL.get("altyazi", {})}
    kelimeler = kur.kelimeleri_duzelt(kelimeler, cfg.get("birlestir", []))
    kayma = float(A.get("anlatim_t", 0))
    kelimeler = [dict(w, start=w["start"] + kayma, end=w["end"] + kayma) for w in kelimeler]
    parcalar = kur.altyazi_parcala(kelimeler, cfg, float(A["sure"]))
    return "\n".join(
        f"{i}\n{srt_zamani(bas)} --> {srt_zamani(son)}\n{yazi}\n"
        for i, (bas, son, yazi, _) in enumerate(parcalar, 1)
    )


def uret(is_dizini, paket):
    A = json.loads((is_dizini / "cekimler.json").read_text(encoding="utf-8"))["ayar"]
    video = is_dizini / A["cikti"]
    adaylar = kapak_adaylari(video)
    srt = altyazi_srt(is_dizini, A)
    ad = is_dizini.name
    kapak = paket / "kapak"
    if kapak.is_symlink():
        raise ValueError("kapak dizini sembolik bağ")
    paket.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".yayin-", dir=paket) as ara:
        gecici = Path(ara)
        for aday in adaylar:
            kapak_yaz(video, aday, gecici / aday["dosya"])
        (gecici / "kapak.json").write_text(json.dumps({"adaylar": adaylar}, ensure_ascii=False) + "\n", encoding="utf-8")
        srt_dosyasi = f"{ad}.srt"
        if srt:
            (gecici / srt_dosyasi).write_text(srt, encoding="utf-8")
        kapak.mkdir(exist_ok=True)
        for aday in adaylar:
            dosya = aday["dosya"]
            os.replace(gecici / dosya, kapak / dosya)
        for n in range(len(adaylar) + 1, AZAMI_ADAY + 1):
            (kapak / f"kapak-{n}.jpg").unlink(missing_ok=True)
        if srt:
            os.replace(gecici / srt_dosyasi, paket / srt_dosyasi)
        else:
            (paket / srt_dosyasi).unlink(missing_ok=True)
        os.replace(gecici / "kapak.json", kapak / "kapak.json")


def main():
    if len(sys.argv) != 3:
        sys.exit("kullanım: yayin_paketi.py <iş klasörü> <paket dizini>")
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    try:
        uret(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
    except Exception as e:
        sys.exit("yayın paketi: " + " ".join(str(e).splitlines()))


if __name__ == "__main__":
    main()
