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


ASGARI_GUVEN = 0.3
GUVEN_ESIGI = 0.5
KARISIMLAR = str.maketrans("01", "ol")


def ham_sozcukler(metin):
    return re.findall(r"[^\W_]+(?:['’][^\W_]+)*", unicodedata.normalize("NFC", metin))


def katla(sozcuk):
    harfler = unicodedata.normalize("NFKD", sozcuk.casefold().replace("ı", "i"))
    return "".join(harf for harf in harfler if harf.isalnum())


def sozcukler(metin):
    return tuple(katla(sozcuk) for sozcuk in ham_sozcukler(metin))


BIREBIR_SOZCUKLER = frozenset(sozcukler(
    "not no never none nothing nobody without million billion thousand hundred first last "
    "değil yok hiç asla milyon milyar bin yüz ilk son"
))


@lru_cache(maxsize=4096)
def sozcuk_eslesir(beklenen, okunan):
    if beklenen == okunan:
        return True
    if beklenen in BIREBIR_SOZCUKLER or okunan in BIREBIR_SOZCUKLER:
        return False
    if not (beklenen.isalpha() and okunan.isalpha()):
        # Saf rakamlar değişmeden kalır. Harf içeren kodlara yalnız 0/O ve 1/l uygulanır.
        return (any(harf.isalpha() for harf in beklenen) and any(harf.isalpha() for harf in okunan)
                and beklenen.translate(KARISIMLAR) == okunan.translate(KARISIMLAR))
    if min(len(beklenen), len(okunan)) < 6 or abs(len(beklenen) - len(okunan)) > 1:
        return False
    if len(beklenen) == len(okunan):
        return sum(x != y for x, y in zip(beklenen, okunan)) == 1
    kisa, uzun = sorted((beklenen, okunan), key=len)
    ilk_fark = next((i for i, (x, y) in enumerate(zip(kisa, uzun)) if x != y), len(kisa))
    return kisa[ilk_fark:] == uzun[ilk_fark + 1:]


def hizalanan_sozcukler(beklenen, okunan):
    adet = 0
    for asil, token in zip(beklenen, okunan):
        if not sozcuk_eslesir(asil, token):
            break
        adet += 1
    return adet


def satir_izinli_mi(okunan, ifadeler):
    return any(hizalanan_sozcukler(ifade[i:], okunan) == len(okunan)
               for ifade in ifadeler for i in range(len(ifade) - len(okunan) + 1))


def cumle_okundu_mu(beklenen, kare_metinleri):
    # Her kare aynı hizalamadan devam eder. Kareler arasında altyazı parçaları değişebilir.
    siradaki = 0
    for okunan in kare_metinleri:
        kalan = beklenen[siradaki:]
        siradaki += max((hizalanan_sozcukler(kalan, okunan[i:]) for i in range(len(okunan))), default=0)
        if siradaki == len(beklenen):
            return True
    return False


def sayi(deger):
    if type(deger) not in (int, float) or not math.isfinite(deger):
        raise ValueError("geçersiz OCR zamanı veya koordinatı")
    return deger


def video_suresi(video):
    sonuc = subprocess.run(
        ["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-select_streams", "v:0",
         "-show_entries", "stream=duration", "-of", "csv=p=0", str(video)],
        capture_output=True, check=True, timeout=30,
    )
    sure = sayi(float(sonuc.stdout))
    if sure <= 0:
        raise ValueError("video süresi geçersiz")
    return sure


