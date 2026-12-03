"""Yapım karelerindeki yazıyı onaylı metin, zamanlama ve kanal profiliyle denetler."""

import argparse
from bisect import bisect_left
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from functools import lru_cache
from fractions import Fraction
import hashlib
import json
import math
from pathlib import Path
import re
import secrets
import shutil
import stat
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
SABLON = DEPO / "animasyon/sablon"
TEXTS_ARACI = DEPO / "animasyon/lemo-opuscar/core/render/texts.mjs"
SABLON_DOSYALARI = (
    "index.html", "src/main.js", "src/metin.js", "src/marka.js",
    "src/yazi.js", "src/zaman.js", "src/plan.mjs",
)
REFERANS_VERISI = ("script/lines.json", "script/kanal.json", "script/narration.json",
                   "stil/secim.json", "events.json", "fonts")
KUTU_PAYI_PX = 14
A2_TURLERI = ("anlatim", "rozet", "baslik", "kunye", "logo")
TURKCE_KUCUK = str.maketrans("İI", "iı")
HARF_KARISIMLARI = frozenset("ıil!|")
AZAMI_OGE_GECISI = 0.8
AZAMI_GECIS_ORANI = 0.2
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


def glif_karisimi_mi(beklenen, okunan, dil):
    a, b = glifler(beklenen), glifler(okunan)
    a_katli = tuple(katla(h) or h for h in a)
    b_katli = tuple(katla(h) or h for h in b)
    if len(a) != len(b):
        if abs(len(a) - len(b)) != 1:
            return False
        # rn / m tek görsel gliftir. Birleşik glifin iki yanında harfler aynı kalır.
        kisa, uzun = sorted((a_katli, b_katli), key=len)
        return any(kisa[i] == "m" and uzun[i:i + 2] == ("r", "n")
                   and kisa[:i] == uzun[:i] and kisa[i + 1:] == uzun[i + 2:] for i in range(len(kisa)))
    farklar = [i for i, (x, y) in enumerate(zip(a_katli, b_katli)) if x != y]
    if len(farklar) != 1:
        return False
    i = farklar[0]
    if {a[i], b[i]} <= {"T", "I"}:
        return True
    kucuk = TURKCE_KUCUK if dil == "tr" else {}
    harfler = {h.translate(kucuk).lower() for h in (a[i], b[i])}
    if dil == "tr" and harfler == {"u", "ı"}:
        return True
    return harfler <= HARF_KARISIMLARI


@lru_cache(maxsize=4096)
def sozcuk_eslesir(beklenen_ham, okunan_ham, dil):
    beklenen, okunan = (sozcugu_katla(s, dil) for s in (beklenen_ham, okunan_ham))
    if beklenen.replace("'", "") == okunan.replace("'", ""):
        return True
    if korumali_sozcuk(beklenen_ham, dil) or korumali_sozcuk(okunan_ham, dil):
        return False
    return glif_karisimi_mi(beklenen_ham, okunan_ham, dil)


def sayi(deger):
    if type(deger) not in (int, float) or not math.isfinite(deger):
        raise ValueError("geçersiz OCR zamanı veya koordinatı")
    return deger


def video_bilgisi(video, *, fps_ile=False):
    sonuc = subprocess.run(
        ["ffprobe", "-v", "error", "-protocol_whitelist", "file", "-select_streams", "v:0",
         "-show_entries", "stream=duration,avg_frame_rate:frame=best_effort_timestamp_time", "-of", "json", str(video)],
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
    zamanlar = [round(t - baslangic, 6) for t in zamanlar]
    if fps_ile:
        fps = float(Fraction(akislar[0]["avg_frame_rate"]))
        if fps <= 0:
            raise ValueError("video kare hızı geçersiz")
        return sure, zamanlar, fps
    return sure, zamanlar


def render_zamani(pts, fps):
    return round(pts * fps) / fps


def ornekler(zamanlama, video_sure, zamanlar, ogeler):
    kayma = secrets.randbelow(ORNEK_ARALIGI_US)
    son_kare = len(zamanlar) - 1
    secilen = {0, son_kare}
    secilen.update(min(son_kare, bisect_left(zamanlar, t / 1_000_000))
                   for t in range(kayma, math.ceil(video_sure * 1_000_000), ORNEK_ARALIGI_US))

    def aralik(bas, son, *, orta_kare=False):
        ilk, bitis = bisect_left(zamanlar, bas), bisect_left(zamanlar, son)
        if ilk == bitis:
            raise ValueError("kararlı metin aralığında video karesi yok")
        if orta_kare or not secilen.intersection(range(ilk, bitis)):
            orta = (bas + son) / 2
            secilen.add(min(range(ilk, bitis), key=lambda i: abs(zamanlar[i] - orta)))

    for satir in zamanlama["lines"]:
        aralik(satir["t0"], satir["t1"], orta_kare=True)
    for oge in ogeler:
        aralik(*oge.kararli)
    return sorted(secilen)


def guvenli_alanlar(profil):
    alanlar = {}
    for ad in ("metin", "kunye", "kunye_kullanici", "rozet", "logo", "anlatim", "seri_kunyesi",
               "kapak_metin", "sahne_metin", "kapanis_programi"):
        if ad != "metin" and ad not in profil:
            continue
        alanlar[ad] = bolge_oku(profil[ad], profil["kare"])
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


def ocr_olcegi(boyut):
    return f"scale={boyut}:{boyut}:force_original_aspect_ratio=decrease"


def kare_cikar(kaynak, zaman, hedef, boyut=1080):
    # Seeking on a still image can discard its only frame even at time zero.
    konum = ["-ss", f"{zaman:.6f}"] if zaman > 0 else []
    subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-threads", "2", *konum,
         "-protocol_whitelist", "file", "-i", str(kaynak), "-map", "0:v:0", "-frames:v", "1",
         "-vf", ocr_olcegi(boyut), "-filter_threads", "2",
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
         f"select='{filtre}',{ocr_olcegi(boyut)}",
         "-fps_mode", "passthrough", "-threads", "2", "-start_number", "0", str(dizin / "ocr-%06d.jpg")],
        capture_output=True, check=True, timeout=90,
    )
    yollar = sorted(dizin.glob("ocr-*.jpg"))
    if len(yollar) != len(secilen) or any(not yol.stat().st_size for yol in yollar):
        raise ValueError("örnek video kareleri çıkarılamadı")
    return yollar


@dataclass(frozen=True)
class BeklenenOge:
    metin: str
    bolge: tuple[float, float, float, float]
    giris_penceresi: tuple[float, float]
    kararli: tuple[float, float]
    cikis_penceresi: tuple[float, float]
    eksik_turu: str = "eksik_cumle"
    alternatifler: tuple[str, ...] = ()
    anlatim: bool = False

    def animasyonda(self, t):
        return aralikta(t, self.giris_penceresi) or aralikta(t, self.cikis_penceresi)


def aralikta(t, aralik):
    return aralik[0] <= t < aralik[1]


def korumali_sozcuk(ham, dil):
    katli = sozcugu_katla(ham, dil)
    return (any(h.isdigit() for h in katli) or katli.startswith(("!", *BIREBIR_ONEKLER))
            or "n't" in katli)


