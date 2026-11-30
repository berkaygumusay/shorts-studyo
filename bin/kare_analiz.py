#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy"]
# ///
"""2 Hz karelerinden kotu araliklari, sabit katmanlari ve hareket merkezini cikarir."""
import argparse
import json
import math
import os
import signal
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

HZ = 2
GENISLIK = 320
PENCERE = 4
PENCERE_ORNEK = PENCERE * HZ


def hata_metni(metin):
    return " | ".join(metin.strip().splitlines()[-3:]) or "?"


def kaynak_bilgisi(video):
    sonuc = subprocess.run(
        ["ffprobe", "-v", "error", "-protocol_whitelist", "file,pipe", "-select_streams", "v:0",
         "-show_entries", "stream=width,height,duration:stream_tags=rotate:stream_side_data=rotation:format=duration",
         "-of", "json", str(video)], stdin=subprocess.DEVNULL, capture_output=True, text=True, errors="replace")
    if sonuc.returncode:
        raise ValueError(f"ffprobe: {hata_metni(sonuc.stderr)}")
    bilgi = json.loads(sonuc.stdout)
    if not bilgi.get("streams"):
        raise ValueError("goruntu akisi yok")
    akis = bilgi["streams"][0]
    w, h = akis["width"], akis["height"]
    matris = next((veri["rotation"] for veri in akis.get("side_data_list", []) if "rotation" in veri), None)
    etiket = next((v for k, v in akis.get("tags", {}).items() if k.lower() == "rotate"), 0)
    donus = float(matris if matris is not None else etiket) % 360
    if abs(donus % 180 - 90) < 1:
        w, h = h, w
    # Display matrix'i ffmpeg uygular. Yalniz eski rotate etiketi varsa suzgeci kendimiz ekleriz.
    donus_suzgeci = ""
    if matris is None and donus:
        if abs(donus - 90) < 1:
            donus_suzgeci = "transpose=cclock,"
        elif abs(donus - 270) < 1:
            donus_suzgeci = "transpose=clock,"
        elif abs(donus - 180) < 1:
            donus_suzgeci = "hflip,vflip,"
        else:
            donus_suzgeci = f"rotate={-donus * math.pi / 180},"
    if min(w, h) <= 0:
        raise ValueError("gecersiz goruntu boyutu")
    for deger in (akis.get("duration"), bilgi.get("format", {}).get("duration")):
        try:
            sure = float(deger)
        except (TypeError, ValueError):
            continue
        if math.isfinite(sure) and sure > 0:
            return w, h, sure, donus_suzgeci
    return w, h, None, donus_suzgeci


def turevler(kare):
    """4 komsulu Laplacian varyansi ve 3x3 Sobel buyuklugu."""
    p = np.pad(kare, 1, mode="edge")
    sl, s, sr = p[:-2, :-2], p[:-2, 1:-1], p[:-2, 2:]
    l, r = p[1:-1, :-2], p[1:-1, 2:]
    al, a, ar = p[2:, :-2], p[2:, 1:-1], p[2:, 2:]
    lap = s + l - 4 * kare + r + a
    dx = sr + 2 * r + ar - sl - 2 * l - al
    dy = al + 2 * a + ar - sl - 2 * s - sr
    return lap.var(dtype=np.float64), np.hypot(dx, dy)


def siyah_bant(satirlar):
    siyah = (satirlar.mean(axis=1) < 18) & (satirlar.std(axis=1) < 3)
    return int(np.count_nonzero(np.logical_and.accumulate(siyah)))


class CozmeHatasi(ValueError):
    pass


def olc(video, boyut, pencereler, donus_suzgeci, *, donanim=False):
    if donanim and sys.platform == "darwin":
        try:
            return olc_tek(video, boyut, pencereler, donus_suzgeci, ("-hwaccel", "videotoolbox"))
        except CozmeHatasi:
            print("UYARI: donanım çözücü başarısız, yazılıma düşüldü (kare_analiz)", file=sys.stderr, flush=True)
            pencereler.seek(0)
            pencereler.truncate()
    return olc_tek(video, boyut, pencereler, donus_suzgeci, ())


