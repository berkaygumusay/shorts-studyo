"""Yapım karelerindeki yazıyı onaylı metin, zamanlama ve kanal profiliyle denetler."""

import argparse
from bisect import bisect_left
from collections import defaultdict
from dataclasses import dataclass
from functools import lru_cache
import json
import math
from pathlib import Path
import re
import secrets
import subprocess
import sys
from tempfile import TemporaryDirectory
from time import perf_counter
import unicodedata

from ocr import kareleri_oku


ASGARI_GUVEN = 0.3
GUVEN_ESIGI = 0.5
ORNEK_ARALIGI_US = 100_000
OCR_HEDEF_SN = 120
OCR_HEDEF_VIDEO_SN = 59
OCR_ASGARI_ZAMAN_ASIMI_SN = 360
OCR_ZAMAN_ASIMI_CARPANI = 6
DEPO = Path(__file__).resolve().parent.parent
TURKCE_KUCUK = str.maketrans("İI", "iı")
HARF_KARISIMLARI = (frozenset("ıil1!|"), frozenset("0o"), frozenset("5s"))
RAKAM_KARISIMLARI = (frozenset("1l!|I"), frozenset("0O"))
AYRACLAR = "·•"
AYRAC_OKUMALARI = "NYSIC"
# -ma/-me, daralan -mı/-mi/-mu/-mü ve ardından gelebilen kip/fiilimsi ekleri.
OLUMSUZ_EK = re.compile(
    r"[^\W\d_]{2,}(?P<ek>m[ıiuü]yor\w*|m[ae](?:d[ıiuü]\w*|z\w*|m[ıi][şs]\w*|"
    r"y[ae]c[ae][kğg]\w*|y[ae]n\w*|y[ıiuü]p\w*|d[ae]n\w*|l[ıi]\w*|s[ae]\w*)?)$"
)


@lru_cache(maxsize=4096)
def ocr_sozcukleri(metin):
    # Kesme işareti ses/kip ekini ve İngilizce olumsuzluğu aynı sözcükte tutar.
    return tuple(re.findall(r"[!|]*[^\W_](?:[^\W_]|[!|]|['’](?=[^\W_]))*", unicodedata.normalize("NFKC", metin)))


def katla(sozcuk, *, isaretli=False):
    harfler = unicodedata.normalize("NFKD", sozcuk.casefold()).replace("ı", "i")
    return "".join(harf for harf in harfler if harf.isalnum() or (isaretli and harf in "!|"))


def sozcuk_katla(sozcuk):
    # Kesme işaretini yalnız olumsuzluk kısaltmasının bulanık eşleşmesini önlemek için tut.
    parcalar = sozcuk.strip("!").casefold().replace("’", "'").split("n't")
    return "n't".join(katla(parca, isaretli=True) for parca in parcalar)


def turkce_sozcuk_katla(sozcuk):
    sozcuk = sozcuk.strip("!").translate(TURKCE_KUCUK).casefold()
    olumsuz = sozcuk.startswith(("değil", "yok", "hiç")) or OLUMSUZ_EK.fullmatch(sozcuk)
    katlanmis = katla(sozcuk, isaretli=True)
    return "!" + katlanmis if olumsuz else katlanmis


@lru_cache(maxsize=4096)
def sozcukler(metin, dil="en"):
    return tuple(sozcugu_katla(s, dil) for s in ocr_sozcukleri(metin))


@lru_cache(maxsize=4096)
def sozcugu_katla(sozcuk, dil):
    return turkce_sozcuk_katla(sozcuk) if dil == "tr" else sozcuk_katla(sozcuk)


BIREBIR_ONEKLER = sozcukler(
    "not no never none nothing nobody without million billion thousand hundred first last "
    "değil yok hiç asla milyon milyar bin yüz ilk son"
)


@lru_cache(maxsize=4096)
def glifler(sozcuk):
    return "".join(harf for harf in unicodedata.normalize("NFKD", sozcuk)
                   if harf.isalnum() or harf in "!|")


def olumsuz_ek_baslangici(sozcuk):
    kucuk = sozcuk.translate(TURKCE_KUCUK).casefold()
    if kucuk.startswith(("değil", "yok", "hiç")):
        return 0
    ek = OLUMSUZ_EK.fullmatch(kucuk.rstrip("!"))
    return len(glifler(kucuk[:ek.start("ek")])) if ek else None


def glif_karisimi_mi(beklenen, okunan, dil):
    a, b = glifler(beklenen), glifler(okunan)
    a_katli = tuple(katla(h) or h for h in a)
    b_katli = tuple(katla(h) or h for h in b)
    sayili = any(h.isdigit() for h in a)
    if ((a.isdecimal() or not sayili) and b.isdecimal()) or (sayili and not any(h.isdigit() for h in b)):
        return False
    a_ek, b_ek = (olumsuz_ek_baslangici(beklenen), olumsuz_ek_baslangici(okunan)) if dil == "tr" else (None, None)
    if (a_ek is None) != (b_ek is None):
        return False
    a_govde, b_govde = (len(a) if a_ek is None else a_ek), (len(b) if b_ek is None else b_ek)
    if a_katli[a_govde:] != b_katli[b_govde:]:
        return False
    if len(a) != len(b):
        if sayili or any(h.isdigit() for h in b) or abs(len(a) - len(b)) != 1:
            return False
        # rn / m tek görsel gliftir. Birleşik glifin iki yanında harfler aynı kalır.
        kisa, uzun = sorted((a_katli[:a_govde], b_katli[:b_govde]), key=len)
        return any(kisa[i] == "m" and uzun[i:i + 2] == ("r", "n")
                   and kisa[:i] == uzun[:i] and kisa[i + 1:] == uzun[i + 2:] for i in range(len(kisa)))
    farklar = [i for i, (x, y) in enumerate(zip(a_katli, b_katli)) if x != y]
    if len(farklar) != 1 or farklar[0] >= min(a_govde, b_govde):
        return False
    i = farklar[0]
    if sayili:
        return any({a[i], b[i]} <= grup for grup in RAKAM_KARISIMLARI)
    if {a[i], b[i]} <= {"T", "I"}:
        return True
    kucuk = TURKCE_KUCUK if dil == "tr" else {}
    harfler = {h.translate(kucuk).lower() for h in (a[i], b[i])}
    if dil == "tr" and harfler == {"u", "ı"}:
        return True
    return any(harfler <= grup for grup in HARF_KARISIMLARI)