@lru_cache(maxsize=4096)
def kirpik_parcalar(beklenen, okunan, dil, *, bastan, sondan, birebir=False):
    if korumali_sozcuk(beklenen, dil) or korumali_sozcuk(okunan, dil):
        return ()
    harfler, boy = glifler(beklenen), len(glifler(okunan))
    eslesir = normalize_esit if birebir else sozcuk_eslesir
    return tuple(
        set(range(bas, son))
        for bas in (range(len(harfler)) if bastan else (0,))
        for son in range(bas + max(1, boy - 1), min(len(harfler), bas + boy + 1) + 1)
        if (sondan or son == len(harfler)) and eslesir(harfler[bas:son], okunan, dil)
    )


def normalize_esit(beklenen, okunan, dil):
    return sozcugu_katla(beklenen, dil) == sozcugu_katla(okunan, dil)


@lru_cache(maxsize=4096)
def bitisik_okuma(beklenen, okunan, dil, *, birebir=False):
    # İç sözcükler tam olmalı. Yalnız parçanın iki ucu aynı sözcük içinde kırpılabilir.
    if not okunan:
        return None
    eslesir = normalize_esit if birebir else sozcuk_eslesir
    okumalar = []
    for bas in range(len(beklenen) - len(okunan) + 1):
        tam_sozcukler, karakterler = set(), set()
        for j, (asli, metin) in enumerate(zip(beklenen[bas:], okunan)):
            i = bas + j
            if eslesir(asli, metin, dil):
                tam_sozcukler.add(i)
                konumlar = range(len(glifler(asli)))
            else:
                ilk, son = j == 0, j == len(okunan) - 1
                parcalar = (kirpik_parcalar(asli, metin, dil, bastan=ilk, sondan=son, birebir=birebir)
                            if ilk or son else ())
                if not parcalar:
                    break
                konumlar = set.intersection(*parcalar)
            karakterler.update((i, k) for k in konumlar if glifler(asli)[k].isalnum())
        else:
            okumalar.append((tam_sozcukler, karakterler))
    if not okumalar:
        return None
    # Aynı okuma birden çok yere uyuyorsa yalnız ortak konumlar kesin olarak okunmuştur.
    sozcukler, karakterler = zip(*okumalar)
    return frozenset.intersection(*map(frozenset, sozcukler)), frozenset.intersection(*map(frozenset, karakterler))


def okuma_sirasi(satirlar):
    # Vision aynı satırı yan yana kutulara ayırabilir. Baseline farkları
    # parçaların soldan sağa sırasını değiştirmemeli.
    satir_bantlari = []
    for satir in sorted(satirlar, key=lambda s: s[0][1] + s[0][3] / 2):
        _, y, _, h = satir[0]
        orta = y + h / 2
        if satir_bantlari and y <= satir_bantlari[-1][0] <= y + h:
            satir_bantlari[-1][1].append(satir)
        else:
            satir_bantlari.append((orta, [satir]))
    return [satir for _, bant in satir_bantlari for satir in sorted(bant, key=lambda s: s[0][0])]


def okuma_adaylari(ifadeler, sirali, dil):
    azami = max(map(len, ifadeler))
    for bas in range(len(sirali)):
        tokenler, grup, kutular = (), set(), []
        for kutu, token, i in sirali[bas:]:
            if any(cakisiyor_mu(kutu, onceki)
                   and min(kutu[1] + kutu[3], onceki[1] + onceki[3]) - max(kutu[1], onceki[1])
                   > min(kutu[3], onceki[3]) / 2 for onceki in kutular):
                break
            kutular.append(kutu)
            grup.add(i)
            tokenler += token
            if len(tokenler) > azami:
                break
            kapsamlar = [(ifade, okuma) for ifade in ifadeler
                         if (okuma := bitisik_okuma(ifade, tokenler, dil)) is not None]
            if kapsamlar:
                yield grup.copy(), kapsamlar


def okuma_onceligi(okuma):
    grup, kapsamlar = okuma
    return any(len(sozcukler) == len(ifade) for ifade, (sozcukler, _) in kapsamlar), len(grup)


def kare_okumalari(ifadeler, bolgedeki_satirlar, dil):
    kalan = bolgedeki_satirlar.copy()
    adaylar = {i: list(okuma_adaylari(ifadeler[i], satirlar, dil)) for i, satirlar in kalan.items()}
    while any(adaylar.values()):
        en_iyi = ((i, max(okumalar, key=okuma_onceligi)) for i, okumalar in adaylar.items() if okumalar)
        i, (grup, kapsamlar) = max(en_iyi, key=lambda aday: (*okuma_onceligi(aday[1]), -len(adaylar[aday[0]])))
        yield i, grup, kapsamlar
        del adaylar[i], kalan[i]
        # Başka bir öğeye ait kutu iki satır arasındaysa onları artık birlikte oku.
        for j, satirlar in kalan.items():
            yeni = [satir for satir in satirlar if satir[2] not in grup]
            if len(yeni) != len(satirlar):
                kalan[j] = yeni
                adaylar[j] = list(okuma_adaylari(ifadeler[j], yeni, dil))


def ifade_eksigi(ifade, kapsam, dil, anlatim):
    okunan_sozcukler, okunan_karakterler = kapsam
    zorunlu = enumerate(ifade) if anlatim else (
        (i, sozcuk) for i, sozcuk in enumerate(ifade) if korumali_sozcuk(sozcuk, dil)
    )
    eksik = list(dict.fromkeys(sozcuk for i, sozcuk in zorunlu if i not in okunan_sozcukler))
    if eksik:
        return f"Okunmayan sözcükler: {', '.join(eksik)}"
    if not anlatim and 5 * len(okunan_karakterler) < 4 * sum(
        h.isalnum() for sozcuk in ifade for h in glifler(sozcuk)
    ):
        return "Yazının en az %80'i okunmadı"
    return None


def kapsama_eksigi(oge, ifadeler, dil):
    ilk_eksik = None
    for ifade, kapsam in ifadeler.items():
        eksik = ifade_eksigi(ifade, kapsam, dil, oge.anlatim)
        if eksik is None:
            return None
        ilk_eksik = ilk_eksik or f"Kararlı aralıkta {eksik[0].lower()}{eksik[1:]}"
    return ilk_eksik


