"""Yapım karelerindeki yazıyı onaylı metin, zamanlama ve kanal profiliyle denetler."""

import argparse
from collections import defaultdict
from functools import lru_cache
import json
import math
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from time import perf_counter
import unicodedata

from ocr import kareleri_oku


GUVEN_ESIGI = 0.5
KARISIMLAR = str.maketrans("0158l", "oisbi")


def ham_sozcukler(metin):
    return re.findall(r"[^\W_]+(?:['’][^\W_]+)*", unicodedata.normalize("NFC", metin))


def katla(sozcuk):
    harfler = unicodedata.normalize("NFKD", sozcuk.casefold().replace("ı", "i"))
    return "".join(harf for harf in harfler if harf.isalnum())


def karisimlari_duzelt(sozcuk):
    return sozcuk.translate(KARISIMLAR).replace("rn", "m")


def sozcukler(metin):
    return tuple(katla(sozcuk) for sozcuk in ham_sozcukler(metin))


@lru_cache(maxsize=4096)
def sozcuk_eslesir(a, b):
    a_duz, b_duz = karisimlari_duzelt(a), karisimlari_duzelt(b)
    if a_duz == b_duz:
        return True
    if max(len(a), len(b)) < 5 or abs(len(a_duz) - len(b_duz)) > 1:
        return False
    if len(a_duz) == len(b_duz):
        return sum(x != y for x, y in zip(a_duz, b_duz)) == 1
    kisa, uzun = sorted((a_duz, b_duz), key=len)
    ilk_fark = next((i for i, (x, y) in enumerate(zip(kisa, uzun)) if x != y), len(kisa))
    return kisa[ilk_fark:] == uzun[ilk_fark + 1:]


def satir_eslesir(beklenen, okunan):
    # Aynı karede, okuma sırasındaki en uzun ortak token dizisi. Her token bir kez sayılır.
    onceki = [0] * (len(beklenen) + 1)
    for token in okunan:
        simdiki = [0]
        for i, sozcuk in enumerate(beklenen):
            simdiki.append(onceki[i] + 1 if sozcuk_eslesir(sozcuk, token)
                           else max(onceki[i + 1], simdiki[-1]))
        onceki = simdiki
    return 5 * onceki[-1] >= 4 * len(beklenen)


def sayi(deger):
    if type(deger) not in (int, float) or not math.isfinite(deger):
        raise ValueError("geçersiz OCR zamanı veya koordinatı")
    return deger


def iki_kare(video, bas, son):
    return [(video, bas + (son - bas) * oran) for oran in (0.35, 0.65)]


def ornekler(video, zamanlama):
    sure = sayi(zamanlama["dur"])
    satirlar = zamanlama["lines"]
    if not isinstance(satirlar, list) or not 1 <= len(satirlar) <= 60:
        raise ValueError("anlatım satırları geçersiz")
    solma, kapanis = (sayi(zamanlama["fade"][alan]) for alan in ("t0", "t1"))
    if not 0 < solma < kapanis < sure:
        raise ValueError("künye kare zamanı geçersiz")
    cumle_kareleri = []
    onceki_son = 0
    for satir in satirlar:
        bas, son = sayi(satir["t0"]), sayi(satir["t1"])
        if not onceki_son <= bas < son <= solma or not sozcukler(satir["text"]):
            raise ValueError("anlatım satırı veya kare zamanı geçersiz")
        cumle_kareleri.append(iki_kare(video, bas, son))
        onceki_son = son
    return cumle_kareleri, iki_kare(video, 0, satirlar[0]["t1"]), iki_kare(video, kapanis, sure)


def guvenli_alanlar(profil):
    w, h = (sayi(profil["kare"][alan]) for alan in ("w", "h"))
    alanlar = []
    for ad in ("metin", "kunye", "rozet"):
        if ad != "metin" and ad not in profil:
            continue
        x0, y0, x1, y1 = (sayi(profil[ad][alan]) for alan in ("x0", "y0", "x1", "y1"))
        if not (0 <= x0 < x1 <= w and 0 <= y0 < y1 <= h):
            raise ValueError(f"geçersiz güvenli alan: {ad}")
        alanlar.append((x0 / w, y0 / h, x1 / w, y1 / h))
    return alanlar


def alanda_mi(kutu, alanlar):
    x, y, w, h = kutu
    # Normalize koordinatları toplarken oluşan kayan nokta yuvarlaması.
    epsilon = 1e-9
    return any(x0 <= x + epsilon and y0 <= y + epsilon and x + w <= x1 + epsilon and y + h <= y1 + epsilon
               for x0, y0, x1, y1 in alanlar)


def kare_cikar(kaynak, zaman, hedef):
    # Seeking on a still image can discard its only frame even at time zero.
    konum = ["-ss", f"{zaman:.6f}"] if zaman > 0 else []
    subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-threads", "2", *konum,
         "-protocol_whitelist", "file", "-i", str(kaynak), "-map", "0:v:0", "-frames:v", "1",
         "-vf", "scale=1080:1080:force_original_aspect_ratio=decrease", "-filter_threads", "2",
         "-threads", "2", str(hedef)],
        capture_output=True, check=True, timeout=30,
    )
    if not hedef.is_file() or not hedef.stat().st_size:
        raise ValueError("örnek kare çıkarılamadı")