@lru_cache(maxsize=4096)
def sozcuk_eslesir(beklenen_ham, okunan_ham, dil):
    beklenen, okunan = (sozcugu_katla(s, dil) for s in (beklenen_ham, okunan_ham))
    if beklenen.replace("'", "") == okunan.replace("'", ""):
        return True
    if any(soz.startswith(BIREBIR_ONEKLER) or "n't" in soz for soz in (beklenen, okunan)):
        return False
    if glif_karisimi_mi(beklenen_ham, okunan_ham, dil):
        return True
    if not (beklenen.isalpha() and okunan.isalpha()):
        return False
    if dil != "en" or min(len(beklenen), len(okunan)) < 6 or abs(len(beklenen) - len(okunan)) > 1:
        return False
    if len(beklenen) == len(okunan):
        return sum(x != y for x, y in zip(beklenen, okunan)) == 1
    kisa, uzun = sorted((beklenen, okunan), key=len)
    ilk_fark = next((i for i, (x, y) in enumerate(zip(kisa, uzun)) if x != y), len(kisa))
    return kisa[ilk_fark:] == uzun[ilk_fark + 1:]


def hizalanan_sozcukler(beklenen, okunan, dil):
    adet = 0
    for asil, token in zip(beklenen, okunan):
        if not sozcuk_eslesir(asil, token, dil):
            break
        adet += 1
    return adet


def bitisik_parca_mi(okunan, ifadeler, dil):
    return any(hizalanan_sozcukler(ifade[i:], okunan, dil) == len(okunan)
               for ifade in ifadeler for i in range(len(ifade) - len(okunan) + 1))


@lru_cache(maxsize=256)
def birlesik_cumle_mi(okunan, ifadeler, dil):
    # OCR farklı cümlelerden parçaları tek satıra da birleştirebilir.
    # Her sınırda, o noktaya kadar kullanılan tek cümleyi veya karışımı () tut.
    yollar = [set() for _ in range(len(okunan) + 1)]
    yollar[0].add(None)
    for bas in range(len(okunan)):
        if not yollar[bas]:
            continue
        for ifade in ifadeler:
            kaynaklar = {ifade if onceki is None or onceki == ifade else () for onceki in yollar[bas]}
            for i in range(len(ifade)):
                adet = hizalanan_sozcukler(ifade[i:], okunan[bas:], dil)
                for son in range(bas + 1, bas + adet + 1):
                    yollar[son].update(kaynaklar)
        if () in yollar[-1]:
            return True
    return False


def cumle_okundu_mu(beklenen, kare_metinleri, dil):
    # Her kare aynı hizalamadan devam eder. Kareler arasında altyazı parçaları değişebilir.
    siradaki = 0
    for okunan in kare_metinleri:
        kalan = beklenen[siradaki:]
        siradaki += max((hizalanan_sozcukler(kalan, okunan[i:], dil) for i in range(len(okunan))), default=0)
        if siradaki == len(beklenen):
            return True
    return False


def sayi(deger):
    if type(deger) not in (int, float) or not math.isfinite(deger):
        raise ValueError("geçersiz OCR zamanı veya koordinatı")
    return deger


def video_bilgisi(video):
    sonuc = subprocess.run(
        ["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-select_streams", "v:0",
         "-show_entries", "stream=duration:frame=best_effort_timestamp_time", "-of", "json", str(video)],
        capture_output=True, check=True, timeout=30,
    )
    veri = json.loads(sonuc.stdout)
    akislar = veri.get("streams", [])
    if len(akislar) != 1:
        raise ValueError("video akışı bulunamadı")
    sure = sayi(float(akislar[0]["duration"]))
    if sure <= 0:
        raise ValueError("video süresi geçersiz")
    zamanlar = [sayi(float(kare["best_effort_timestamp_time"])) for kare in veri.get("frames", [])]
    if not zamanlar or any(a >= b for a, b in zip(zamanlar, zamanlar[1:])):
        raise ValueError("video kare zamanları eksik veya sırasız")
    baslangic = zamanlar[0]
    return sure, [round(t - baslangic, 6) for t in zamanlar]