def denetle(okunan, zamanlar, ogeler, alanlar, *, kapak=None, kapak_ogeleri=(), dil="en"):
    satirlar = defaultdict(list)
    for kare, guven, metin, kutu in okunan:
        satirlar[kare].append((guven, metin, kutu))

    nedenler = []
    numarali = list(enumerate(ogeler))
    kapak_numarali = list(enumerate(kapak_ogeleri, len(ogeler)))
    ifadeler = {i: tuple(ocr_sozcukleri(metin) for metin in (oge.metin, *oge.alternatifler))
                for i, oge in (*numarali, *kapak_numarali)}
    kararli_kapsamlar = {}
    for kare, t in zamanlar.items():
        adaylar = kapak_numarali if kare == kapak else numarali
        etkin = {}
        for i, oge in adaylar:
            if aralikta(t, oge.kararli):
                etkin[i] = oge
                if i not in kararli_kapsamlar:
                    kararli_kapsamlar[i] = {ifade: (set(), set()) for ifade in ifadeler[i]}
            elif oge.animasyonda(t):
                etkin[i] = oge
        genel_alan = alanlar.get("kapak_metin", alanlar["metin"]) if kare == kapak else alanlar["metin"]
        kare_satirlari = satirlar[kare]
        kutulu = []
        for i, (guven, metin, kutu) in enumerate(kare_satirlari):
            tokenler = ocr_sozcukleri(metin)
            if guven < ASGARI_GUVEN:
                if sum(harf.isalpha() for harf in metin) >= 4:
                    if kutu is not None and alanla_cakisiyor_mu(kutu, genel_alan):
                        nedenler.append({"tur": "onaysiz", "t": t, "metin": metin, "ayrinti": "Belirsiz yazı"})
                    alan_hatasi_ekle(nedenler, t, metin, kutu, genel_alan)
            elif tokenler and kutu is not None:
                kutulu.append((kutu, tokenler, i))

        # Aynı bölgeyi paylaşan öğeler (ör. çıkış ve giriş) ayrı kutuları kullanır.
        bolgedeki_satirlar = {i: okuma_sirasi([satir for satir in kutulu if alanda_mi(satir[0], (oge.bolge,))])
                             for i, oge in etkin.items()}
        kullanilan = set()
        for i, grup, kapsamlar in kare_okumalari(ifadeler, bolgedeki_satirlar, dil):
            kullanilan.update(grup)
            if aralikta(t, etkin[i].kararli):
                for ifade, (sozcukler, karakterler) in kapsamlar:
                    tam, glif = kararli_kapsamlar[i][ifade]
                    tam.update(sozcukler)
                    glif.update(karakterler)

        # Birleşik ifade uymadıysa kalan satırları kendi öğesinin okuma sırasıyla bildir.
        bolge_sahipleri = defaultdict(list)
        for i, bolgedeki in bolgedeki_satirlar.items():
            for _, _, satir in bolgedeki:
                bolge_sahipleri[satir].append(i)
        gruplanan = set()
        for i, bolgedeki in bolgedeki_satirlar.items():
            tek_bolgeli = [(tokenler, j) for _, tokenler, j in bolgedeki if bolge_sahipleri[j] == [i]]
            if len(tek_bolgeli) < 2 or all(j in kullanilan for _, j in tek_bolgeli):
                continue
            grup = [j for tokenler, j in tek_bolgeli if not any(
                bitisik_okuma(ifade, tokenler, dil) is not None
                for diger in etkin.keys() - {i} for ifade in ifadeler[diger]
            )]
            if len(grup) > 1 and not kullanilan.issuperset(grup):
                metin = " ".join(kare_satirlari[j][1] for j in grup)
                guven = min(kare_satirlari[j][0] for j in grup)
                ayrinti = "Belirsiz yazı" if guven < GUVEN_ESIGI else "Onaysız yazı"
                nedenler.append({"tur": "onaysiz", "t": t, "metin": metin, "ayrinti": ayrinti})
                gruplanan.update(grup)

        for i, (guven, metin, kutu) in enumerate(kare_satirlari):
            tokenler = ocr_sozcukleri(metin)
            if i in kullanilan or i in gruplanan or guven < ASGARI_GUVEN or not tokenler:
                continue
            ayrinti = "Belirsiz yazı" if guven < GUVEN_ESIGI else "Onaysız yazı"
            nedenler.append({"tur": "onaysiz", "t": t, "metin": metin, "ayrinti": ayrinti})
            izinli_alanlar = [oge.bolge for j, oge in etkin.items() if any(
                bitisik_okuma(ifade, tokenler, dil) is not None for ifade in ifadeler[j])]
            izinli_alanlar = izinli_alanlar or [genel_alan]
            if kutu is None or not alanda_mi(kutu, izinli_alanlar):
                alan_hatasi_ekle(nedenler, t, metin, kutu, izinli_alanlar[0])
    for i, oge in (*numarali, *kapak_numarali):
        if i in kararli_kapsamlar and (eksik := kapsama_eksigi(oge, kararli_kapsamlar[i], dil)) is not None:
            nedenler.append({"tur": oge.eksik_turu, "t": oge.kararli[0], "metin": oge.metin, "ayrinti": eksik})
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
    kanal_dizini = bolum.parent.parent
    kanal_yolu = kanal_dizini / "kanal.json"
    kanal = json_oku(kanal_yolu) if bolum.parent.name == "bolumler" and kanal_yolu.is_file() else {}
    profil_yolu = kanal.get("animasyon_profili") or kanal.get("animasyon", {}).get("profil")
    profil = None
    if profil_yolu:
        profil_yolu = Path(profil_yolu)
        if profil_yolu.is_absolute() or ".." in profil_yolu.parts:
            raise ValueError("kanal profil yolu geçersiz")
    script = bolum / "script"
    zamanlama = json_oku(script / "lines.json")
    anlatim = json_oku(script / "narration.json")
    gomulu_yol = script / "kanal.json"
    gomulu = gomulu_yol.is_file()
    if gomulu:
        bolum_kanali = json_oku(gomulu_yol)
        marka = {**(kanal.get("marka") or {}), **(bolum_kanali.get("marka") or {})}
        kanal = {**kanal, **bolum_kanali, "marka": marka}
        profil = bolum_kanali.get("profil")
    if not profil and profil_yolu:
        profil = json_oku(kanal_dizini.parent.parent / profil_yolu)
    if not profil:
        raise ValueError("Bölümün kanal profili bulunamadı")
    # Retain profile compatibility for the old checks and the safe area used for scene/cover text.
    guncel_yol = DEPO / profil_yolu if profil_yolu else None
    if guncel_yol and guncel_yol.is_file():
        guncel = json_oku(guncel_yol)
        if all(profil.get(ad) == guncel.get(ad) for ad in ("kare", "metin")):
            adlar = ("rozet", "kunye", "kunye_kullanici", "logo", "anlatim", "kapak_metin",
                     "ocr_gecis", "kapanis_programi", "ocr_tekrarlar", "sahne_metin")
            profil = {**{ad: guncel[ad] for ad in adlar if ad in guncel}, **profil}
    kanal["profil"] = profil
    video = next((yol for yol in (bolum / "publish/final.mp4", bolum / "review/final.mp4") if yol.is_file()),
                 bolum / "publish/final.mp4")
    ekran_yazilari = []
    if (script / "texts.json").is_file():
        onayli = json_oku(script / "texts.json")["texts"]
        zamanlar = {s["id"]: s for s in zamanlama["lines"]}
        ekran_yazilari = ekran_girdileri(onayli, zamanlar)
        zamanlama = {**zamanlama, "lines": [s for s in zamanlama["lines"] if s.get("kind", "narration") == "narration"]}
    return video, zamanlama, kanal, dolu_metinler([anlatim.get("baslik")]), ekran_yazilari


def ekran_girdileri(metinler, zamanlar):
    yazilar = []
    for satir in metinler:
        tur = satir.get("kind")
        if tur not in ("title", "artist", "year", "sign", "screen"):
            continue
        zaman = zamanlar[satir["id"]]
        if zaman.get("kind") != tur:
            raise ValueError("onaylı ekran yazısının zaman türü uyuşmuyor")
        bas, son = sayi(zaman["t0"]), sayi(zaman["t1"])
        if not bas < son:
            raise ValueError("sahne yazısının zaman aralığı geçersiz")
        yazilar.append({**satir, "t0": bas, "t1": son, "kapak": bas <= 0 and tur != "screen"})
    return yazilar


