#!/usr/bin/env python3
"""Cartesia kelime zamanlarını sıkıştırılmış anlatımın zaman çizelgesine taşır."""
import argparse
import hashlib
import json
import math
import os
import sys
import tempfile
from pathlib import Path


def sayi(deger):
    if type(deger) not in (int, float) or not math.isfinite(deger):
        raise ValueError("sonlu sayısal zaman gerekli")
    return deger


def zaman_esle(t, parcalar, tempo, sure, baslangic):
    onceki_son = 0
    for kaynak_bas, kaynak_son, hedef_bas in parcalar:
        if t < kaynak_bas:
            hedef = hedef_bas if baslangic else onceki_son
            break
        if t < kaynak_son:
            hedef = hedef_bas + t - kaynak_bas
            break
        onceki_son = hedef_bas + kaynak_son - kaynak_bas
    else:
        hedef = onceki_son
    zaman = round(min(sure, max(0, hedef / tempo)), 3)
    # Yukarı yuvarlama son zaman damgasını WAV süresinin dışına taşırmasın.
    return round(zaman - 0.001, 3) if zaman > sure else zaman


def esle(kelimeler, esleme, mp3, wav=None):
    sha = hashlib.sha256(mp3.read_bytes()).hexdigest()
    if kelimeler.get("mp3_sha256") != sha:
        raise ValueError("kelimeler.mp3_sha256 ham sesle uyuşmuyor")
    if esleme.get("girdi_sha256") != sha:
        raise ValueError("esleme.girdi_sha256 ham sesle uyuşmuyor")
    if wav is not None and esleme.get("cikti_sha256") != hashlib.sha256(wav.read_bytes()).hexdigest():
        raise ValueError("esleme.cikti_sha256 sıkıştırılmış WAV ile uyuşmuyor")
    if not isinstance(kelimeler["words"], list) or not kelimeler["words"]:
        raise ValueError("Cartesia kelime zamanı yok")
    tempo = sayi(esleme["tempo"])
    sure = sayi(esleme["cikti_sn"])
    kayma = sayi(kelimeler.get("kayma", 0))
    if tempo <= 0 or sure <= 0:
        raise ValueError("tempo ve çıktı süresi pozitif olmalı")

    parcalar = []
    onceki_son = 0
    for a, b, h in esleme["parcalar"]:
        a, b, h = sayi(a), sayi(b), sayi(h)
        if not (onceki_son <= a <= b and h >= 0):
            raise ValueError("geçersiz parça aralığı")
        onceki_son = b
        if b > a:
            parcalar.append((a, b, h))
    if not parcalar:
        raise ValueError("eşlenecek ses parçası yok")

    words = []
    for k in kelimeler["words"]:
        if not isinstance(k["word"], str) or not k["word"].strip():
            raise ValueError("geçersiz kelime")
        start = zaman_esle(sayi(k["start"]) - kayma, parcalar, tempo, sure, baslangic=True)
        end = zaman_esle(sayi(k["end"]) - kayma, parcalar, tempo, sure, baslangic=False)
        words.append({"word": k["word"], "start": start, "end": max(start, end)})
    text = " ".join(k["word"] for k in words)
    return {"language": "en", "duration": sure, "text": text,
            "segments": [{"id": 0, "start": words[0]["start"], "end": words[-1]["end"], "text": text}],
            "words": words, "kaynak": "cartesia"}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    for ad in ("kelimeler", "esleme", "mp3", "cikti"):
        ap.add_argument(ad, type=Path)
    ap.add_argument("wav", type=Path, nargs="?")
    a = ap.parse_args()
    try:
        kelimeler = json.loads(a.kelimeler.read_text())
        esleme = json.loads(a.esleme.read_text())
        if not isinstance(kelimeler, dict) or not isinstance(esleme, dict):
            raise ValueError("kelime zamanı ve eşleme JSON nesnesi olmalı")
        sonuc = esle(kelimeler, esleme, a.mp3, a.wav)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=a.cikti.parent, delete=False) as f:
            ara = Path(f.name)
            try:
                json.dump(sonuc, f, ensure_ascii=False)
                f.close()
                os.replace(ara, a.cikti)
            finally:
                ara.unlink(missing_ok=True)
    except (OSError, ValueError, TypeError, KeyError, OverflowError) as e:
        print(f"kelime_esle: {e}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