def ornekler(zamanlama, video_sure, zamanlar):
    sure = sayi(zamanlama["dur"])
    satirlar = zamanlama["lines"]
    if not isinstance(satirlar, list) or not 1 <= len(satirlar) <= 60:
        raise ValueError("anlatım satırları geçersiz")
    solma, kapanis = (sayi(zamanlama["fade"][alan]) for alan in ("t0", "t1"))
    if not 0 < solma < kapanis < min(sure, video_sure):
        raise ValueError("künye kare zamanı geçersiz")
    cumle_araliklari = []
    onceki_son = 0
    for satir in satirlar:
        bas, son = sayi(satir["t0"]), sayi(satir["t1"])
        if not onceki_son <= bas < son <= solma or not sozcukler(satir["text"]):
            raise ValueError("anlatım satırı veya kare zamanı geçersiz")
        cumle_araliklari.append((bas, son))
        onceki_son = son

    kayma = secrets.randbelow(ORNEK_ARALIGI_US)
    son_kare = len(zamanlar) - 1
    secilen = {0, son_kare}
    secilen.update(min(son_kare, bisect_left(zamanlar, t / 1_000_000))
                   for t in range(kayma, math.ceil(video_sure * 1_000_000), ORNEK_ARALIGI_US))

    def aralik(bas, son, *, orta_kare=False):
        ilk, bitis = bisect_left(zamanlar, bas), bisect_left(zamanlar, son)
        if ilk == bitis:
            raise ValueError("metin aralığında video karesi yok")
        if orta_kare:
            # Gerçek zaman damgası cümle ortasına en yakın olan kareyi kullan.
            orta = (bas + son) / 2
            secilen.add(min(range(ilk, bitis), key=lambda i: abs(zamanlar[i] - orta)))
        kareler = secilen.intersection(range(ilk, bitis))
        if not kareler:
            kareler.add((ilk + bitis - 1) // 2)
            secilen.update(kareler)
        return sorted(kareler)

    cumleler = [aralik(bas, son, orta_kare=True) for bas, son in cumle_araliklari]
    acilis = aralik(0, satirlar[0]["t1"])
    son = aralik(kapanis, video_sure)
    return sorted(secilen), cumleler, acilis, son


def guvenli_alanlar(profil):
    w, h = (sayi(profil["kare"][alan]) for alan in ("w", "h"))
    alanlar = {}
    for ad in ("metin", "kunye", "rozet", "logo", "anlatim", "seri_kunyesi", "kapak_metin", "sahne_metin"):
        if ad != "metin" and ad not in profil:
            continue
        x0, y0, x1, y1 = (sayi(profil[ad][alan]) for alan in ("x0", "y0", "x1", "y1"))
        if not (0 <= x0 < x1 <= w and 0 <= y0 < y1 <= h):
            raise ValueError(f"geçersiz güvenli alan: {ad}")
        alanlar[ad] = (x0 / w, y0 / h, x1 / w, y1 / h)
    return alanlar


def alanda_mi(kutu, alanlar):
    x, y, w, h = kutu
    # Normalize koordinatları toplarken oluşan kayan nokta yuvarlaması.
    epsilon = 1e-9
    return any(x0 <= x + epsilon and y0 <= y + epsilon and x + w <= x1 + epsilon and y + h <= y1 + epsilon
               for x0, y0, x1, y1 in alanlar)


def cakisiyor_mu(bir, iki):
    x, y, w, h = bir
    a, b, c, d = iki
    return max(x, a) < min(x + w, a + c) and max(y, b) < min(y + h, b + d)


def alanla_cakisiyor_mu(kutu, alan):
    x0, y0, x1, y1 = alan
    return cakisiyor_mu(kutu, (x0, y0, x1 - x0, y1 - y0))


def kare_cikar(kaynak, zaman, hedef, boyut=1080):
    # Seeking on a still image can discard its only frame even at time zero.
    konum = ["-ss", f"{zaman:.6f}"] if zaman > 0 else []
    subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-threads", "2", *konum,
         "-protocol_whitelist", "file", "-i", str(kaynak), "-map", "0:v:0", "-frames:v", "1",
         "-vf", f"scale={boyut}:{boyut}:force_original_aspect_ratio=decrease", "-filter_threads", "2",
         "-threads", "2", str(hedef)],
        capture_output=True, check=True, timeout=30,
    )
    if not hedef.is_file() or not hedef.stat().st_size:
        raise ValueError("örnek kare çıkarılamadı")


def kare_secim_filtresi(secilen):
    ilk, son = secilen[0], secilen[-1]
    if len(secilen) == 1:
        return f"eq(n,{ilk})"
    if son - ilk + 1 == len(secilen):
        return f"between(n,{ilk},{son})"
    # FFmpeg'in ifade derinliği sınırlı. Dengeli bölerek yüzlerce örneği seç.
    orta = len(secilen) // 2
    return f"if(lt(n,{secilen[orta]}),{kare_secim_filtresi(secilen[:orta])},{kare_secim_filtresi(secilen[orta:])})"


def video_kareleri_cikar(video, secilen, dizin, boyut=1080):
    # Tek geçişte kaynak kare numarasını seç; arama yuvarlaması komşu kareyi getirmesin.
    filtre = kare_secim_filtresi(secilen)
    subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-threads", "2", "-protocol_whitelist", "file", "-i", str(video),
         "-map", "0:v:0", "-filter_threads", "2", "-vf",
         f"select='{filtre}',scale={boyut}:{boyut}:force_original_aspect_ratio=decrease",
         "-fps_mode", "passthrough", "-threads", "2", "-start_number", "0", str(dizin / "ocr-%06d.jpg")],
        capture_output=True, check=True, timeout=90,
    )
    yollar = sorted(dizin.glob("ocr-*.jpg"))
    if len(yollar) != len(secilen) or any(not yol.stat().st_size for yol in yollar):
        raise ValueError("örnek video kareleri çıkarılamadı")
    return yollar


def satir_sozcukleri(satirlar):
    return tuple(soz for _, tokenler, _, _ in satirlar for soz in tokenler)


@dataclass(frozen=True)
class MarkaMetni:
    sozcukler: tuple[str, ...]
    alan: tuple[float, float, float, float]
    baslangic: float = 0
    gecis: tuple[float, float] | None = None
    parcali: bool = False
    seri: str | None = None
    statik: str | None = None


@dataclass(frozen=True)
class EkranMetni:
    metin: str
    aralik: tuple[float, float]
    tur: str


def ayni_parca_mi(beklenen, okunan):
    return any(beklenen[i:i + len(okunan)] == okunan for i in range(len(beklenen) - len(okunan) + 1))


def numarayi_katla(sozcuk):
    return (sozcuk.lstrip("0") or "0") if sozcuk.isascii() and sozcuk.isdecimal() else sozcuk


@lru_cache(maxsize=128)
def ayracli_bicimler(metin, *, seri=False):
    parcalar = re.split(f"[{AYRACLAR}]", metin)
    if len(parcalar) != 2:
        return (metin,)
    ad, kalan = (parca.strip() for parca in parcalar)
    bicimler = [f"{ad} {kalan}"]
    for harf in AYRAC_OKUMALARI:
        bicimler.extend((f"{ad}{harf} {kalan}", f"{ad} {harf} {kalan}", f"{ad} {harf}{kalan}"))
    ad_sozcukleri = ad.split()
    if seri and ad_sozcukleri and ad_sozcukleri[0].isupper() and ad_sozcukleri[0].endswith("K"):
        # Künye baskısında ilk sözcüğün sonundaki K, Vision'da E okunabiliyor.
        ilk, *diger = ad_sozcukleri
        bicimler.append(" ".join([ilk[:-1] + "E", *diger, kalan]))
    return tuple(bicimler)