def bolge_oku(kutu, kare):
    w, h = (sayi(kare[alan]) for alan in ("w", "h"))
    x0, y0, x1, y1 = (sayi(kutu[alan]) for alan in ("x0", "y0", "x1", "y1"))
    if not (0 <= x0 < x1 <= w and 0 <= y0 < y1 <= h):
        raise ValueError("geçersiz güvenli alan")
    return x0 / w, y0 / h, x1 / w, y1 / h


def beklenen_ekran(zamanlama, kanal, kapak_metinleri, logo_metinleri, seri, ekran_yazilari, video_sure, alanlar):
    profil = kanal["profil"]
    gecisler = profil.get("ocr_gecis", {})
    solma, kapanis = (sayi(zamanlama["fade"][ad]) for ad in ("t0", "t1"))
    sure = min(sayi(zamanlama["dur"]), video_sure)
    if not 0 < solma < kapanis < sure:
        raise ValueError("künye kare zamanı geçersiz")
    kapak_alani = alanlar.get("kapak_metin", alanlar["metin"])
    kapak_girdileri = [(metin, kapak_alani) for metin in kapak_metinleri]
    ogeler, kapak_ogeleri = [], []

    def ekle(metin, alan, bas, son, gecis=(0, 0), *, rozet=None, marka=False, alternatifler=(), anlatim=False):
        bas, son = max(0, sayi(bas)), sayi(son)
        giris, cikis = map(sayi, gecis)
        if not ocr_sozcukleri(metin) or not 0 <= bas < son <= video_sure or min(giris, cikis) < 0:
            raise ValueError("beklenen öğenin metni veya zamanı geçersiz")
        if giris + cikis > AZAMI_OGE_GECISI:
            oran = AZAMI_OGE_GECISI / (giris + cikis)
            giris, cikis = giris * oran, cikis * oran
        giris_sonu, cikis_sonu = min(bas + giris, son), min(son + cikis, video_sure)
        eksik = "kunye_yok" if marka else "eksik_cumle"
        ogeler.append(BeklenenOge(metin, alan, (bas, giris_sonu), (giris_sonu, son), (son, cikis_sonu),
                                  eksik, alternatifler, anlatim))
        if rozet is not None:
            # Rozet önce kararlıdır, konum animasyonundan sonra aynı metin yeniden kararlı olur.
            g0, g1 = map(sayi, rozet)
            if not bas <= g0 < g1:
                raise ValueError("rozet geçiş aralığı geçersiz")
            if g0 < son:
                g1 = min(g1, g0 + AZAMI_OGE_GECISI, son)
                ogeler.pop()
                if bas < g0:
                    ogeler.append(BeklenenOge(metin, alan, (bas, bas), (bas, g0), (g0, g0), eksik))
                ogeler.append(BeklenenOge(metin, alan, (g0, g1), (g1, son), (son, son), eksik))

    satirlar = zamanlama["lines"]
    if not isinstance(satirlar, list) or not 1 <= len(satirlar) <= 60:
        raise ValueError("anlatım satırları geçersiz")
    onceki_son = 0
    for satir in satirlar:
        bas, son = sayi(satir["t0"]), sayi(satir["t1"])
        if not onceki_son <= bas < son <= solma:
            raise ValueError("anlatım satırı zamanı geçersiz")
        onceki_son = son
        alan = bolge_oku(satir["bolge"], profil["kare"]) if "bolge" in satir else alanlar.get("anlatim", alanlar["metin"])
        ekle(satir["text"], alan, bas, son, gecisler.get("anlatim", (0, 0)), anlatim=True)

    gruplar = defaultdict(list)
    for s in ekran_yazilari:
        tur = "artist" if s["kind"] == "year" else s["kind"]
        alan = bolge_oku(s["bolge"], profil["kare"]) if "bolge" in s else alanlar.get("sahne_metin", kapak_alani)
        kapak_bolgesi = bolge_oku(s["kapak_bolge"], profil["kare"]) if "kapak_bolge" in s else kapak_alani
        grup = "" if tur in ("title", "artist") else s["id"]
        gruplar[tur, grup, alan, s["t0"], s["t1"], s["kapak"], kapak_bolgesi].append(s["text"])
    for (tur, _, alan, bas, son, kapakta, kapak_bolgesi), metinler in gruplar.items():
        # Aynı süre ve konumdaki dizgi satırları, tek öğenin okuma sırasını oluşturur.
        metin = " ".join(metinler)
        ekle(metin, alan, bas, son, gecisler.get(tur, gecisler.get("sahne_metin", (0, 0))))
        if kapakta:
            kapak_girdileri.append((metin, kapak_bolgesi))
    for metin, alan in kapak_girdileri:
        if not ocr_sozcukleri(metin):
            raise ValueError("onaylı kapak metni geçersiz")
        kapak_ogeleri.append(BeklenenOge(metin, alan, (0, 0), (0, 1), (1, 1)))
    if not kapak_ogeleri:
        raise ValueError("onaylı kapak metni bulunamadı")

    program = dolu_metinler([kanal.get("program_adi")])
    kunye = list(dict.fromkeys(dolu_metinler(kanal.get(ad) for ad in ("kapanis_kunyesi", "ad", "kullanici_adi"))))
    if not kunye or not (program or seri):
        raise ValueError("kanal künyesi veya program adı geçersiz")
    kunye_alani = alanlar.get("kunye", alanlar["metin"])
    kanal_logosu = dolu_metinler([(kanal.get("marka") or {}).get("logo_yazisi")])
    logo = kanal_logosu or logo_metinleri
    kapanis_gecisi = (gecisler.get("kunye_sn", 0), 0)
    for metin in dict.fromkeys(logo):
        alan = alanlar["logo"] if kanal_logosu else alanlar.get("logo", kunye_alani)
        ekle(metin, alan, kapanis, video_sure, kapanis_gecisi)
    if seri:
        ekle(seri["text"], alanlar["seri_kunyesi"], seri["t0"], seri["t1"],
             gecisler.get("seri_kunyesi", (0, 0)), marka=True)
        # PA kapanışında plak etiketi ve aşağıdaki kanal künyesi ayrı yazılardır.
        if not logo:
            ekle(kunye[0], alanlar.get("logo", kunye_alani), kapanis, video_sure, kapanis_gecisi, marka=True)
        for metin in kunye:
            alan = alanlar.get("kunye_kullanici", kunye_alani) if metin == kanal.get("kullanici_adi") else kunye_alani
            ekle(metin, alan, kapanis, video_sure, kapanis_gecisi, marka=True)
    else:
        ekle(program[0], alanlar.get("rozet", alanlar["metin"]), 0, solma,
             rozet=gecisler.get("rozet"), marka=True)
        ekle(kunye[0], kunye_alani, kapanis, video_sure, kapanis_gecisi, marka=True, alternatifler=tuple(kunye[1:]))
        ekle(program[0], alanlar.get("kapanis_programi", kunye_alani), kapanis, video_sure, kapanis_gecisi, marka=True)
        for metin in dict.fromkeys(metin_listesi(kanal.get("kunye_satirlari", []))):
            if metin not in logo:
                ekle(metin, kunye_alani, kapanis, video_sure, kapanis_gecisi, marka=True)
    gecis_butcesi(ogeler, video_sure)
    return ogeler, kapak_ogeleri