def olc_tek(video, boyut, pencereler, donus_suzgeci, giris_secenekleri):
    komut = ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-protocol_whitelist", "file,pipe",
             *(["-noautorotate"] if donus_suzgeci else []), *giris_secenekleri, "-i", str(video), "-map", "0:v:0",
             "-vf", donus_suzgeci + "fps=2,scale=320:-2,format=gray",
             "-an", "-sn", "-dn", "-threads:v", "1", "-f", "rawvideo", "-"]
    parlaklik, lap, farklar, donuk_farklar = [], [], [], []
    toplam, kare_toplam, kenar_toplam = (np.zeros(boyut, dtype=np.float64) for _ in range(3))
    enerji = np.zeros(boyut, dtype=np.uint16)
    bant_siniri = boyut[0] * 12 // 100
    onceki = None
    onceki_ust = onceki_alt = 0
    eksik_kare = False
    with tempfile.TemporaryFile() as stderr, subprocess.Popen(
            komut, stdout=subprocess.PIPE, stderr=stderr) as surec:
        try:
            while veri := surec.stdout.read(enerji.size):
                if len(veri) != enerji.size:
                    eksik_kare = True
                    break
                i = len(parlaklik)
                if i and i % PENCERE_ORNEK == 0:
                    enerji.tofile(pencereler)
                    enerji.fill(0)
                kare = np.frombuffer(veri, dtype=np.uint8).reshape(boyut).astype(np.float32)
                parlaklik.append(kare.mean())
                varyans, kenar = turevler(kare)
                lap.append(varyans)
                toplam += kare
                kare_toplam += kare * kare
                kenar_toplam += kenar
                ust = siyah_bant(kare[:bant_siniri])
                alt = siyah_bant(kare[::-1][:bant_siniri])
                if onceki is not None:
                    fark = np.abs(kare - onceki)
                    farklar.append(fark.mean(dtype=np.float64))
                    etkin = fark[min(ust, onceki_ust):boyut[0] - min(alt, onceki_alt)]
                    donuk_farklar.append(etkin.mean(dtype=np.float64))
                    enerji += fark.astype(np.uint16)
                onceki = kare
                onceki_ust, onceki_alt = ust, alt
        except BaseException:
            surec.kill()
            raise
        kod = surec.wait()
        if kod == 255 or any(kod in (-iptal, 128 + iptal) for iptal in (signal.SIGINT, signal.SIGKILL, signal.SIGTERM)):
            raise SystemExit(128 - kod if kod < 0 else kod)
        if eksik_kare:
            raise CozmeHatasi("eksik ham kare")
        if kod:
            stderr.seek(0)
            raise CozmeHatasi(f"ffmpeg: {hata_metni(stderr.read().decode(errors='replace'))}")
    if not parlaklik:
        raise CozmeHatasi("ornek kare yok")
    enerji.tofile(pencereler)
    pencereler.seek(0)
    n = len(parlaklik)
    katmanlar = []
    if n >= 20 and np.median(farklar) >= 1.0:
        varyans = kare_toplam / n - (toplam / n) ** 2
        kenar = kenar_toplam / n
        # Sobel kenarinin 3x3 komsulugu da sabit olmali; hareketli zeminle siniri alma.
        h, w = boyut
        sabit = np.pad(varyans < 4 ** 2, 1, mode="edge")
        sabit_komsuluk = np.logical_and.reduce([sabit[y:y + h, x:x + w] for y in range(3) for x in range(3)])
        katmanlar = bolgeler(sabit_komsuluk & (kenar > np.percentile(kenar, 90)))
    return np.array(parlaklik), np.array(lap), np.array(farklar), np.array(donuk_farklar), katmanlar


def bolgeler(maske):
    """3x3 genisletmeden sonra 8 komsulukla bolge alanini ve kutusunu bulur."""
    h, w = maske.shape
    p = np.pad(maske, 1)
    genis = np.logical_or.reduce([p[y:y + h, x:x + w] for y in range(3) for x in range(3)])
    # Dis kenardaki bos cerceve, dogrusal indislerde satirlarin birbirine baglanmasini onler.
    adim = w + 2
    komsular = (-adim - 1, -adim, -adim + 1, -1, 1, adim - 1, adim, adim + 1)
    kalan = set(np.flatnonzero(np.pad(genis, 1)).tolist())
    kutular = []
    while kalan:
        bas = kalan.pop()
        y0, x0 = y1, x1 = divmod(bas, adim)
        yigin = [bas]
        alan = 0
        while yigin:
            i = yigin.pop()
            alan += 1
            y, x = divmod(i, adim)
            x0, x1 = min(x0, x), max(x1, x)
            y0, y1 = min(y0, y), max(y1, y)
            for ofset in komsular:
                j = i + ofset
                if j in kalan:
                    kalan.remove(j)
                    yigin.append(j)
        if alan >= maske.size * 0.002 and (x1 - x0 + 1) * (y1 - y0 + 1) <= maske.size * 0.05:
            kutular.append((alan, (x0 - 1, y0 - 1, x1, y1)))
    kutular.sort(key=lambda girdi: (-girdi[0], girdi[1]))
    return [kutu for _, kutu in kutular[:8]]