@lru_cache(maxsize=1024)
def seri_eslesmesi(metin, okunan, dil):
    tokenler = tuple(map(numarayi_katla, okunan))
    asil = tuple(map(numarayi_katla, sozcukler(metin, dil)))
    tam, parca = False, False
    for bicim in ayracli_bicimler(metin, seri=True):
        beklenen = tuple(map(numarayi_katla, sozcukler(bicim, dil)))
        if tokenler == beklenen:
            tam = True
        if ayni_parca_mi(beklenen, tokenler) and (ayni_parca_mi(asil, tokenler)
                                                or len(tokenler) >= 2
                                                and any(s in asil for s in tokenler)):
            parca = True
    parcalar = re.split(f"[{AYRACLAR}]", metin)
    if len(parcalar) == 2:
        ad = parcalar[0]
        parca |= any(tokenler == sozcukler(ad.rstrip() + harf, dil) for harf in AYRAC_OKUMALARI)
    return tam, parca


@lru_cache(maxsize=1024)
def marka_bozulmasi_mi(beklenen, okunan):
    if ayni_parca_mi(okunan, beklenen):
        # Eksiksiz marka yazısının yanındaki sözcükler geçiş bozulması sayılmaz.
        return False
    beklenen, okunan = " ".join(beklenen), " ".join(okunan)
    if (any(harf.isdigit() for harf in okunan) or beklenen.count("!") != okunan.count("!")
            or 10 * abs(len(beklenen) - len(okunan)) > 3 * len(beklenen)):
        return False
    # Levenshtein uzaklığı bir önceki satırla hesaplanır. Yüzdeler marka uzunluğuna göre.
    onceki = list(range(len(okunan) + 1))
    for i, harf in enumerate(beklenen, 1):
        satir = [i]
        for j, diger in enumerate(okunan, 1):
            satir.append(min(onceki[j] + 1, satir[-1] + 1, onceki[j - 1] + (harf != diger)))
        onceki = satir
    return 5 * onceki[-1] <= 2 * len(beklenen)


def markalari_ayir(satirlar, markalar, t, anlatim_alani, dil, *, video_karesi):
    anlatim, bulunan = [], set()
    markalar = [marka for marka in markalar if t >= marka.baslangic]
    azami = max((len(marka.sozcukler) + bool(marka.seri) for marka in markalar), default=0)
    i = 0
    while i < len(satirlar):
        for son in range(min(i + azami, len(satirlar)), i, -1):
            grup = satirlar[i:son]
            metin = tuple(sozcugu_katla(s, dil) for s in satir_sozcukleri(grup))
            kutular = [kutu for kutu, *_ in grup]
            if None in kutular:
                continue
            x, y = min(k[0] for k in kutular), min(k[1] for k in kutular)
            bolge = (x, y, max(k[0] + k[2] for k in kutular) - x, max(k[1] + k[3] for k in kutular) - y)
            adaylar = [marka for marka in markalar if alanda_mi(bolge, (marka.alan,))]
            tam = {marka.sozcukler for marka in adaylar if marka.sozcukler == metin
                   and (not marka.statik or grup[0][3].strip() == marka.statik)}
            seri_parcasi = False
            for marka in adaylar:
                if marka.seri:
                    seri_tam, seri_parca = seri_eslesmesi(marka.seri, metin, dil)
                    if seri_tam:
                        tam.add(marka.sozcukler)
                    seri_parcasi |= seri_parca
            parca = not tam and any(marka.parcali and ayni_parca_mi(marka.sozcukler, metin) for marka in adaylar)
            gecis = (video_karesi and not (tam or parca or seri_parcasi) and len(grup) == 1
                     and not alanla_cakisiyor_mu(bolge, anlatim_alani) and any(
                marka.gecis and marka.gecis[0] <= t < marka.gecis[1] and marka_bozulmasi_mi(marka.sozcukler, metin)
                for marka in adaylar
            ))
            if (tam or parca or seri_parcasi or gecis) and not any(kutu is not None and cakisiyor_mu(bolge, kutu)
                                                   for kutu, *_ in satirlar[:i] + satirlar[son:]):
                bulunan.update(tam)
                i = son
                break
        else:
            anlatim.append(satirlar[i])
            i += 1
    return anlatim, bulunan


def kirpilmis_sozcuk_mi(asil, token, dil, *, ilk=False, son=False):
    asil, token = (sozcugu_katla(s, dil) for s in (asil, token))
    if not (asil.isalpha() and token.isalpha()):
        return False
    return (ilk and asil.endswith(token)) or (son and asil.startswith(token))


def baslik_sozcugu_mi(asil, token, dil):
    if sozcuk_eslesir(asil, token, dil):
        return True
    beklenen, okunan = (sozcugu_katla(s, dil) for s in (asil, token))
    if not (beklenen.isalpha() and okunan.isalpha()):
        return False
    if okunan in beklenen:
        return True
    glif = glifler(asil)
    boy = len(glifler(token))
    return any(glif_karisimi_mi(glif[i:i + boy], token, dil) for i in range(len(glif) - boy + 1))


def ekran_yazisi_mi(okunan, ekran_yazilari, t, dil, *, kapak):
    ifadeler = defaultdict(list)
    for yazi in ekran_yazilari:
        bas, son = yazi.aralik
        if (kapak and bas <= 0 and yazi.tur in ("title", "artist")) or (not kapak and bas <= t < son):
            for metin in ayracli_bicimler(yazi.metin):
                beklenen = ocr_sozcukleri(metin)
                if bitisik_parca_mi(okunan, (beklenen,), dil):
                    return True
            if yazi.tur in ("title", "artist"):
                ifadeler[yazi.aralik].append(ocr_sozcukleri(yazi.metin))
            elif yazi.tur == "title_sign" and baslik_ifadesi_mi(okunan, ocr_sozcukleri(yazi.metin), dil):
                return True
    # Başlığın birden fazla dizgi satırı OCR'da tek kutuya girebilir.
    for grup in ifadeler.values():
        for ifade in (*grup, tuple(s for parca in dict.fromkeys(grup) for s in parca)):
            if baslik_ifadesi_mi(okunan, ifade, dil):
                return True
    return False


def baslik_ifadesi_mi(okunan, ifade, dil):
    return any(all(baslik_sozcugu_mi(a, b, dil) for a, b in zip(ifade[i:], okunan))
               for i in range(len(ifade) - len(okunan) + 1))