def gecis_butcesi(ogeler, video_sure):
    # Videonun zaman eksenindeki birleşim: eşzamanlı giriş ve çıkış tek defa sayılır.
    pencereler = sorted(aralik for oge in ogeler for aralik in (oge.giris_penceresi, oge.cikis_penceresi)
                       if aralik[0] < aralik[1])
    son = toplam = 0
    for bas, bitis in pencereler:
        if bitis > son:
            toplam += bitis - max(son, bas)
            son = bitis
    if toplam - video_sure * AZAMI_GECIS_ORANI > 1e-9:
        raise ValueError(f"OCR animasyon süresi {toplam:.3f} sn, videonun %20 sınırını aşıyor")


def ocr_dosyalarini_hazirla(video, kapak, secilen, dizin, boyut):
    dizin.mkdir()
    kareler = dict(zip(secilen, video_kareleri_cikar(video, secilen, dizin, boyut)))
    kapak_karesi = dizin / "kapak.jpg"
    kare_cikar(kapak, 0, kapak_karesi, boyut)
    return kareler, kapak_karesi


def yol_durumu(yol):
    try:
        return yol.lstat()
    except FileNotFoundError:
        return None


def kip_sec(bolum, istenen):
    src = yol_durumu(bolum / "src")
    if src and stat.S_ISLNK(src.st_mode):
        raise ValueError("src sembolik bağ olamaz")
    ajan = yol_durumu(bolum / ".ajan-kodu") is not None
    sablon = yol_durumu(bolum / "src/sahne.js") is not None
    kip = "fark" if ajan or sablon else "texts"
    if istenen == "texts" and kip == "fark":
        raise ValueError("Ajan kodlu veya şablonlu bölümde texts kipi kullanılamaz; fark kipi zorunludur")
    if istenen == "fark" and kip == "texts":
        raise ValueError("Fark kipi için bölümde şablon veya .ajan-kodu işareti bulunmalıdır")
    return kip


def duz_girdi(kok, goreli):
    """Her bileşeni lstat ile doğrula; eksik son yol isteğe bağlı olabilir."""
    yol, durum = kok, None
    parcalar = Path(goreli).parts
    for i, parca in enumerate(parcalar):
        yol /= parca
        durum = yol_durumu(yol)
        if durum is None:
            return yol, None
        if stat.S_ISLNK(durum.st_mode):
            raise ValueError(f"OCR girdisi sembolik bağ olamaz: {yol.relative_to(kok)}")
        klasor = stat.S_ISDIR(durum.st_mode)
        if (i < len(parcalar) - 1 and not klasor) or not (klasor or stat.S_ISREG(durum.st_mode)):
            raise ValueError(f"Geçersiz OCR girdisi: {yol.relative_to(kok)}")
    return yol, durum


def sablon_farklari(bolum):
    farklar = []
    for alt in SABLON_DOSYALARI:
        yol, durum = duz_girdi(bolum, alt)
        if durum is None or not stat.S_ISREG(durum.st_mode) or (
            hashlib.sha256(yol.read_bytes()).digest() != hashlib.sha256((SABLON / alt).read_bytes()).digest()
        ):
            farklar.append({"tur": "sablon_degismis", "t": None, "metin": alt,
                            "ayrinti": "Bölümün şablon dosyası kanonik kopyayla eşleşmiyor"})
    return farklar


def referans_kur(bolum, hedef):
    def veri_kopyala(alt, *, zorunlu=False):
        kaynak, durum = duz_girdi(bolum, alt)
        if durum is None:
            if zorunlu:
                raise ValueError(f"Referans girdisi bulunamadı: {alt}")
            return
        hedef_yol = hedef / alt
        if stat.S_ISDIR(durum.st_mode):
            if Path(alt).parts[0] != "fonts":
                raise ValueError(f"Referans girdisi dosya olmalıdır: {alt}")
            hedef_yol.mkdir(parents=True, exist_ok=True)
            for girdi in kaynak.iterdir():
                veri_kopyala(Path(alt) / girdi.name, zorunlu=True)
        else:
            if alt == "fonts":
                raise ValueError("Referans fonts girdisi dizin olmalıdır")
            hedef_yol.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(kaynak, hedef_yol)

    for alt in REFERANS_VERISI:
        veri_kopyala(alt, zorunlu=alt.startswith("script/"))
    shutil.copyfile(SABLON / "index.html", hedef / "index.html")
    shutil.copytree(SABLON / "src", hedef / "src", ignore=shutil.ignore_patterns("*.test.mjs"))
    for ad in ("sahne.js", "kapak.js"):
        shutil.copyfile(SABLON / "notr" / ad, hedef / "src" / ad)


def sablon_metinleri(zamanlama, kanal):
    dil = kanal["profil"].get("dil", "en")

    def buyut(metin):
        if dil.lower().split("-")[0] in ("tr", "az"):
            metin = metin.translate(str.maketrans("iı", "İI"))
        return metin.upper()

    program = buyut(kanal["program_adi"])
    return {
        **{f"narration-{satir['id']}": satir["text"] for satir in zamanlama["lines"]},
        "prog": program, "kunye": buyut(kanal["kapanis_kunyesi"]), "kunye-program": program,
        "kunye-isaret": (kanal.get("marka") or {}).get("logo_yazisi") or "",
    }


@dataclass(frozen=True)
class YaziKutusu:
    id: str
    metin: str
    bolge: tuple[float, float, float, float]
    gec: bool = False

    @property
    def tur(self):
        if self.id.startswith("narration-") or re.fullmatch(r"s\d+[\w.-]*", self.id):
            return "anlatim"
        if self.id.startswith(("prog", "rozet")):
            return "rozet"
        if self.id.startswith(("kunye-isaret", "logo")):
            return "logo"
        if (self.id.startswith("kunye") and not self.id.startswith("kunye-program")) or self.id == "sig":
            return "kunye"
        return "baslik"


def texts_kutulari(kutular, kare, metinler):
    if not isinstance(kutular, list):
        raise ValueError("TEXTS kutu dizisi geçersiz")
    w, h = (sayi(kare[alan]) for alan in ("w", "h"))
    sonuc = {}
    for kutu in kutular:
        kimlik = kutu["id"]
        if not isinstance(kimlik, str) or not kimlik or kimlik in sonuc:
            raise ValueError(f"Geçersiz ya da yinelenen TEXTS kimliği: {kimlik}")
        if metinler is not None and kimlik not in metinler:
            raise ValueError(f"Bilinmeyen şablon TEXTS kimliği: {kimlik}")
        metin = metinler[kimlik] if metinler is not None else kutu["text"]
        gec = kutu.get("pass", False) if metinler is None else False
        if not isinstance(metin, str) or not isinstance(gec, bool):
            raise ValueError(f"Geçersiz TEXTS metni veya pass değeri: {kimlik}")
        x0, y0, x1, y1 = (sayi(kutu[alan]) for alan in ("x0", "y0", "x1", "y1"))
        if not x0 < x1 or not y0 < y1:
            raise ValueError(f"Geçersiz TEXTS kutusu: {kimlik}")
        # Referans rasteri ve pay aynı oranda küçülür; Vision da normalize koordinat döndürür.
        sonuc[kimlik] = YaziKutusu(kimlik, metin, (
            (x0 - KUTU_PAYI_PX) / w, (y0 - KUTU_PAYI_PX) / h,
            (x1 + KUTU_PAYI_PX) / w, (y1 + KUTU_PAYI_PX) / h,
        ), gec)
    return list(sonuc.values())