def denetle(okunan, zamanlar, izinli, alanlar, beklenenler, logo, kapanis):
    izinli_sozcukler = {token for metin in izinli for token in sozcukler(metin)}
    tam_izinli = {karisimlari_duzelt(sozcuk) for sozcuk in izinli_sozcukler}
    nedenler = []
    satirlar = defaultdict(list)
    for kare, guven, metin, kutu in okunan:
        if guven < GUVEN_ESIGI:
            continue
        t = zamanlar[kare]
        satirlar[kare].append((kutu, metin))
        onaysiz = {}
        if not (logo and kare in kapanis and sozcuk_eslesir(katla(metin.strip()), logo)):
            for ham in ham_sozcukler(metin):
                token = katla(ham)
                duz = karisimlari_duzelt(token)
                if duz not in tam_izinli and not any(sozcuk_eslesir(token, soz) for soz in izinli_sozcukler):
                    onaysiz.setdefault(duz, ham)
        if onaysiz:
            nedenler.append({"tur": "onaysiz", "t": t, "metin": metin,
                             "ayrinti": "İzinli olmayan sözcük: " + ", ".join(onaysiz.values())})
        if not alanda_mi(kutu, alanlar):
            nedenler.append({"tur": "alan_disi", "t": t, "metin": metin,
                             "ayrinti": "OCR kutusu profilin güvenli alanlarının dışında"})

    kare_metinleri = {
        kare: sozcukler(" ".join(metin for _, metin in sorted(satirlar[kare], key=lambda satir: (satir[0][1], satir[0][0]))))
        for kare in zamanlar
    }
    for tur, kareler, secenekler, ayrinti in beklenenler:
        if not any(satir_eslesir(sozcukler(metin), kare_metinleri[kare]) for kare in kareler for metin in secenekler):
            nedenler.append({"tur": tur, "t": zamanlar[kareler[0]], "metin": secenekler[0], "ayrinti": ayrinti})
    return nedenler


def metin_listesi(deger):
    if not isinstance(deger, list) or any(not isinstance(metin, str) for metin in deger):
        raise ValueError("izinli metin listesi geçersiz")
    return deger


def kanal_metinleri(kanal):
    program = kanal["program_adi"]
    adaylar = [kanal.get(alan) for alan in ("kapanis_kunyesi", "ad", "kullanici_adi")]
    adaylar = metin_listesi([metin for metin in adaylar if metin is not None])
    kunye = [metin for metin in adaylar if sozcukler(metin) and katla(metin) != "bilinmiyor"]
    if not kunye or not sozcukler(program):
        raise ValueError("kanal künyesi veya program adı geçersiz")
    # Markalı şablonun metin biçimindeki logosu, kapanış künyesinin baş harfleriyle okunabilir.
    logo = ""
    if kanal.get("marka_paleti") and not kanal.get("logo_svg"):
        logo = "".join(soz[0] for soz in sozcukler(kanal.get("kapanis_kunyesi") or ""))
    return program, kunye, logo


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("lines", type=Path)
    parser.add_argument("--izinli", required=True, type=Path)
    parser.add_argument("--kanal", required=True, type=Path)
    args = parser.parse_args(argv)
    baslama = perf_counter()
    zamanlar, nedenler = {}, []
    kod = 2
    try:
        zamanlama = json.loads(args.lines.read_text(encoding="utf-8"))
        kanal = json.loads(args.kanal.read_text(encoding="utf-8"))
        izinli = metin_listesi(json.loads(args.izinli.read_text(encoding="utf-8")))
        alanlar = guvenli_alanlar(kanal["profil"])
        program, kunye, logo = kanal_metinleri(kanal)
        video = args.video.resolve()
        cumleler, acilis, kapanis = ornekler(video, zamanlama)
        izinli += [program, *kunye, *(satir["text"] for satir in zamanlama["lines"])]
        kapak = video.with_name("cover.jpg")
        with TemporaryDirectory(prefix="bolum-ocr-") as gecici:
            def cikar(ornekler):
                kareler = []
                for kaynak, zaman in ornekler:
                    kare = Path(gecici) / f"{len(zamanlar)}.jpg"
                    kare_cikar(kaynak, zaman, kare)
                    zamanlar[kare] = zaman
                    kareler.append(kare)
                return kareler

            beklenenler = [("eksik_cumle", cikar(ornek), [satir["text"]], f"{i}. cümle ekranda okunmadı")
                           for i, (ornek, satir) in enumerate(zip(cumleler, zamanlama["lines"]), start=1)]
            beklenenler.append(("kunye_yok", cikar(acilis), [program], "Açılışta program adı okunmadı"))
            kapanis_kareleri = cikar(kapanis)
            beklenenler.append(("kunye_yok", kapanis_kareleri, kunye, "Kapanışta kanal künyesi okunmadı"))
            if kapak.is_file():
                cikar([(kapak, 0)])
            okunan = kareleri_oku(list(zamanlar), kutulu=True)
            if okunan is None:
                raise ValueError("Vision çalıştırıcısı bulunamadı")
            nedenler = denetle(okunan, zamanlar, izinli, alanlar, beklenenler, logo, kapanis_kareleri)
            kod = int(bool(nedenler))
    except (OSError, subprocess.SubprocessError, ValueError, TypeError, KeyError, OverflowError) as hata:
        print(f"OCR yapılamadı: {hata}", file=sys.stderr)
    print(json.dumps({"gecti": kod == 0, "nedenler": nedenler, "kare_sayisi": len(zamanlar),
                      "sure_sn": round(perf_counter() - baslama, 3)}, ensure_ascii=False))
    return kod


if __name__ == "__main__":
    raise SystemExit(main())