def anlatim_parcasini_tamamla(okunan, satirlar, dil):
    for ifade in satirlar:
        for i in range(len(ifade) - len(okunan) + 1):
            hizali = ifade[i:i + len(okunan)]
            if all(sozcuk_eslesir(a, b, dil)
                   or kirpilmis_sozcuk_mi(a, b, dil, ilk=j == 0, son=j == len(okunan) - 1)
                   for j, (a, b) in enumerate(zip(hizali, okunan))):
                return hizali
    return okunan


def denetle(okunan, zamanlar, izinli, alanlar, beklenenler, *, markalar=(), ekran_yazilari=(),
            anlatim_satirlari=(), kapak=None, dil="en"):
    ifadeler = tuple(filter(None, map(ocr_sozcukleri, izinli)))
    metin_alani = alanlar["metin"]
    anlatim_alani = alanlar.get("anlatim", metin_alani)
    kapak_alani = alanlar.get("kapak_metin", metin_alani)
    nedenler = []
    satirlar = defaultdict(list)
    alan_hatalari = defaultdict(list)
    for kare, guven, metin, kutu in okunan:
        t = zamanlar[kare]
        alan = kapak_alani if kare == kapak else metin_alani
        if guven < ASGARI_GUVEN:
            if sum(harf.isalpha() for harf in metin) < 4:
                continue
            if kutu is not None and alanla_cakisiyor_mu(kutu, alan):
                nedenler.append({"tur": "onaysiz", "t": t, "metin": metin, "ayrinti": "Belirsiz yazı"})
        else:
            tokenler = ocr_sozcukleri(metin)
            if tokenler:
                satirlar[kare].append((kutu, tokenler, guven, metin))
                continue
        alan_hatasi_ekle(alan_hatalari[kare], t, metin, kutu, alan)

    kare_metinleri, kare_markalari = {}, {}
    for kare, t in zamanlar.items():
        sirali = sorted(satirlar[kare], key=lambda s: (s[0][1], s[0][0]) if s[0] is not None else (1, 1))
        anlatim, kare_markalari[kare] = markalari_ayir(sirali, markalar, t, anlatim_alani, dil, video_karesi=kare != kapak)
        alan = kapak_alani if kare == kapak else metin_alani
        ekran_alani = kapak_alani if kare == kapak else alanlar.get("sahne_metin", kapak_alani)
        etkin_satirlar = [ocr_sozcukleri(s.metin) for s in anlatim_satirlari
                          if kare != kapak and s.aralik[0] <= t < s.aralik[1]]
        kalan_satirlar = []
        for kutu, tokenler, guven, metin in anlatim:
            if kutu is not None and alanda_mi(kutu, (ekran_alani,)) and ekran_yazisi_mi(
                    tokenler, ekran_yazilari, t, dil, kapak=kare == kapak):
                continue
            tamamlanmis = tokenler
            satir_alani = alan
            if kare != kapak and anlatim_satirlari:
                if kutu is not None and alanda_mi(kutu, (anlatim_alani,)):
                    tamamlanmis = anlatim_parcasini_tamamla(tokenler, etkin_satirlar, dil)
                if bitisik_parca_mi(tamamlanmis, ifadeler, dil):
                    satir_alani = anlatim_alani
            alan_hatasi_ekle(alan_hatalari[kare], t, metin, kutu, satir_alani)
            kalan_satirlar.append((kutu, tokenler, guven, metin, tamamlanmis))
        butun = satir_sozcukleri(sirali)
        if bitisik_parca_mi(butun, ifadeler, dil):
            kare_metinleri[kare] = butun
        else:
            kare_metinleri[kare] = tuple(s for _, tokenler, _, _, _ in kalan_satirlar for s in tokenler)
            kalan = tuple(s for *_, tamamlanmis in kalan_satirlar for s in tamamlanmis)
            if kalan and not bitisik_parca_mi(kalan, ifadeler, dil):
                gecersiz = [(guven, metin) for _, _, guven, metin, tamamlanmis in kalan_satirlar
                            if not bitisik_parca_mi(tamamlanmis, ifadeler, dil)]
                if birlesik_cumle_mi(kalan, ifadeler, dil):
                    nedenler.append({"tur": "onaysiz", "t": t, "metin": " ".join(s[3] for s in kalan_satirlar),
                                     "ayrinti": "Farklı cümlelerden birleşik yazı"})
                else:
                    if not gecersiz:
                        gecersiz = [(min(s[2] for s in kalan_satirlar), " ".join(s[3] for s in kalan_satirlar))]
                    for guven, metin in gecersiz:
                        ayrinti = "Belirsiz yazı" if guven < GUVEN_ESIGI else "Onaysız yazı"
                        nedenler.append({"tur": "onaysiz", "t": t, "metin": metin, "ayrinti": ayrinti})
        nedenler.extend(alan_hatalari[kare])

    for tur, kareler, secenekler, ayrinti in beklenenler:
        if tur == "eksik_cumle":
            okundu = cumle_okundu_mu(ocr_sozcukleri(secenekler[0]), [kare_metinleri[kare] for kare in kareler], dil)
        else:
            bulunan = set().union(*(kare_markalari[kare] for kare in kareler))
            okundu = any(sozcukler(ifade, dil) in bulunan for ifade in secenekler)
        if not okundu:
            nedenler.append({"tur": tur, "t": zamanlar[kareler[0]], "metin": secenekler[0], "ayrinti": ayrinti})
    return nedenler


def alan_hatasi_ekle(hatalar, t, metin, kutu, alan):
    if kutu is None or not alanda_mi(kutu, (alan,)):
        ayrinti = ("OCR kutusu geçersiz" if kutu is None
                   else "OCR kutusu profilin güvenli metin alanının dışında")
        hatalar.append({"tur": "alan_disi", "t": t, "metin": metin, "ayrinti": ayrinti})


def metin_listesi(deger):
    if not isinstance(deger, list) or any(not isinstance(metin, str) for metin in deger):
        raise ValueError("izinli metin listesi geçersiz")
    return deger


def json_oku(yol):
    return json.loads(yol.read_text(encoding="utf-8"))


def dolu_metinler(adaylar):
    return [metin for metin in metin_listesi([aday for aday in adaylar if aday is not None])
            if sozcukler(metin) and katla(metin) != "bilinmiyor"]