def texts_kayitlari(bolum, zamanlar, dizin, kare, metinler, *, timeout):
    w, h = kare["w"], kare["h"]
    zaman_dosyasi = dizin.parent / "zamanlar.json"
    zaman_dosyasi.write_text(json.dumps(zamanlar), encoding="utf-8")
    argv = ["node", str(TEXTS_ARACI), str(bolum), "--times", str(zaman_dosyasi),
            "--out", str(dizin), "--size", f"{w}x{h}"]
    if metinler is not None:
        argv.append("--kare")
    subprocess.run(argv, capture_output=True, check=True, timeout=timeout)
    kayitlar = json_oku(dizin / "texts.json")
    if not isinstance(kayitlar, list) or [k["t"] for k in kayitlar] != zamanlar:
        raise ValueError("TEXTS kare sırası video örnekleriyle eşleşmedi")
    return [texts_kutulari(k["kutular"], kare, metinler) for k in kayitlar]


def referans_karelerini_olcekle(kaynak, dizin, adet, boyut, *, timeout):
    hedef = dizin / "referans-%06d.png"
    subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-threads", "2", "-protocol_whitelist", "file",
         "-start_number", "0", "-i", str(kaynak / "kare_%d.png"), "-frames:v", str(adet),
         "-filter_threads", "2", "-vf", ocr_olcegi(boyut), "-threads", "2", "-start_number", "0", str(hedef)],
        capture_output=True, check=True, timeout=timeout,
    )
    yollar = sorted(dizin.glob("referans-*.png"))
    if len(yollar) != adet or any(not yol.stat().st_size for yol in yollar):
        raise ValueError("Referans kareleri video örnekleriyle eşleşmedi")
    return yollar


AYRAC = re.compile(r"[•·|]")


@lru_cache(maxsize=4096)
def ayrac_baglamlari(beklenen):
    baglamlar = []
    for ayirac in AYRAC.finditer(beklenen):
        sol = ocr_sozcukleri(beklenen[:ayirac.start()])
        sag = ocr_sozcukleri(beklenen[ayirac.end():])
        if sol and sag:
            # Only consume an OCR glyph between the approved neighbors (or at a clipped edge).
            a, b = re.escape(sol[-1]), re.escape(sag[0])
            aday = r"[^\w]*(?:[NYS][^\w]*)*?"
            baglamlar.append(re.compile(
                rf"(?<!\w)({a})({aday})(?={b}(?!\w)|$)|^({aday})(?={b}(?!\w))", re.IGNORECASE,
            ))
    return baglamlar


def okuma_tokenleri(beklenen, okunan):
    for desen in ayrac_baglamlari(beklenen):
        if any((es[2] or es[3] or "").strip().upper() not in ("", "•", "·", "*", "-", ".", "+", "|", "N", "Y", "S")
               for es in desen.finditer(okunan)):
            return ()
        okunan = desen.sub(lambda es: (es[1] or "") + " ", okunan)
    return ocr_sozcukleri(okunan)


def ifade_tokenleri(beklenen):
    return ocr_sozcukleri(AYRAC.sub(" ", beklenen))


def kesisim_orani(kutu, bolge):
    x, y, w, h = kutu
    x0, y0, x1, y1 = bolge
    return max(0, min(x + w, x1) - max(x, x0)) * max(0, min(y + h, y1) - max(y, y0)) / (w * h)


def kutulara_ayir(satirlar, kutular):
    gruplar = defaultdict(list)
    disarida = []
    for guven, metin, konum in satirlar:
        if not ocr_sozcukleri(metin):
            continue
        oran, kimlik = max(((kesisim_orani(konum, k.bolge), k.id) for k in kutular),
                          default=(0, ""), key=lambda aday: aday[0]) if konum is not None else (0, "")
        if oran + 1e-9 >= 0.5:
            gruplar[kimlik].append((konum, metin, guven))
        else:
            disarida.append((guven, metin, konum))
    for kimlik, satirlar in gruplar.items():
        # Keep alternative OCR observations of the same ink separate. Join other lines in reading order.
        grup, konumlar = [], []
        gruplar[kimlik] = birlesik = []
        for konum, metin, guven in okuma_sirasi(satirlar):
            if any(cakisiyor_mu(konum, onceki) and
                   min(konum[1] + konum[3], onceki[1] + onceki[3]) - max(konum[1], onceki[1])
                   > min(konum[3], onceki[3]) / 2 for onceki in konumlar):
                birlesik.append((" ".join(m for m, _ in grup), min(g for _, g in grup)))
                grup, konumlar = [], []
            grup.append((metin, guven))
            konumlar.append(konum)
        birlesik.append((" ".join(m for m, _ in grup), min(g for _, g in grup)))
    return gruplar, disarida


def ekle_kapsam(hedef, okuma):
    for kumeye, konumlar in zip(hedef, okuma):
        kumeye.update(konumlar)


def okumalardan_kapsam(ifade, okumalar, dil):
    kapsam = set(), set()
    for okuma in okumalar:
        # A longer approved reading can contain the complete (possibly partial) reference reading.
        if bitisik_okuma(okuma, ifade, dil, birebir=True) is not None:
            return set(range(len(ifade))), {(i, j) for i, s in enumerate(ifade)
                                             for j, h in enumerate(glifler(s)) if h.isalnum()}
        if (es := bitisik_okuma(ifade, okuma, dil, birebir=True)) is not None:
            ekle_kapsam(kapsam, es)
        else:
            # Different OCR line splits or edge crops can leave just one reference word in common.
            adetler = Counter(sozcugu_katla(s, dil) for s in okuma)
            for i, sozcuk in enumerate(ifade):
                katli = sozcugu_katla(sozcuk, dil)
                if adetler[katli] > 0:
                    adetler[katli] -= 1
                    ekle_kapsam(kapsam, ({i}, {(i, j) for j, h in enumerate(glifler(sozcuk)) if h.isalnum()}))
    return kapsam


def karede_eksik_sozcukler(ifade, okumalar, dil, anlatim):
    adetler = Counter()
    for okuma in okumalar:
        # Overlapping OCR alternatives must not count the same word twice.
        adetler |= Counter(sozcugu_katla(s, dil) for s in okuma)
    eksik = []
    for sozcuk in ifade:
        katli = sozcugu_katla(sozcuk, dil)
        if adetler[katli] > 0:
            adetler[katli] -= 1
        else:
            eksik.append(sozcuk)
    if eksik and (anlatim or any(korumali_sozcuk(s, dil) for s in eksik)
                  or ifade_eksigi(ifade, okumalardan_kapsam(ifade, okumalar, dil), dil, anlatim=False)):
        return eksik
    return []


@dataclass
class KutuPenceresi:
    ilk_zaman: float
    kutu: YaziKutusu
    onayli_kapsam: tuple[set, set] = field(default_factory=lambda: (set(), set()))
    referans_okundu: bool = False


def bos_a2():
    return {tur: {"kare": 0, "ayni_okuma": 0, "oran": None} for tur in A2_TURLERI}