def ornekler(zamanlama, video_sure):
    sure = sayi(zamanlama["dur"])
    satirlar = zamanlama["lines"]
    if not isinstance(satirlar, list) or not 1 <= len(satirlar) <= 60:
        raise ValueError("anlatım satırları geçersiz")
    solma, kapanis = (sayi(zamanlama["fade"][alan]) for alan in ("t0", "t1"))
    if not 0 < solma < kapanis < min(sure, video_sure):
        raise ValueError("künye kare zamanı geçersiz")
    zamanlar = [i / 2 for i in range(math.ceil(video_sure * 2))]

    def aralik(bas, son):
        kareler = [t for t in zamanlar if bas <= t < son]
        # Bir cümle 0,5 saniyeden kısa olabilir ve örnekleme ızgarasına denk gelmeyebilir.
        if not kareler:
            kareler.append(bas + (son - bas) / 2)
        return kareler

    cumle_kareleri = []
    onceki_son = 0
    for satir in satirlar:
        bas, son = sayi(satir["t0"]), sayi(satir["t1"])
        if not onceki_son <= bas < son <= solma or not sozcukler(satir["text"]):
            raise ValueError("anlatım satırı veya kare zamanı geçersiz")
        cumle_kareleri.append(aralik(bas, son))
        onceki_son = son
    acilis = aralik(0, satirlar[0]["t1"])
    kapanis = aralik(kapanis, video_sure)
    return sorted(set(zamanlar + acilis + kapanis).union(*cumle_kareleri)), cumle_kareleri, acilis, kapanis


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
    ifadeler = tuple(filter(None, map(sozcukler, izinli)))
    nedenler = []
    satirlar = defaultdict(list)
    for kare, guven, metin, kutu in okunan:
        if guven < ASGARI_GUVEN:
            continue
        t = zamanlar[kare]
        tokenler = sozcukler(metin)
        if tokenler and not (logo and kare in kapanis and tokenler == (logo,)):
            if not satir_izinli_mi(tokenler, ifadeler):
                ayrinti = "Belirsiz yazı" if guven < GUVEN_ESIGI else "Onaysız yazı"
                nedenler.append({"tur": "onaysiz", "t": t, "metin": metin, "ayrinti": ayrinti})
        if kutu is None or not alanda_mi(kutu, alanlar):
            ayrinti = ("OCR kutusu geçersiz" if kutu is None
                       else "OCR kutusu profilin güvenli alanlarının dışında")
            nedenler.append({"tur": "alan_disi", "t": t, "metin": metin, "ayrinti": ayrinti})
        if kutu is not None:
            satirlar[kare].append((kutu, tokenler))

    kare_metinleri = {
        kare: tuple(token for _, satir in sorted(satirlar[kare], key=lambda satir: (satir[0][1], satir[0][0]))
                    for token in satir)
        for kare in zamanlar
    }
    for tur, kareler, secenekler, ayrinti in beklenenler:
        metinler = [kare_metinleri[kare] for kare in kareler]
        if tur == "eksik_cumle":
            okundu = cumle_okundu_mu(sozcukler(secenekler[0]), metinler)
        else:
            ifadeler = [sozcukler(metin) for metin in secenekler]
            okundu = any(satir_izinli_mi(ifade, metinler) for ifade in ifadeler)
        if not okundu:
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
    dusuk_guven_sayisi = 0
    kod = 2
    try:
        zamanlama = json.loads(args.lines.read_text(encoding="utf-8"))
        kanal = json.loads(args.kanal.read_text(encoding="utf-8"))
        izinli = metin_listesi(json.loads(args.izinli.read_text(encoding="utf-8")))
        alanlar = guvenli_alanlar(kanal["profil"])
        program, kunye, logo = kanal_metinleri(kanal)
        video = args.video.resolve()
        ornek_zamanlari, cumleler, acilis, kapanis = ornekler(zamanlama, video_suresi(video))
        izinli += [program, *kunye, *(satir["text"] for satir in zamanlama["lines"])]
        kapak = video.with_name("cover.jpg")
        if not kapak.is_file():
            raise ValueError("kapak bulunamadı")
        with TemporaryDirectory(prefix="bolum-ocr-") as gecici:
            video_kareleri = {}
            for zaman in ornek_zamanlari:
                kare = Path(gecici) / f"{len(zamanlar)}.jpg"
                kare_cikar(video, zaman, kare)
                zamanlar[kare] = zaman
                video_kareleri[zaman] = kare
            kare = Path(gecici) / "kapak.jpg"
            kare_cikar(kapak, 0, kare)
            zamanlar[kare] = 0

            def kareler(aralik):
                return [video_kareleri[t] for t in aralik]

            beklenenler = [("eksik_cumle", kareler(ornek), [satir["text"]], f"{i}. cümle ekranda okunmadı")
                           for i, (ornek, satir) in enumerate(zip(cumleler, zamanlama["lines"]), start=1)]
            beklenenler.append(("kunye_yok", kareler(acilis), [program], "Açılışta program adı okunmadı"))
            kapanis_kareleri = kareler(kapanis)
            beklenenler.append(("kunye_yok", kapanis_kareleri, kunye, "Kapanışta kanal künyesi okunmadı"))
            okunan = kareleri_oku(list(zamanlar), kutulu=True)
            if okunan is None:
                raise ValueError("Vision çalıştırıcısı bulunamadı")
            dusuk_guven_sayisi = sum(guven < ASGARI_GUVEN for _, guven, _, _ in okunan)
            nedenler = denetle(okunan, zamanlar, izinli, alanlar, beklenenler, logo, kapanis_kareleri)
            kod = int(bool(nedenler))
    except (OSError, subprocess.SubprocessError, ValueError, TypeError, KeyError, OverflowError) as hata:
        print(f"OCR yapılamadı: {hata}", file=sys.stderr)
    print(json.dumps({"gecti": kod == 0, "nedenler": nedenler, "kare_sayisi": len(zamanlar),
                      "dusuk_guven_sayisi": dusuk_guven_sayisi, "sure_sn": round(perf_counter() - baslama, 3)}, ensure_ascii=False))
    return kod


if __name__ == "__main__":
    raise SystemExit(main())