def izinleri_oku(veri):
    if isinstance(veri, list):
        return metin_listesi(veri), []
    return metin_listesi(veri["metin"]), metin_listesi(veri.get("marka", []))


def bolum_girdileri(bolum):
    if bolum.parent.name != "bolumler":
        raise ValueError("bölüm, kanalın bolumler dizininde olmalı")
    kanal_dizini = bolum.parent.parent
    kanal = json_oku(kanal_dizini / "kanal.json")
    profil_yolu = Path(kanal.get("animasyon_profili") or kanal["animasyon"]["profil"])
    if profil_yolu.is_absolute() or ".." in profil_yolu.parts:
        raise ValueError("kanal profil yolu geçersiz")
    profil = json_oku(kanal_dizini.parent.parent / profil_yolu)
    script = bolum / "script"
    zamanlama = json_oku(script / "lines.json")
    anlatim = json_oku(script / "narration.json")
    gomulu_yol = script / "kanal.json"
    gomulu = gomulu_yol.is_file()
    if gomulu:
        bolum_kanali = json_oku(gomulu_yol)
        marka = {**(kanal.get("marka") or {}), **(bolum_kanali.get("marka") or {})}
        kanal = {**kanal, **bolum_kanali, "marka": marka}
        profil = kanal.get("profil") or profil
    # Eski bölüm profillerine OCR bölgelerini aynı kare/metin geometrisine sahip güncel profilden ekle.
    guncel_yol = DEPO / profil_yolu
    if guncel_yol.is_file():
        guncel = json_oku(guncel_yol)
        if all(profil.get(ad) == guncel.get(ad) for ad in ("kare", "metin")):
            adlar = ("rozet", "kunye", "logo", "anlatim", "kapak_metin", "ocr_gecis")
            profil = {**{ad: guncel[ad] for ad in adlar if ad in guncel}, **profil}
    kanal["profil"] = profil
    if gomulu:
        video = bolum / "review" / "final.mp4"
        if not video.is_file():
            video = bolum / "publish" / "final.mp4"
        return video, zamanlama, kanal, metin_listesi([anlatim["baslik"]]), [], [], []
    if (script / "texts.json").is_file() and (script / "series.json").is_file():
        return pa_girdileri(bolum, zamanlama, kanal, anlatim)
    raise ValueError("bölümün kanal veya seri tanımı bulunamadı")


def pa_girdileri(bolum, zamanlama, kanal, anlatim):
    script = bolum / "script"
    seri = json_oku(script / "series.json")
    baslik = seri["header"]
    if baslik["place"] != "block-bottom":
        raise ValueError("seri künyesi konumu geçersiz")
    x, y, w, h = map(sayi, baslik["block"])
    taban = y + h - sayi(baslik["inset"])
    boy = sayi(baslik["size"])
    profil = kanal["profil"]
    profil["anlatim"] = {"x0": x, "y0": y, "x1": x + w, "y1": y + h}
    profil["seri_kunyesi"] = {"x0": x, "y0": max(y, taban - boy), "x1": x + w, "y1": min(y + h, taban + boy)}
    if "logo" not in profil:
        # PA endlogo.js ve logo.js, 1080 × 1920 karede (540, 790) merkezli 105 px yarıçaplı etiketi çizer.
        kare_w, kare_h = (sayi(profil["kare"][alan]) for alan in ("w", "h"))
        profil["logo"] = {"x0": 435 * kare_w / 1080, "x1": 645 * kare_w / 1080,
                          "y0": 685 * kare_h / 1920, "y1": 895 * kare_h / 1920}
    ekran_satirlari = json_oku(script / "texts.json")["texts"]
    # Geometriyle birlikte onaylı metin varsa onu kullan. Eski bölümlerde metin texts.json'dadır.
    seri_metinleri = dolu_metinler([baslik.get("text")]) or dolu_metinler(
        s["text"] for s in ekran_satirlari if s.get("kind") == "header"
    )
    if not seri_metinleri:
        raise ValueError("seri künyesi metni bulunamadı")
    ekran_yazilari = pa_ekran_yazilari(bolum, ekran_satirlari, zamanlama)
    if (bolum / "events.json").is_file():
        # Filmdeki kamera yazıyı kapak kadrajından çıkarabilir. Hotel yazısı kâğıt
        # çerçevesine, diğer iki çizimdeki dünya yazısı üstteki resim alanına kırpılır.
        sinir = x if any(s.get("id") == "sign0" for s in ekran_satirlari) else 0
        profil["sahne_metin"] = {"x0": sinir, "y0": sinir, "x1": sayi(profil["kare"]["w"]) - sinir, "y1": y}
    if "kunye_vurus" in profil.get("ocr_gecis", {}):
        # Bu seri kapanış logosunu sönmenin ardından yarım vuruşta gösterir.
        fade = anlatim["fade"]
        bar0, vurus0 = map(sayi, fade["from"])
        bar1, vurus1 = map(sayi, fade["to"])
        if bar0 == bar1 and vurus1 > vurus0:
            sure = (zamanlama["fade"]["t1"] - zamanlama["fade"]["t0"]) / (vurus1 - vurus0)
            profil["ocr_gecis"] = {**profil["ocr_gecis"], "kunye_sn": sure * sayi(profil["ocr_gecis"]["kunye_vurus"])}
    zamanlama = {**zamanlama, "lines": [s for s in zamanlama["lines"] if s.get("kind") == "narration"]}
    return bolum / "publish" / "final.mp4", zamanlama, kanal, [], [], seri_metinleri, ekran_yazilari