def referansla_denetle(okunan, zamanlar, kutular, alanlar, *, referans=None, sahne_metinleri=(), dil="en"):
    ajan_satirlari, ref_satirlari = defaultdict(list), defaultdict(list)
    for hedef, kaynak in ((ajan_satirlari, okunan), (ref_satirlari, referans or ())):
        for kare, guven, metin, konum in kaynak:
            hedef[kare].append((guven, metin, konum))

    fark = referans is not None
    a2 = bos_a2()
    nedenler, uyarilar, pencereler = [], [], {}
    for kare, t in zamanlar.items():
        kare_kutulari = kutular[kare]
        ajan, disarida = kutulara_ayir(ajan_satirlari[kare], kare_kutulari)
        ref, _ = kutulara_ayir(ref_satirlari[kare], kare_kutulari)
        for kutu in kare_kutulari:
            beklenen = ifade_tokenleri(kutu.metin)
            anahtar = (kutu.id, kutu.metin)
            if (fark or not kutu.gec) and anahtar not in pencereler:
                pencereler[anahtar] = KutuPenceresi(t, kutu)
            pencere = pencereler[anahtar] if fark or not kutu.gec else None
            ref_okuma = [m for m, _ in ref[kutu.id]]
            ajan_okumalari = set()
            if fark:
                a2[kutu.tur]["kare"] += 1
                if [sozcukler(m, dil) for m, _ in ajan[kutu.id]] == [sozcukler(m, dil) for m in ref_okuma]:
                    a2[kutu.tur]["ayni_okuma"] += 1
                pencere.referans_okundu |= bool(ref_okuma)
                for metin in ref_okuma:
                    tokenler = okuma_tokenleri(kutu.metin, metin)
                    eslesme = bitisik_okuma(beklenen, tokenler, dil)
                    if eslesme is not None:
                        ekle_kapsam(pencere.onayli_kapsam, eslesme)
            for metin, guven in ajan[kutu.id]:
                tokenler = okuma_tokenleri(kutu.metin, metin)
                onay = bitisik_okuma(beklenen, tokenler, dil)
                ayni = any(
                    metin.casefold().split() == m.casefold().split()
                    or (bool(tokenler) and bitisik_okuma(ocr_sozcukleri(m), ocr_sozcukleri(metin), dil,
                                                         birebir=True) is not None)
                    for m in ref_okuma
                )
                if ayni or (onay is not None and guven >= ASGARI_GUVEN):
                    if fark:
                        ajan_okumalari.add(tokenler or ocr_sozcukleri(metin))
                    elif pencere is not None and onay is not None:
                        ekle_kapsam(pencere.onayli_kapsam, onay)
                elif not kutu.metin or guven >= ASGARI_GUVEN or sum(h.isalpha() for h in metin) >= 4:
                    nedenler.append({"tur": "onaysiz", "t": t, "metin": metin,
                                    "ayrinti": "Bindirmede onaysız yazı"})
            if fark:
                for metin in ref_okuma:
                    ifade = okuma_tokenleri(kutu.metin, metin) or ocr_sozcukleri(metin)
                    eksik = karede_eksik_sozcukler(ifade, ajan_okumalari, dil, kutu.tur == "anlatim")
                    if eksik:
                        nedenler.append({"tur": "eksik_cumle", "t": t, "metin": metin,
                                         "ayrinti": "ajan bindirmeyi örtmüş olabilir: " + ", ".join(eksik)})
        for guven, metin, konum in disarida:
            if guven < ASGARI_GUVEN and sum(h.isalpha() for h in metin) < 4:
                continue
            alan = alanlar.get("sahne_metin", alanlar["metin"])
            if konum is not None and any(alanla_cakisiyor_mu(konum, k.bolge) for k in kare_kutulari):
                nedenler.append({"tur": "onaysiz", "t": t, "metin": metin,
                                 "ayrinti": "Ajan yazısı bindirmeye taşıyor"})
            elif guven < ASGARI_GUVEN or not any(
                bitisik_okuma(ifade_tokenleri(asli), okuma_tokenleri(asli, metin), dil) is not None
                for asli in sahne_metinleri
            ):
                nedenler.append({"tur": "onaysiz", "t": t, "metin": metin,
                                 "ayrinti": "Belirsiz yazı" if guven < GUVEN_ESIGI else "Onaysız yazı"})
            alan_hatasi_ekle(nedenler, t, metin, konum, alan)

    for pencere in pencereler.values():
        t, kutu = pencere.ilk_zaman, pencere.kutu
        anlatim = kutu.tur == "anlatim"
        if fark and anlatim and not pencere.referans_okundu:
            raise ValueError(f"referans render okunamadı: {kutu.id}")
        if kutu.metin:
            eksik = ifade_eksigi(ifade_tokenleri(kutu.metin), pencere.onayli_kapsam, dil, anlatim)
            if eksik and fark:
                uyarilar.append({"tur": "sablon_ocr", "id": kutu.id, "eksik": eksik})
            elif eksik:
                nedenler.append({"tur": "eksik_cumle", "t": t, "metin": kutu.metin, "ayrinti": eksik})
    if fark and not referans:
        raise ValueError("referans render okunamadı")
    for sayim in a2.values():
        if sayim["kare"]:
            sayim["oran"] = sayim["ayni_okuma"] / sayim["kare"]
    return nedenler, a2, uyarilar


def kapak_denetimi(okunan, kare, izinli, sahne, alanlar, profil, dil):
    alan = alanlar.get("kapak_metin", alanlar["metin"])
    gruplar = defaultdict(list)
    for satir in sahne:
        if satir["kapak"]:
            bolge = bolge_oku(satir["kapak_bolge"], profil["kare"]) if "kapak_bolge" in satir else alan
            # Existing covers group title rows and artist/year rows in reading order.
            tur = "artist" if satir["kind"] == "year" else satir["kind"]
            anahtar = (tur, "" if tur in ("title", "artist") else satir["id"], satir["t0"], satir["t1"], bolge)
            gruplar[anahtar].append(satir["text"])
    metinler = dict.fromkeys([*((m, alan) for m in izinli),
                             *((" ".join(m), anahtar[-1]) for anahtar, m in gruplar.items())])
    if not metinler:
        raise ValueError("Onaylı kapak metni bulunamadı")
    ogeler = [BeklenenOge(metin, bolge, (0, 0), (0, 1), (1, 1)) for metin, bolge in metinler]
    return denetle(okunan, {kare: 0}, [], alanlar, kapak=kare, kapak_ogeleri=ogeler, dil=dil)


