#!/usr/bin/env python3
"""Yerel muzik ve SFX kitapligi. Gelen dosyalari kullanici saglar."""
import argparse
from collections import Counter
from datetime import datetime, timezone
import fcntl
import hashlib
import json
import math
import os
import re
import secrets
import shutil
import stat
import string
import subprocess
import sys
import tempfile
from pathlib import Path

import gecici_muzik
import oyun

UZANTILAR = {".wav", ".mp3", ".m4a", ".aif", ".aiff", ".flac"}
AZAMI_BOYUT = 100_000_000
ALFABE = string.ascii_lowercase + string.digits
KIMLIK = re.compile(r"m-[a-z0-9]{10}")


def kitaplik_koku():
    secim = os.environ.get("MOTOR_MUZIK")
    if secim:
        return Path(secim).expanduser().resolve()
    if sys.platform == "darwin":
        taban = Path.home() / "Library" / "Application Support"
    else:
        taban = Path(os.environ.get("XDG_DATA_HOME") or "~/.local/share").expanduser()
    return (taban / "shorts-studyo" / "muzik").resolve()


def ciplak_ad_mi(ad):
    return bool(ad and not ad.startswith(".") and ".." not in ad and "/" not in ad and "\\" not in ad)


def gelen_boyutu(yol):
    if not ciplak_ad_mi(yol.name) or yol.suffix.lower() not in UZANTILAR:
        return None
    try:
        durum = yol.lstat()
    except FileNotFoundError:
        return None
    if stat.S_ISREG(durum.st_mode) and durum.st_size <= AZAMI_BOYUT:
        return durum.st_size
    return None


def isaret_oku(yol):
    try:
        veri = json.loads(yol.read_text(encoding="utf-8"))
        return veri if isinstance(veri, dict) else {}
    except (FileNotFoundError, ValueError):
        return {}


def kullanimlar(isler):
    sayilar = Counter()
    for yol in isler.glob("*/ses/muzik.json"):
        kimlik = isaret_oku(yol).get("kimlik")
        if isinstance(kimlik, str):
            sayilar[kimlik] += 1
    return sayilar