def pa_ekran_yazilari(bolum, ekran_satirlari, zamanlama):
    onayli = {s["id"]: s for s in ekran_satirlari if s.get("kind") != "header"}
    zamanlar = {s["id"]: s for s in zamanlama["lines"] if "id" in s}
    animasyonlar = pa_kamera_pencereleri(bolum, zamanlama, zamanlar)
    kapak_basliklari = [s["text"] for kimlik, s in onayli.items()
                       if s["kind"] == "title" and kimlik in zamanlar and zamanlar[kimlik]["t0"] <= 0]
    baslik_bicimleri = {sozcukler(metin) for metin in [*kapak_basliklari, " ".join(kapak_basliklari)]}
    yazilar = []
    for kimlik, satir in onayli.items():
        zaman = zamanlar.get(kimlik)
        tur = satir["kind"]
        if zaman is not None and tur == zaman.get("kind"):
            aralik = sayi(zaman["t0"]), sayi(zaman["t1"])
            if aralik[0] >= aralik[1]:
                raise ValueError("sahne yazısının zaman aralığı geçersiz")
            pencereler = animasyonlar.get(kimlik, ()) or (aralik,)
            if tur == "sign" and sozcukler(satir["text"]) in baslik_bicimleri:
                tur = "title_sign"
            yazilar.extend(EkranMetni(satir["text"], pencere, tur) for pencere in pencereler)
    return yazilar


def pa_kamera_pencereleri(bolum, zamanlama, satirlar):
    yol = bolum / "events.json"
    if not yol.is_file():
        return {}
    veri = json_oku(yol)
    if veri["dur"] != zamanlama["dur"]:
        return {}
    olaylar = defaultdict(list)
    for olay in veri["ev"]:
        olaylar[olay["type"]].append(sayi(olay["t"]))
    solma_sonu = sayi(zamanlama["fade"]["t1"])
    basliklar = {kimlik: satir for kimlik, satir in satirlar.items() if satir.get("kind") in ("title", "artist")}

    # Merdiven filmi, başlığı ilk inişte ve son yükselişten kapanış sönene kadar çizer.
    if all(len(olaylar[k]) == 1 for k in ("descend_end", "rise")):
        giris_sonu, donus = olaylar["descend_end"][0], olaylar["rise"][0]
        return {kimlik: ((sayi(s["t0"]), giris_sonu), (donus, solma_sonu))
                for kimlik, s in basliklar.items() if s["t0"] <= 0 < giris_sonu < donus < solma_sonu}

    # Otel afişi kapıya yaklaşırken, tabelası da gece ve çıkış sahneleri arasında görünür.
    if "sign0" in satirlar and {"s5a", "s5b"} <= satirlar.keys():
        afis_sonu = sayi(satirlar["sign0"]["t1"])
        gece, cikis = (sayi(satirlar[k]["t0"]) for k in ("s5a", "s5b"))
        pencereler = {kimlik: ((sayi(s["t0"]), afis_sonu),)
                      for kimlik, s in basliklar.items() if s["t0"] <= 0 < s["t1"] <= afis_sonu}
        if 0 < afis_sonu < gece < cikis <= solma_sonu:
            pencereler["sign0"] = ((sayi(satirlar["sign0"]["t0"]), afis_sonu), (gece, cikis))
        return pencereler

    # Tiyatro cephesi ilk perde açılana dek görünür. Dönüşte kamera,
    # ikinci okuma penceresinden önce cepheye hareket etmeye başlar.
    if olaylar["curtain_end"] and any(k.endswith("_b") for k in basliklar):
        perde = min(olaylar["curtain_end"])
        pencereler = {}
        for kimlik, satir in basliklar.items():
            bas, son = (sayi(satir[k]) for k in ("t0", "t1"))
            if bas <= 0 < son < perde:
                pencereler[kimlik] = ((bas, perde),)
            elif kimlik.endswith("_b") and bas in olaylar["cam_end"] and perde < bas < son < solma_sonu:
                donus = max((t for t in olaylar["cam"] if perde < t < bas), default=bas)
                pencereler[kimlik] = ((donus, solma_sonu),)
        return pencereler
    return {}


def pa_anlatim_satirlari(zamanlama):
    return [
        EkranMetni(satir["text"], (sayi(satir["t0"]), sayi(cumle["t1"])), "narration")
        for cumle in zamanlama["lines"] for satir in cumle.get("rows", [cumle])
    ]


def marka_kurallari(kanal, logo_metinleri, seri_metinleri, alanlar, zamanlama, dil, *, bolum_kipi=False):
    program = dolu_metinler([kanal.get("program_adi")])
    kunye = dolu_metinler(kanal.get(ad) for ad in ("kapanis_kunyesi", "ad", "kullanici_adi"))
    if not kunye or not (program or seri_metinleri):
        raise ValueError("kanal künyesi veya program adı geçersiz")
    logo_yazisi = (kanal.get("marka") or {}).get("logo_yazisi")
    statik_logo = bolum_kipi and "logo" in alanlar
    logo = dolu_metinler([*logo_metinleri, None if bolum_kipi else logo_yazisi])
    ek_kunye = metin_listesi(kanal.get("kunye_satirlari", []))
    gecisler = kanal["profil"].get("ocr_gecis", {})
    solma, kapanis = (sayi(zamanlama["fade"][ad]) for ad in ("t0", "t1"))
    rozet_gecisi = None
    if "rozet" in alanlar and "rozet" in gecisler:
        bas, son = map(sayi, gecisler["rozet"])
        if not 0 <= bas < son:
            raise ValueError("rozet geçiş aralığı geçersiz")
        rozet_gecisi = (bas, min(son, solma))
    kunye_gecisi = None
    if ("kunye" in alanlar or "logo" in alanlar) and "kunye_sn" in gecisler:
        sure = sayi(gecisler["kunye_sn"])
        if sure <= 0:
            raise ValueError("künye geçiş süresi geçersiz")
        kunye_gecisi = (kapanis, kapanis + sure)
    kurallar = []
    seri_var = bool(seri_metinleri)
    for metinler, alan, baslangic, gecis, parcali in (
        (program, "rozet", 0, rozet_gecisi, False),
        (program + kunye + ek_kunye, "kunye", kapanis if seri_var else 0, kunye_gecisi, seri_var),
        (logo, "logo", kapanis, kunye_gecisi, False),
        (kunye if seri_var and "logo" in alanlar else [], "logo", kapanis, kunye_gecisi, True),
    ):
        kurallar.extend(MarkaMetni(sozcukler(metin, dil), alanlar.get(alan, alanlar["metin"]), baslangic,
                                   gecis if alan in alanlar else None, parcali and alan in alanlar)
                        for metin in metinler if sozcukler(metin, dil))
    kurallar.extend(MarkaMetni(sozcukler(metin, dil), alanlar["seri_kunyesi"], seri=metin)
                    for metin in seri_metinleri)
    if statik_logo:
        kurallar.extend(MarkaMetni(sozcukler(metin, dil), alanlar["logo"], statik=metin)
                        for metin in dolu_metinler([logo_yazisi]))
    return kurallar, program or seri_metinleri, kunye