def kalan_sure(baslama, butce):
    kalan = butce - (perf_counter() - baslama)
    if kalan <= 0:
        raise subprocess.TimeoutExpired("OCR", butce)
    return kalan


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", nargs="?", type=Path)
    parser.add_argument("lines", nargs="?", type=Path)
    parser.add_argument("--izinli", type=Path, help="onaylı kapak metinleri ve eski girdilerde isteğe bağlı logo metni")
    parser.add_argument("--kanal", type=Path)
    parser.add_argument("--bolum", type=Path, help="bölüm dizininden video, kapak ve onaylı metinleri oku")
    parser.add_argument("--kip", choices=("fark", "texts"))
    parser.add_argument("--dil", choices=("en", "tr"))
    args = parser.parse_args(argv)
    dosya_argumanlari = (args.video, args.lines, args.izinli, args.kanal)
    if (args.bolum is not None and any(dosya_argumanlari)) or (args.bolum is None and not all(dosya_argumanlari)):
        parser.error("--bolum veya video lines --izinli --kanal verilmelidir")
    baslama = perf_counter()
    kare_sayisi, nedenler, uyarilar = 0, [], []
    dusuk_guven_sayisi = 0
    kod, hata_nedeni, kip, a2 = 2, None, None, None
    try:
        if args.bolum is not None:
            bolum = args.bolum.absolute()
            if not bolum.is_dir() or bolum.is_symlink():
                raise ValueError("Bölüm düz bir dizin olmalıdır")
            kip = kip_sec(bolum, args.kip)
            if kip == "fark":
                nedenler = sablon_farklari(bolum)
                if nedenler:
                    kod = 1
                for alt in (*REFERANS_VERISI, "script/texts.json", "src/sahne.js", "src/kapak.js", ".ajan-kodu"):
                    duz_girdi(bolum, alt)
            if not nedenler:
                video, zamanlama, kanal, izinli, ekran_yazilari = bolum_girdileri(bolum)
        else:
            if args.kip is not None:
                raise ValueError("--kip yalnız --bolum ile kullanılabilir")
            for dosya in dosya_argumanlari:
                for yol in (dosya.absolute(), dosya.resolve()):
                    for ust in yol.parents:
                        if kip_sec(ust, None) == "fark":
                            raise ValueError("Ajan kodlu veya şablonlu bölüm --bolum ile denetlenmelidir")
            video, zamanlama, kanal = args.video.resolve(), json_oku(args.lines), json_oku(args.kanal)
            izinli, logo = izinleri_oku(json_oku(args.izinli))

        if not nedenler:
            alanlar = guvenli_alanlar(kanal["profil"])
            dil = args.dil or kanal.get("dil") or kanal["profil"].get("dil", "en")
            kapak = video.with_name("cover.jpg")
            if not kapak.is_file():
                raise ValueError("kapak bulunamadı")
            if kip:
                video_sure, zamanlar, fps = video_bilgisi(video, fps_ile=True)
                zamanlar = [render_zamani(t, fps) for t in zamanlar]
                if kip == "fark" and any(t != i / fps for i, t in enumerate(zamanlar)):
                    raise ValueError("Video kare sırası sabit render ızgarasına uymuyor")
                ogeler = []
            else:
                video_sure, zamanlar = video_bilgisi(video)
                ogeler, kapak_ogeleri = beklenen_ekran(zamanlama, kanal, izinli, logo, None, [],
                                                       video_sure, alanlar)
            secilen = ornekler(zamanlama, video_sure, zamanlar, ogeler)
            gecis_sayisi = 2 if kip == "fark" else 1
            hedef_sure = gecis_sayisi * OCR_HEDEF_SN * video_sure / OCR_HEDEF_VIDEO_SN
            zaman_asimi = gecis_sayisi * max(OCR_ASGARI_ZAMAN_ASIMI_SN, OCR_ZAMAN_ASIMI_CARPANI * video_sure)
            with TemporaryDirectory(prefix="bolum-ocr-") as gecici:
                dizin = Path(gecici)
                if kip:
                    referans_cikti = dizin / "texts"
                    render_zamanlari = [zamanlar[i] for i in secilen]
                    if kip == "fark":
                        referans_bolum = dizin / "referans"
                        referans_kur(bolum, referans_bolum)
                        metinler = sablon_metinleri(zamanlama, kanal)
                    else:
                        referans_bolum, metinler = bolum, None
                    kutu_kareleri = texts_kayitlari(referans_bolum, render_zamanlari, referans_cikti,
                                                   kanal["profil"]["kare"], metinler,
                                                   timeout=kalan_sure(baslama, zaman_asimi))
                referans = None
                for boyut, butce in ((1080, hedef_sure), (540, zaman_asimi)):
                    try:
                        kareler, kapak_karesi = ocr_dosyalarini_hazirla(video, kapak, secilen, dizin / str(boyut), boyut)
                        kare_sayisi = len(kareler) + 1
                        okunan = kareleri_oku([*kareler.values(), kapak_karesi], kutulu=True,
                                             timeout=kalan_sure(baslama, butce))
                        if okunan is None:
                            raise ValueError("Vision çalıştırıcısı bulunamadı")
                        if kip == "fark":
                            ref_png = referans_karelerini_olcekle(referans_cikti, dizin / str(boyut), len(kareler),
                                                                 boyut, timeout=kalan_sure(baslama, butce))
                            ref_okuma = kareleri_oku(ref_png, kutulu=True, timeout=kalan_sure(baslama, butce))
                            if ref_okuma is None:
                                raise ValueError("Referans için Vision çalıştırıcısı bulunamadı")
                            yol_eslemesi = dict(zip(ref_png, kareler.values()))
                            referans = [(yol_eslemesi[yol], g, m, k) for yol, g, m, k in ref_okuma]
                        break
                    except subprocess.TimeoutExpired:
                        if boyut == 540:
                            raise
                dusuk_guven_sayisi = sum(guven < ASGARI_GUVEN for _, guven, _, _ in okunan)
                if kip:
                    kare_zamanlari = dict(zip(kareler.values(), render_zamanlari))
                    kutular = dict(zip(kareler.values(), kutu_kareleri))
                    nedenler, a2, uyarilar = referansla_denetle(
                        okunan, kare_zamanlari, kutular, alanlar, referans=referans,
                        sahne_metinleri=[s["text"] for s in ekran_yazilari], dil=dil,
                    )
                    nedenler.extend(kapak_denetimi(okunan, kapak_karesi, izinli, ekran_yazilari, alanlar,
                                                      kanal["profil"], dil))
                else:
                    kare_zamanlari = {yol: zamanlar[i] for i, yol in kareler.items()}
                    kare_zamanlari[kapak_karesi] = 0
                    nedenler = denetle(okunan, kare_zamanlari, ogeler, alanlar,
                                       kapak=kapak_karesi, kapak_ogeleri=kapak_ogeleri, dil=dil)
                kod = int(bool(nedenler) and kip != "texts")
    except subprocess.CalledProcessError as hata:
        hata_nedeni = hata.stderr.decode(errors="replace").strip() if hata.stderr else f"araç çıkışı {hata.returncode}"
    except subprocess.TimeoutExpired:
        hata_nedeni = "Araç zaman aşımına uğradı"
    except (OSError, subprocess.SubprocessError, ValueError, TypeError, KeyError, OverflowError,
            AttributeError, ZeroDivisionError) as hata:
        hata_nedeni = str(hata)
    if hata_nedeni:
        kod = 2
        print(f"OCR yapılamadı: {hata_nedeni}", file=sys.stderr)
    rapor = {"gecti": kod == 0 and not nedenler, "nedenler": nedenler, "kare_sayisi": kare_sayisi,
             "dusuk_guven_sayisi": dusuk_guven_sayisi, "sure_sn": round(perf_counter() - baslama, 3)}
    if kip:
        rapor.update(kip=kip, gecit=kip == "fark")
        if kip == "texts":
            rapor["bilgi"] = True
        else:
            rapor["a2"] = a2 if a2 is not None else bos_a2()
            rapor["uyarilar"] = uyarilar
    if hata_nedeni:
        rapor["hata"] = hata_nedeni
    print(json.dumps(rapor, ensure_ascii=False))
    return kod


if __name__ == "__main__":
    raise SystemExit(main())