def araliklar(maske, asgari, sure):
    uclar = np.flatnonzero(np.diff(maske, prepend=False, append=False))
    for a, b in zip(uclar[::2], uclar[1::2]):
        if min(sure, b / HZ) - a / HZ >= asgari:
            yield a, b


def kotu_araliklar(parlaklik, lap, farklar, sure):
    sonuc = []
    siyah_maske = parlaklik < 18
    siyah = list(araliklar(siyah_maske, 1, sure))
    donuk_maske = np.r_[False, farklar < 0.8]
    bulanik_maske = ~siyah_maske & (lap < min(40, 0.25 * np.median(lap)))
    for a, b in siyah:
        donuk_maske[a:b] = False
    for tur, liste in (("siyah", siyah), ("donuk", araliklar(donuk_maske, 1.5, sure)),
                       ("bulanik", araliklar(bulanik_maske, 1, sure))):
        sonuc.extend({"tur": tur, "bas": round(a / HZ, 2), "son": round(min(sure, b / HZ), 2)}
                     for a, b in liste)
    return sorted(sonuc, key=lambda aralik: aralik["bas"])


def kaynak_kutulari(kutular, boyut, w, h):
    oh, ow = boyut
    sonuc = []
    for x0, y0, x1, y1 in kutular:
        sol, ust = x0 * w // ow, y0 * h // oh
        sag, alt = math.ceil(x1 * w / ow), math.ceil(y1 * h / oh)
        if (sag - sol) * (alt - ust) <= w * h * 0.05:
            sonuc.append({"x0": sol, "y0": ust, "x1": sag, "y1": alt})
    return sonuc


def kadrajlar(pencereler, boyut, kutular, farklar, sure):
    h, w = boyut
    ortanca = np.median(farklar) if farklar.size else 0
    xs, ys = (np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h
    for i, bas in enumerate(range(0, math.ceil(sure), PENCERE)):
        enerji = np.fromfile(pencereler, dtype=np.uint16, count=h * w)
        ilk_fark = max(1, i * PENCERE_ORNEK)
        n = min(len(farklar) + 1, (i + 1) * PENCERE_ORNEK) - ilk_fark
        x = y = 0.5
        if enerji.size and n > 0:
            enerji = enerji.reshape(boyut)
            for x0, y0, x1, y1 in kutular:
                enerji[y0:y1, x0:x1] = 0
            toplam = enerji.sum()
            if toplam and toplam / (enerji.size * n) >= ortanca:
                x = round(float(xs @ enerji.sum(axis=0) / toplam), 3)
                y = round(float(ys @ enerji.sum(axis=1) / toplam), 3)
        yield {"bas": bas, "son": round(min(bas + PENCERE, sure), 2), "x": x, "y": y}


def analiz(video, *, donanim=False):
    w, h, sure, donus_suzgeci = kaynak_bilgisi(video)
    # scale=320:-2, orani koruyan yuksekligi en yakin cift sayiya yuvarlar.
    boyut = (max(2, 2 * ((GENISLIK * h + w) // (2 * w))), GENISLIK)
    # Katmanlar son kareden sonra belli olur. Pencere haritalari RAM yerine gecici dosyada tutulur.
    with tempfile.TemporaryFile() as pencereler:
        parlaklik, lap, fark, donuk_fark, kutular = olc(video, boyut, pencereler, donus_suzgeci, donanim=donanim)
        sure = sure or len(parlaklik) / HZ
        return {"surum": 1, "kaynak": {"w": w, "h": h, "sure": round(sure, 2)}, "ornek_hz": HZ,
                "kotu": kotu_araliklar(parlaklik, lap, donuk_fark, sure),
                "katman": kaynak_kutulari(kutular, boyut, w, h),
                "kadraj": list(kadrajlar(pencereler, boyut, kutular, fark, sure))}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("video", type=Path)
    ap.add_argument("--cikti", required=True, type=Path)
    ap.add_argument("--donanim", action="store_true", help="macOS'ta VideoToolbox'u dene")
    a = ap.parse_args()
    try:
        veri = analiz(a.video.resolve(), donanim=a.donanim)
        with tempfile.TemporaryDirectory(dir=a.cikti.parent) as gecici:
            ara = Path(gecici) / "analiz.json"
            ara.write_text(json.dumps(veri, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
            os.replace(ara, a.cikti)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        sys.exit(f"kare analizi: {hata_metni(str(exc))}")


if __name__ == "__main__":
    main()