def json_yaz(yol, veri):
    with tempfile.TemporaryDirectory(dir=yol.parent) as gecici:
        ara = Path(gecici) / yol.name
        ara.write_text(json.dumps(veri, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        os.replace(ara, yol)


def listele(kok, ogeler, isler):
    sayilar = kullanimlar(isler)
    gelen = kok / "gelen"
    dosyalar = [{"dosya": yol.name, "boyut": boyut} for yol in sorted(gelen.iterdir())
                if (boyut := gelen_boyutu(yol)) is not None]
    print(json.dumps({"gelen_dizin": str(gelen), "ogeler": [
        {**oge, "kullanim": sayilar[oge["kimlik"]]} for oge in ogeler], "gelen": dosyalar}, ensure_ascii=False))


def calistir(komut):
    sonuc = subprocess.run(komut, stdin=subprocess.DEVNULL, capture_output=True, text=True, errors="replace")
    if sonuc.returncode:
        ayrinti = " | ".join(sonuc.stderr.strip().splitlines()[-3:]) or "?"
        raise ValueError(f"{Path(komut[0]).name}: {ayrinti}")
    return sonuc.stdout


def ses_bilgisi(yol):
    veri = json.loads(calistir(["ffprobe", "-v", "error", "-protocol_whitelist", "file,pipe",
                              "-select_streams", "a:0", "-show_entries", "stream=index:format=duration",
                              "-of", "json", str(yol)]))
    if not veri.get("streams"):
        raise ValueError(f"ses akisi yok: {yol.name}")
    return veri.get("format", {})


def ses_suresi(yol):
    try:
        sure = float(ses_bilgisi(yol).get("duration", "nan"))
    except TypeError:
        sure = math.nan
    if not math.isfinite(sure) or sure <= 0:
        raise ValueError(f"gecerli ses suresi yok: {yol.name}")
    return sure


def ozet(yol):
    sonuc = hashlib.sha256()
    boyut = 0
    with yol.open("rb") as dosya:
        for parca in iter(lambda: dosya.read(1024 * 1024), b""):
            boyut += len(parca)
            sonuc.update(parca)
    return {"boyut": boyut, "sha256": sonuc.hexdigest()}


def dosya_durumu(durum):
    return durum.st_dev, durum.st_ino, durum.st_size, durum.st_mtime_ns


def al(kok, katalog, ogeler, a):
    if not ciplak_ad_mi(a.dosya_adi):
        raise ValueError("gelen dosyanin yalniz ciplak adi verilmeli")
    kaynak = kok / "gelen" / a.dosya_adi
    if gelen_boyutu(kaynak) is None:
        raise ValueError("gelen dosya yok ya da desteklenen duz bir ses dosyasi degil (en cok 100 MB)")
    var_olan = {oge["kimlik"] for oge in ogeler}
    while True:
        kimlik = "m-" + "".join(secrets.choice(ALFABE) for _ in range(10))
        hedef = kok / "parcalar" / f"{kimlik}.wav"
        if kimlik not in var_olan and not os.path.lexists(hedef):
            break

    with tempfile.TemporaryDirectory(dir=hedef.parent) as gecici:
        ara = Path(gecici)
        girdi, wav = ara / ("girdi" + kaynak.suffix.lower()), ara / "parca.wav"
        with os.fdopen(os.open(kaynak, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb", buffering=0) as dosya:
            durum = os.fstat(dosya.fileno())
            if not stat.S_ISREG(durum.st_mode):
                raise ValueError("gelen dosya duz bir ses dosyasi degil (en cok 100 MB)")
            if durum.st_size > AZAMI_BOYUT:
                sys.exit("dosya 100 MB'tan büyük ya da hâlâ yazılıyor")
            with girdi.open("wb") as gecici_girdi:
                kalan = AZAMI_BOYUT + 1
                while veri := dosya.read(min(1024 * 1024, kalan)):
                    kalan -= len(veri)
                    if kalan == 0:
                        sys.exit("dosya 100 MB'tan büyük ya da hâlâ yazılıyor")
                    gecici_girdi.write(veri)
        ses_bilgisi(girdi)
        calistir(["ffmpeg", "-nostdin", "-v", "error", "-y", "-protocol_whitelist", "file,pipe",
                  "-i", str(girdi), "-map", "0:a:0", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(wav)])
        oge = {"kimlik": kimlik, "ad": a.ad, "sanatci": a.sanatci, "tur": a.tur,
               "dosya": str(hedef.relative_to(kok)), "sure_sn": ses_suresi(wav), "sha256": ozet(wav)["sha256"],
               "lisans": {"tur": a.lisans_tur.strip(), "kaynak": a.lisans_kaynak.strip(), "not": a.lisans_not},
               "bpm": None, "eklendi": datetime.now(timezone.utc).isoformat(timespec="seconds")}
        if dosya_durumu(kaynak.lstat()) != dosya_durumu(durum):
            raise ValueError("gelen dosya islem sirasinda degisti")
        os.replace(wav, hedef)
        yeni = [*ogeler, oge]
        try:
            json_yaz(katalog, {"ogeler": yeni})
        except (OSError, ValueError):
            hedef.unlink()
            raise
        try:
            kaynak.unlink()
        except OSError:
            json_yaz(katalog, {"ogeler": ogeler})
            hedef.unlink()
            raise
    return yeni


def oge_bul(ogeler, kimlik):
    if KIMLIK.fullmatch(kimlik):
        for oge in ogeler:
            if oge["kimlik"] == kimlik:
                return oge
    raise ValueError(f"kitaplikta parca yok: {kimlik}")


def sil(kok, katalog, ogeler, isler, kimlik):
    oge = oge_bul(ogeler, kimlik)
    if kullanimlar(isler)[kimlik]:
        print(f"muzik: parca kullanimda: {kimlik}", file=sys.stderr)
        sys.exit(3)
    wav = kok / "parcalar" / f"{kimlik}.wav"
    if wav.is_dir() and not wav.is_symlink():
        raise ValueError(f"parca yolu bir dizin: {wav}")
    yeni = [diger for diger in ogeler if diger is not oge]
    with tempfile.TemporaryDirectory(dir=wav.parent) as gecici:
        ara = Path(gecici) / wav.name
        if os.path.lexists(wav):
            os.replace(wav, ara)
        try:
            json_yaz(katalog, {"ogeler": yeni})
        except (OSError, ValueError):
            if os.path.lexists(ara):
                os.replace(ara, wav)
            raise
    return yeni


def sec(kok, ogeler, isler, a):
    if not ciplak_ad_mi(a.is_adi):
        raise ValueError("gecersiz is adi")
    is_dizini = isler / a.is_adi
    ses = is_dizini / "ses"
    muzik, bilgi = ses / "muzik.wav", ses / "muzik.json"
    if os.path.lexists(muzik) and not a.uzerine_yaz and not gecici_muzik.gecici_mi(is_dizini):
        mevcut = isaret_oku(bilgi)
        if (a.kimlik == "gecici" or mevcut.get("gecici") is not False or mevcut.get("kimlik") != a.kimlik
                or not muzik.is_file() or muzik.is_symlink()
                or ozet(muzik) != {k: mevcut.get(k) for k in ("boyut", "sha256")}):
            raise ValueError("var olan muzik.wav korunuyor; degistirmek icin --uzerine-yaz")
    if a.kimlik == "gecici":
        print(calistir([sys.executable, str(Path(gecici_muzik.__file__)), str(is_dizini),
                        "--uzerine-yaz"]), end="")
        return
    oge = oge_bul(ogeler, a.kimlik)
    if oge["tur"] == "sfx":
        raise ValueError("sfx parcalari muzik olarak secilemez")
    if oge["sure_sn"] < ses_suresi(ses / "anlatim.wav") + 2.5:
        raise ValueError("parca kisa; donguleme yok, daha uzun parca sec")
    with tempfile.TemporaryDirectory(dir=ses) as gecici:
        ara = Path(gecici)
        wav, eski = ara / muzik.name, ara / "eski.wav"
        shutil.copyfile(kok / "parcalar" / f"{a.kimlik}.wav", wav)
        o = ozet(wav)
        if o["sha256"] != oge["sha256"]:
            raise ValueError("kitapliktaki parcanin ozeti degismis")
        yeni = {"gecici": False, **{k: oge[k] for k in ("kimlik", "ad", "sanatci", "lisans")}, **o}
        if os.path.lexists(muzik):
            os.link(muzik, eski, follow_symlinks=False)
        os.replace(wav, muzik)
        try:
            json_yaz(bilgi, yeni)
        except (OSError, ValueError):
            if os.path.lexists(eski):
                os.replace(eski, muzik)
            else:
                muzik.unlink()
            raise
    print(muzik)


def sfx_kopyala(kok, ogeler, isler, is_adi, kimlik):
    if not ciplak_ad_mi(is_adi):
        raise ValueError("gecersiz is adi")
    oge = oge_bul(ogeler, kimlik)
    if oge["tur"] != "sfx":
        raise ValueError("yalniz sfx parcalari kopyalanabilir")

    dizin = isler / is_adi / "ses" / "sfx"
    if dizin.resolve() != isler.resolve() / is_adi / "ses" / "sfx":
        raise ValueError("sfx dizini reddedildi")
    kaynak = kok / "parcalar" / f"{kimlik}.wav"
    if not stat.S_ISREG(kaynak.lstat().st_mode):
        raise ValueError("kitapliktaki sfx duz dosya degil")
    dizin.mkdir(exist_ok=True)
    hedef = dizin / f"{kimlik}.wav"
    with tempfile.TemporaryDirectory(dir=dizin) as gecici:
        ara = Path(gecici) / hedef.name
        shutil.copyfile(kaynak, ara)
        if ozet(ara)["sha256"] != oge["sha256"]:
            raise ValueError("kitapliktaki parcanin ozeti degismis")
        os.replace(ara, hedef)
    json_yaz(hedef.with_suffix(".json"), {k: oge[k] for k in ("kimlik", "ad", "sanatci", "lisans")})
    print(hedef)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    komut = ap.add_subparsers(dest="komut", required=True)
    komut.add_parser("liste")
    al_ap = komut.add_parser("al")
    al_ap.add_argument("dosya_adi")
    for ad in ("ad", "sanatci", "lisans-tur", "lisans-kaynak"):
        al_ap.add_argument(f"--{ad}", required=True)
    al_ap.add_argument("--lisans-not", default="")
    al_ap.add_argument("--tur", choices=("muzik", "sfx"), default="muzik")
    komut.add_parser("sil").add_argument("kimlik")
    sec_ap = komut.add_parser("sec")
    sec_ap.add_argument("is_adi", metavar="is")
    sec_ap.add_argument("kimlik", metavar="kimlik|gecici")
    sec_ap.add_argument("--uzerine-yaz", action="store_true")
    sfx_ap = komut.add_parser("sfx-kopyala")
    sfx_ap.add_argument("is_adi", metavar="is")
    sfx_ap.add_argument("kimlik")
    a = ap.parse_args()
    oyun.eel_verisini_denetle()
    if a.komut == "al" and not (a.lisans_tur.strip() and a.lisans_kaynak.strip()):
        print("muzik: lisans turu ve kaynagi bos olamaz", file=sys.stderr)
        sys.exit(2)
    try:
        kok, isler = kitaplik_koku(), oyun.isler_koku().expanduser()
        kok.mkdir(parents=True, exist_ok=True)
        katalog = kok / "kitaplik.json"
        with (kok / ".kilit").open("a") as kilit:
            fcntl.flock(kilit, fcntl.LOCK_EX)
            (kok / "gelen").mkdir(exist_ok=True)
            (kok / "parcalar").mkdir(exist_ok=True)
            ogeler = json.loads(katalog.read_text(encoding="utf-8"))["ogeler"] if katalog.exists() else []
            if a.komut == "al":
                ogeler = al(kok, katalog, ogeler, a)
            elif a.komut == "sil":
                ogeler = sil(kok, katalog, ogeler, isler, a.kimlik)
            elif a.komut == "sec":
                sec(kok, ogeler, isler, a)
                return
            elif a.komut == "sfx-kopyala":
                sfx_kopyala(kok, ogeler, isler, a.is_adi, a.kimlik)
                return
            listele(kok, ogeler, isler)
    except (OSError, ValueError, TypeError, KeyError) as exc:
        sys.exit("muzik: " + " | ".join(str(exc).splitlines()))


if __name__ == "__main__":
    main()
