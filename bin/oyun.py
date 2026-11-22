#!/usr/bin/env python3
"""Oyun kimliği: motorun tek yerden okuduğu oyun adı, kısa ad, takma adlar ve yayıncı.

`ayar.json` içinde `oyun` yoksa her şey bugünkü gibi GTA 6'dır. Yalnız stdlib.
"""
import json
import os
import re
import unicodedata
from pathlib import Path

VARSAYILAN = {"ad": "GTA 6", "kisa_ad": "GTA 6", "takma_adlar": ["GTA VI"], "yayinci": "Rockstar Games"}

_CUMLE_AYIRICI = re.compile(r"(?<=[.!?])\s+")
_KESME = "'’"


def oyun_bilgisi(ayar):
    """ayar['oyun'] yoksa VARSAYILAN; varsa eksik alanları doldurur. Boş ad ValueError."""
    ham = (ayar or {}).get("oyun")
    if ham is None:
        return {**VARSAYILAN, "takma_adlar": list(VARSAYILAN["takma_adlar"])}
    if not isinstance(ham, dict):
        raise ValueError("ayar.oyun bir nesne olmalı")
    ad = (ham.get("ad") or "").strip()
    if not ad:
        raise ValueError("ayar.oyun.ad boş olamaz")
    kisa(ad)   # dizin/dosya adı üretilemeyen ad (ör. yalnız ASCII dışı) yükleme anında düşsün
    return {
        "ad": ad,
        "kisa_ad": (ham.get("kisa_ad") or "").strip() or ad,
        "takma_adlar": list(ham.get("takma_adlar") or []),
        "yayinci": ham.get("yayinci") or None,
    }


def kisa(metin):
    """Küçük harf, ASCII'ye indirgenmiş, [a-z0-9] dışı '-' (dosya/dizin adı için)."""
    ascii_ = unicodedata.normalize("NFKD", metin).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-z0-9]+", "-", ascii_.lower()).strip("-")
    if not s:
        raise ValueError(f"kısa ad üretilemedi: {metin!r}")
    return s


def _ad_kalibi(ad):
    kelimeler = ad.split()
    parcalar = []
    for k in kelimeler:
        p = "".join(f"[{_KESME}]" if c in _KESME else re.escape(c) for c in k)
        parcalar.append(p)
    return r"\s*".join(parcalar)   # sözcükler arası: hiç ya da herhangi bir boşluk/satır sonu serisi


def ad_deseni(oyun):
    """ad, kisa_ad ve takma adları kabul eden desen; büyük/küçük harf duyarlı."""
    adlar = [oyun["ad"], oyun.get("kisa_ad") or oyun["ad"], *oyun.get("takma_adlar", [])]
    kaliplar = []
    for a in dict.fromkeys(x.strip() for x in adlar if x and x.strip()):
        kaliplar.append(_ad_kalibi(a))
    return re.compile(r"(?<!\w)(?:" + "|".join(kaliplar) + r")(?!\w)")


def ilk_cumle_gecer(metin, oyun):
    """(ad ilk cümlede geçiyor mu, ilk cümle). Ad içindeki noktalar cümleyi bölmez."""
    metin = metin.strip()
    desen = ad_deseni(oyun)
    aralik = [m.span() for m in desen.finditer(metin)]
    ilk = metin
    for ayirici in _CUMLE_AYIRICI.finditer(metin):
        if not any(b < ayirici.start() < s for b, s in aralik):
            ilk = metin[:ayirici.start()]
            break
    return bool(desen.search(ilk)), ilk


def _kisa_ad(oyun):
    return oyun.get("kisa_ad") or oyun["ad"]


def ust_baslik(konu, oyun):
    return f"{konu.upper()} IN {_kisa_ad(oyun).upper()}?"


def _kesme_esle(metin):
    return metin.replace("’", "'")


def bant_gecer(bant, oyun):
    if not bant:
        return False
    b = _kesme_esle(bant)   # bant olduğu gibi (büyük harfe çevrilmez): GTA 6 için bugünkü `"GTA 6" in ub`
    return _kesme_esle(_kisa_ad(oyun).upper()) in b or _kesme_esle(oyun["ad"].upper()) in b


def uyari_notu(oyun):
    kime = oyun.get("yayinci") or "the game's developer or publisher"
    return (f"Not affiliated with {kime}. "
            "Gameplay clips belong to their creators and are used in short excerpts with credit.")


def _varsayilan_mi(oyun):
    return oyun["ad"] == VARSAYILAN["ad"]


def aday_kimligi(oyun, konu_anahtari):
    if _varsayilan_mi(oyun):
        return konu_anahtari
    return f"{kisa(oyun['ad'])}--{konu_anahtari}"


_DEPO = Path(__file__).resolve().parent.parent


def _kok(env_adi, varsayilan):
    env = os.environ.get(env_adi)
    return Path(env) if env else varsayilan   # boş değer tanımsız sayılır


def kuyruk_koku():
    return _kok("MOTOR_KUYRUK", _DEPO / "kuyruk")


def isler_koku():
    return _kok("MOTOR_ISLER", _DEPO / "isler")


def inceleme_koku():
    return _kok("MOTOR_INCELEME", _DEPO / "inceleme")


def islenen_yolu():
    return _kok("MOTOR_ISLENEN", _DEPO / "islenen.jsonl")


def is_oyunu(is_klasoru, ayar):
    """Bir işin oyunu, tek çözücü: 1) <iş>/is.json > oyun, 2) ayar.oyun, 3) varsayılan.

    is.json'u `topla` (sunucu) yazar, cekimler.json'u kurgu ajanı; kayıt varsa ajanın dosyası yetki sayılmaz.
    is.json yoksa ya da `oyun` içermiyorsa sıradaki kaynağa düşer; okunamıyorsa ValueError.
    """
    yol = Path(is_klasoru) / "is.json"
    if yol.exists():
        try:
            veri = json.loads(yol.read_text())
        except (OSError, ValueError) as e:
            raise ValueError(f"{yol} okunamadı: {e}") from e
        if not isinstance(veri, dict):
            raise ValueError(f"{yol} bir nesne olmalı")
        if veri.get("oyun") is not None:
            return oyun_bilgisi({"oyun": veri["oyun"]})
    return oyun_bilgisi(ayar)


def kuyruk_dizini(aday_ya_da_oyun, kok):
    if isinstance(aday_ya_da_oyun, dict):
        return kok if _varsayilan_mi(aday_ya_da_oyun) else kok / kisa(aday_ya_da_oyun["ad"])
    if "--" in aday_ya_da_oyun:
        onek = aday_ya_da_oyun.split("--", 1)[0]
        if kisa(onek) != onek:
            raise ValueError(f"geçersiz oyun öneki: {onek!r}")
        return kok / onek
    return kok