def ocr_dosyalarini_hazirla(video, kapak, secilen, dizin, boyut):
    dizin.mkdir()
    kareler = dict(zip(secilen, video_kareleri_cikar(video, secilen, dizin, boyut)))
    kapak_karesi = dizin / "kapak.jpg"
    kare_cikar(kapak, 0, kapak_karesi, boyut)
    return kareler, kapak_karesi


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", nargs="?", type=Path)
    parser.add_argument("lines", nargs="?", type=Path)
    parser.add_argument("--izinli", type=Path, help="onaylı metin listesi veya metin ve marka (logo) listelerini içeren nesne")
    parser.add_argument("--kanal", type=Path)
    parser.add_argument("--bolum", type=Path, help="bölüm dizininden video, kapak ve onaylı metinleri oku")
    parser.add_argument("--dil", choices=("en", "tr"))
    args = parser.parse_args(argv)
    dosya_argumanlari = (args.video, args.lines, args.izinli, args.kanal)
    if (args.bolum is not None and any(dosya_argumanlari)) or (args.bolum is None and not all(dosya_argumanlari)):
        parser.error("--bolum veya video lines --izinli --kanal verilmelidir")
    baslama = perf_counter()
    kare_sayisi, nedenler = 0, []
    dusuk_guven_sayisi = 0
    kod = 2
    try:
        if args.bolum is not None:
            video, zamanlama, kanal, izinli, logo, seri, ekran_yazilari = bolum_girdileri(args.bolum.resolve())
        else:
            video, zamanlama, kanal = args.video.resolve(), json_oku(args.lines), json_oku(args.kanal)
            izinli, logo = izinleri_oku(json_oku(args.izinli))
            seri, ekran_yazilari = [], []
        alanlar = guvenli_alanlar(kanal["profil"])
        dil = args.dil or kanal.get("dil") or kanal["profil"].get("dil", "en")
        markalar, acilis_metinleri, kunye = marka_kurallari(
            kanal, logo, seri, alanlar, zamanlama, dil, bolum_kipi=args.bolum is not None)
        kapak = video.with_name("cover.jpg")
        if not kapak.is_file():
            raise ValueError("kapak bulunamadı")
        video_sure, zamanlar = video_bilgisi(video)
        secilen, cumleler, acilis, kapanis = ornekler(zamanlama, video_sure, zamanlar)
        izinli += [satir["text"] for satir in zamanlama["lines"]]
        hedef_sure = OCR_HEDEF_SN * video_sure / OCR_HEDEF_VIDEO_SN
        zaman_asimi = max(OCR_ASGARI_ZAMAN_ASIMI_SN, OCR_ZAMAN_ASIMI_CARPANI * video_sure)
        with TemporaryDirectory(prefix="bolum-ocr-") as gecici:
            dizin = Path(gecici)
            for boyut, butce in ((1080, hedef_sure), (540, zaman_asimi)):
                try:
                    kareler, kapak_karesi = ocr_dosyalarini_hazirla(video, kapak, secilen, dizin / str(boyut), boyut)
                    kare_sayisi = len(kareler) + 1
                    kalan = butce - (perf_counter() - baslama)
                    if kalan <= 0:
                        raise subprocess.TimeoutExpired("OCR", butce)
                    okunan = kareleri_oku([*kareler.values(), kapak_karesi], kutulu=True, timeout=kalan)
                    break
                except subprocess.TimeoutExpired:
                    if boyut == 540:
                        raise
            if okunan is None:
                raise ValueError("Vision çalıştırıcısı bulunamadı")
            kare_zamanlari = {yol: zamanlar[i] for i, yol in kareler.items()}
            kare_zamanlari[kapak_karesi] = 0
            beklenenler = [("eksik_cumle", [kareler[k] for k in ornek], [satir["text"]], f"{i}. cümle ekranda okunmadı")
                           for i, (ornek, satir) in enumerate(zip(cumleler, zamanlama["lines"]), start=1)]
            acilis_ayrinti = "Açılışta seri künyesi okunmadı" if seri else "Açılışta program adı okunmadı"
            beklenenler.append(("kunye_yok", [kareler[k] for k in acilis], acilis_metinleri, acilis_ayrinti))
            kapanis_kareleri = [kareler[k] for k in kapanis]
            beklenenler.append(("kunye_yok", kapanis_kareleri, kunye, "Kapanışta kanal künyesi okunmadı"))
            dusuk_guven_sayisi = sum(guven < ASGARI_GUVEN for _, guven, _, _ in okunan)
            nedenler = denetle(okunan, kare_zamanlari, izinli, alanlar, beklenenler,
                               markalar=markalar, ekran_yazilari=ekran_yazilari,
                               anlatim_satirlari=pa_anlatim_satirlari(zamanlama) if seri else (),
                               kapak=kapak_karesi, dil=dil)
            kod = int(bool(nedenler))
    except subprocess.CalledProcessError as hata:
        ayrinti = hata.stderr.decode(errors="replace").strip() if hata.stderr else f"araç çıkışı {hata.returncode}"
        print(f"OCR yapılamadı: {ayrinti}", file=sys.stderr)
    except subprocess.TimeoutExpired:
        print("OCR yapılamadı: araç zaman aşımına uğradı", file=sys.stderr)
    except (OSError, subprocess.SubprocessError, ValueError, TypeError, KeyError, OverflowError, AttributeError) as hata:
        print(f"OCR yapılamadı: {hata}", file=sys.stderr)
    print(json.dumps({"gecti": kod == 0, "nedenler": nedenler, "kare_sayisi": kare_sayisi,
                      "dusuk_guven_sayisi": dusuk_guven_sayisi, "sure_sn": round(perf_counter() - baslama, 3)}, ensure_ascii=False))
    return kod


if __name__ == "__main__":
    raise SystemExit(main())
