"""Yapım karelerindeki yazıyı onaylı metin, zamanlama ve kanal profiliyle denetler."""

import argparse
from bisect import bisect_left
from collections import defaultdict
from dataclasses import dataclass
from functools import lru_cache
from fractions import Fraction
import hashlib
from itertools import accumulate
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
TEXTS_ARACI = DEPO / "animasyon/lemo-opuscar/core/render/texts.mjs"
KUTU_PAYI_PX = 14
TURKCE_KUCUK = str.maketrans("İI", "iı")
HARF_KARISIMLARI = frozenset("ıil!|")
AZAMI_OGE_GECISI = 0.8
AZAMI_GECIS_ORANI = 0.2
KATMAN_BLOK = 16
KATMAN_KUCUK_OLCEK = 8
KATMAN_DEGISIM_ESIGI = 59 / 256  # Deneme sahnesinden yeniden kodlanan sabit karelerde ölçülen en büyük blok ortalaması.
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


def kare_cikar(kaynak, zaman, hedef, boyut=1080, *, timeout=30):
    # Seeking on a still image can discard its only frame even at time zero.
    konum = ["-ss", f"{zaman:.6f}"] if zaman > 0 else []
    subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-threads", "2", *konum,
         "-protocol_whitelist", "file", "-i", str(kaynak), "-map", "0:v:0", "-frames:v", "1",
         *(["-vf", ocr_olcegi(boyut)] if boyut is not None else []), "-filter_threads", "2",
         "-threads", "2", str(hedef)],
        capture_output=True, check=True, timeout=timeout,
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


def video_kareleri_cikar(video, secilen, dizin, boyut=1080, *, timeout=90):
    # Tek geçişte kaynak kare numarasını seç; arama yuvarlaması komşu kareyi getirmesin.
    filtre = f"select='{kare_secim_filtresi(secilen)}'"
    if boyut is not None:
        filtre += f",{ocr_olcegi(boyut)}"
    try:
        subprocess.run(
            ["ffmpeg", "-nostdin", "-v", "error", "-threads", "2", "-protocol_whitelist", "file", "-i", str(video),
             "-map", "0:v:0", "-filter_threads", "2", "-vf", filtre,
             "-fps_mode", "passthrough", "-threads", "2", "-start_number", "0", str(dizin / "ocr-%06d.jpg")],
            capture_output=True, check=True, timeout=timeout,
        )
    except subprocess.CalledProcessError as hata:
        # Some ffmpeg filter errors echo the entire randomly selected frame expression.
        raise ValueError(f"Örnek video kareleri çıkarılamadı (ffmpeg çıkış {hata.returncode})") from hata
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


SAHNE_TURLERI = ('title', 'artist', 'year', 'sign', 'screen')


def bolum_girdileri(bolum, *, katman=False):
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
        if katman:
            ekran_yazilari = [s for s in onayli if s.get("kind") in SAHNE_TURLERI]
            metin_listesi([s["text"] for s in ekran_yazilari])
        else:
            zamanlar = {s["id"]: s for s in zamanlama["lines"]}
            ekran_yazilari = ekran_girdileri(onayli, zamanlar)
        zamanlama = {**zamanlama, "lines": [s for s in zamanlama["lines"] if s.get("kind", "narration") == "narration"]}
    return video, zamanlama, kanal, dolu_metinler([anlatim.get("baslik")]), ekran_yazilari


def ekran_girdileri(metinler, zamanlar):
    yazilar = []
    for satir in metinler:
        tur = satir.get("kind")
        if tur not in SAHNE_TURLERI:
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


def ocr_dosyalarini_hazirla(video, kapak, secilen, dizin, boyut, *, timeout=None):
    baslama = perf_counter() if timeout is not None else None
    dizin.mkdir()
    video_suresi = {} if timeout is None else {"timeout": min(90, kalan_sure(baslama, timeout))}
    kareler = dict(zip(secilen, video_kareleri_cikar(video, secilen, dizin, boyut, **video_suresi)))
    kapak_karesi = dizin / "kapak.jpg"
    kapak_suresi = {} if timeout is None else {"timeout": min(30, kalan_sure(baslama, timeout))}
    kare_cikar(kapak, 0, kapak_karesi, boyut, **kapak_suresi)
    return kareler, kapak_karesi


def yol_durumu(yol):
    try:
        return yol.lstat()
    except FileNotFoundError:
        return None


def kip_sec(bolum):
    src = yol_durumu(bolum / "src")
    if src and stat.S_ISLNK(src.st_mode):
        raise ValueError("src sembolik bağ olamaz")
    ajan = yol_durumu(bolum / ".ajan-kodu") is not None
    sablon = yol_durumu(bolum / "src/sahne.js") is not None
    return "katman" if ajan or sablon else "texts"


def duz_girdi(kok, goreli):
    """Her bileşeni lstat ile doğrula; eksik son yol isteğe bağlı olabilir."""
    yol, durum = kok, None
    alt = Path(goreli)
    parcalar = alt.parts
    if alt.is_absolute() or not parcalar or ".." in parcalar:
        raise ValueError("OCR girdisi bölüm içi yol olmalıdır")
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


def texts_kutulari(kutular, kare):
    if not isinstance(kutular, list):
        raise ValueError("TEXTS kutu dizisi geçersiz")
    w, h = (sayi(kare[alan]) for alan in ("w", "h"))
    sonuc = {}
    for kutu in kutular:
        kimlik = kutu["id"]
        if not isinstance(kimlik, str) or not kimlik or kimlik in sonuc:
            raise ValueError(f"Geçersiz ya da yinelenen TEXTS kimliği: {kimlik}")
        metin = kutu["text"]
        gec = kutu.get("pass", False)
        if not isinstance(metin, str) or not isinstance(gec, bool):
            raise ValueError(f"Geçersiz TEXTS metni veya pass değeri: {kimlik}")
        x0, y0, x1, y1 = (sayi(kutu[alan]) for alan in ("x0", "y0", "x1", "y1"))
        if not x0 < x1 or not y0 < y1:
            raise ValueError(f"Geçersiz TEXTS kutusu: {kimlik}")
        # Vision kutuları normalize koordinatlarla döner.
        sonuc[kimlik] = YaziKutusu(kimlik, metin, (
            (x0 - KUTU_PAYI_PX) / w, (y0 - KUTU_PAYI_PX) / h,
            (x1 + KUTU_PAYI_PX) / w, (y1 + KUTU_PAYI_PX) / h,
        ), gec)
    return list(sonuc.values())


def texts_kayitlari(bolum, zamanlar, dizin, kare, *, timeout):
    w, h = kare["w"], kare["h"]
    zaman_dosyasi = dizin.parent / "zamanlar.json"
    zaman_dosyasi.write_text(json.dumps(zamanlar), encoding="utf-8")
    argv = ["node", str(TEXTS_ARACI), str(bolum), "--times", str(zaman_dosyasi),
            "--out", str(dizin), "--size", f"{w}x{h}"]
    subprocess.run(argv, capture_output=True, check=True, timeout=timeout)
    kayitlar = json_oku(dizin / "texts.json")
    if not isinstance(kayitlar, list) or [k["t"] for k in kayitlar] != zamanlar:
        raise ValueError("TEXTS kare sırası video örnekleriyle eşleşmedi")
    return [texts_kutulari(k["kutular"], kare) for k in kayitlar]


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


def texts_denetle(okunan, zamanlar, kutular, alanlar, *, sahne_metinleri=(), dil="en"):
    satirlar = defaultdict(list)
    for kare, guven, metin, konum in okunan:
        satirlar[kare].append((guven, metin, konum))

    nedenler, pencereler = [], {}
    for kare, t in zamanlar.items():
        kare_kutulari = kutular[kare]
        gruplar, disarida = kutulara_ayir(satirlar[kare], kare_kutulari)
        for kutu in kare_kutulari:
            beklenen = ifade_tokenleri(kutu.metin)
            pencere = None
            if not kutu.gec:
                pencere = pencereler.setdefault((kutu.id, kutu.metin), (t, kutu, (set(), set())))
            for metin, guven in gruplar[kutu.id]:
                onay = bitisik_okuma(beklenen, okuma_tokenleri(kutu.metin, metin), dil)
                if onay is not None and guven >= ASGARI_GUVEN:
                    if pencere is not None:
                        ekle_kapsam(pencere[2], onay)
                elif not kutu.metin or guven >= ASGARI_GUVEN or sum(h.isalpha() for h in metin) >= 4:
                    nedenler.append({"tur": "onaysiz", "t": t, "metin": metin, "ayrinti": "Bindirmede onaysız yazı"})
        for guven, metin, konum in disarida:
            if guven < ASGARI_GUVEN and sum(h.isalpha() for h in metin) < 4:
                continue
            alan = alanlar.get("sahne_metin", alanlar["metin"])
            if konum is not None and any(alanla_cakisiyor_mu(konum, k.bolge) for k in kare_kutulari):
                nedenler.append({"tur": "onaysiz", "t": t, "metin": metin, "ayrinti": "Ajan yazısı bindirmeye taşıyor"})
            elif guven < ASGARI_GUVEN or not any(
                bitisik_okuma(ifade_tokenleri(asli), okuma_tokenleri(asli, metin), dil) is not None
                for asli in sahne_metinleri
            ):
                nedenler.append({"tur": "onaysiz", "t": t, "metin": metin,
                                 "ayrinti": "Belirsiz yazı" if guven < GUVEN_ESIGI else "Onaysız yazı"})
            alan_hatasi_ekle(nedenler, t, metin, konum, alan)

    for t, kutu, kapsam in pencereler.values():
        if kutu.metin and (eksik := ifade_eksigi(ifade_tokenleri(kutu.metin), kapsam, dil, kutu.tur == "anlatim")):
            nedenler.append({"tur": "eksik_cumle", "t": t, "metin": kutu.metin, "ayrinti": eksik})
    return nedenler


def dosya_girdisi(bolum, alt):
    yol, durum = duz_girdi(bolum, alt)
    if durum is None or not stat.S_ISREG(durum.st_mode) or durum.st_nlink != 1:
        raise ValueError(f"OCR girdisi bulunamadı veya geçersiz: {alt}")
    return yol


def dosya_sha256(yol):
    with yol.open("rb") as kaynak:
        return hashlib.file_digest(kaynak, "sha256").hexdigest()


def katman_ornekleri(adet, fps):
    adim = max(1, math.floor(fps / 10))
    kayma = secrets.randbelow(adim)
    secilen = list(range(kayma, adet, adim))
    if not secilen or secilen[-1] != adet - 1:
        secilen.append(adet - 1)
    return secilen


def katman_kucuk_kareler(video, adet, boyut, *, timeout):
    import numpy as np

    w, h = (max(1, boyut[k] // KATMAN_KUCUK_OLCEK) for k in ("w", "h"))
    sonuc = subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-threads", "2", "-protocol_whitelist", "file",
         "-i", str(video), "-map", "0:v:0", "-filter_threads", "2",
         "-vf", f"scale={w}:{h}:flags=area,format=gray", "-fps_mode", "passthrough",
         "-frames:v", str(adet + 1), "-f", "rawvideo", "-pix_fmt", "gray", "-threads", "2", "-"],
        capture_output=True, check=True, timeout=timeout,
    )
    if len(sonuc.stdout) != adet * w * h:
        raise ValueError("Değişim taramasındaki sahne kare sayısı uyuşmuyor")
    return np.frombuffer(sonuc.stdout, dtype=np.uint8).reshape(adet, h, w)


def katman_degisen_ornekler(kareler, secilen):
    import numpy as np

    _, h, w = kareler.shape
    ys, xs = np.arange(0, h, KATMAN_BLOK), np.arange(0, w, KATMAN_BLOK)
    blok_alani = np.diff(np.r_[ys, h])[:, None] * np.diff(np.r_[xs, w])
    blok_esikleri = KATMAN_DEGISIM_ESIGI * blok_alani
    sonuc = [secilen[0]]
    for bas, son in zip(secilen, secilen[1:]):
        if son - bas > 1:
            onceki = kareler[bas].astype(np.int16)
            for i in range(bas + 1, son + 1):
                fark = np.abs(kareler[i] - onceki)
                toplam = np.add.reduceat(np.add.reduceat(fark, ys, axis=0), xs, axis=1)
                if np.any(toplam > blok_esikleri):
                    sonuc.extend(range(bas + 1, son))
                    break
        sonuc.append(son)
    return sonuc


KATMAN_OLUMSUZ_SOZCUKLER = frozenset(sozcukler(
    "not no never none nobody nothing neither nor without değil yok hiç asla olmayan olmadan"
))


def katman_onayli_kayit(metin, dil):
    ham = ifade_tokenleri(metin)
    olumsuz = tuple(
        katla(s) in KATMAN_OLUMSUZ_SOZCUKLER or sozcuk_katla(s).endswith("n't")
        or (dil == "tr" and turkce_sozcuk_katla(s).startswith("!"))
        for s in ham
    )
    return tuple(map(katla, ham)), olumsuz


def katman_satirlari_eslesir(satirlar, onayli):
    sozcukler = tuple(s for satir in satirlar for s in satir)
    for kayit, olumsuz in onayli:
        for bas in range(len(kayit) - len(sozcukler) + 1):
            son = bas + len(sozcukler)
            if ((bas == 0 or not olumsuz[bas - 1]) and (son == len(kayit) or not olumsuz[son])
                    and kayit[bas:son] == sozcukler):
                return True
    if len(satirlar) < 2:
        return False

    # Gruplar yalnız OCR satırı sınırında ayrılır ve her grup farklı bir tam kaydı kullanır.
    sinirlar = set(accumulate(map(len, satirlar)))

    @lru_cache(maxsize=None)
    def tam_kayitlara_ayir(bas, kullanilan):
        if bas == len(sozcukler):
            return True
        for i, (kayit, _) in enumerate(onayli):
            son = bas + len(kayit)
            if (i not in kullanilan and kayit and son in sinirlar and sozcukler[bas:son] == kayit
                    and tam_kayitlara_ayir(son, kullanilan | {i})):
                return True
        return False

    return tam_kayitlara_ayir(0, frozenset())


def sahne_denetle(okunan, zamanlar, kapak, alanlar, sahne_metinleri, dil, ret_dizini):
    from PIL import Image, ImageDraw

    nedenler, retler = [], defaultdict(list)
    onayli = [katman_onayli_kayit(metin, dil) for metin in sahne_metinleri]
    kare_okumalari = defaultdict(list)
    for kare, guven, metin, satir_kutusu, *ek_kutular in okunan:
        if sozcukler := tuple(map(katla, ifade_tokenleri(metin))):
            yazi_kutusu = (ek_kutular[0] if ek_kutular and ek_kutular[0] is not None else satir_kutusu)
            kare_okumalari[kare].append((satir_kutusu, guven, metin, sozcukler, yazi_kutusu))
    for kare, okumalar in kare_okumalari.items():
        t = None if kare == kapak else zamanlar[kare]
        alan = alanlar.get("sahne_metin", alanlar["metin"])
        if kare == kapak:
            alan = alanlar.get("kapak_metin", alan)
        # Satır kutuları, parçaların hizasını ve mevcut okuma sırasını korur.
        sirali = okuma_sirasi([s for s in okumalar if s[0] is not None])
        sirali.extend(s for s in okumalar if s[0] is None)
        if not katman_satirlari_eslesir([s[3] for s in sirali], onayli):
            if len(sirali) > 1:
                ayrinti = "Satırlar birlikte onaysız okunuyor"
            else:
                ayrinti = "Belirsiz yazı" if sirali[0][1] < GUVEN_ESIGI else "Onaysız yazı"
            bulgu = {"tur": "onaysiz", "t": t, "metin": " ".join(s[2] for s in sirali),
                     "ayrinti": ayrinti, "kare": None}
            nedenler.append(bulgu)
            retler[kare].extend((bulgu, s[4]) for s in sirali)
        for _, _, metin, _, yazi_kutusu in sirali:
            bulgular = []
            alan_hatasi_ekle(bulgular, t, metin, yazi_kutusu, alan)
            for bulgu in bulgular:
                bulgu["kare"] = None
                retler[kare].append((bulgu, yazi_kutusu))
            nedenler.extend(bulgular)

    if retler:
        ret_dizini.mkdir()
    # Save the cover first so its evidence remains available with a long rejected video.
    sirali = sorted(retler, key=lambda yol: yol != kapak)
    for sira, kare in enumerate(sirali[:20], 1):
        hedef = ret_dizini / f"{sira}.jpg"
        with Image.open(kare) as kaynak:
            resim = kaynak.convert("RGB")
            resim.thumbnail((360, 640))
            ciz = ImageDraw.Draw(resim)
            w, h = resim.size
            for bulgu, kutu in retler[kare]:
                if kutu is not None:
                    x, y, kw, kh = kutu
                    ciz.rectangle((math.floor(x * w), math.floor(y * h),
                                   min(w - 1, math.floor((x + kw) * w)),
                                   min(h - 1, math.floor((y + kh) * h))), outline="#ff0000", width=3)
                bulgu["kare"] = f"review/ocr-ret/{hedef.name}"
            resim.save(hedef, quality=85)
    return nedenler


def bindirme_denetle(bolum, zamanlama, dil, dizin, *, final=None, timeout=120):
    """Read trusted TEXTS crops, optionally from the exact corresponding final video frames."""
    from PIL import Image

    veri = json_oku(dosya_girdisi(bolum, "review/bindirme-texts.json"))
    kare = {"w": veri["w"], "h": veri["h"]}
    kayitlar = veri["ornekler"]
    fps = sayi(veri["fps"])
    if fps <= 0 or any(type(boyut) is not int or boyut < 1 for boyut in kare.values()):
        raise ValueError("Bindirme kare boyutu veya hızı geçersiz")
    if any(type(k["kare"]) is not int or k["kare"] < 0 for k in kayitlar):
        raise ValueError("Bindirme kare indeksi geçersiz")
    beklenen = {f"narration-{s['id']}": s for s in zamanlama["lines"]}
    eksik_idler = set(beklenen)
    dizin.mkdir()
    final_kareleri = {}
    if final is not None:
        indisler = sorted({k["kare"] for k in kayitlar if any(b["id"] in beklenen for b in k["kutular"])})
        if indisler:
            final_kareleri = dict(zip(indisler, video_kareleri_cikar(final, indisler, dizin, max(kare.values()))))
    kirpmalar, uyarilar = {}, []
    for kayit in kayitlar:
        indis = kayit["kare"]
        kutular = [k for k in texts_kutulari(kayit["kutular"], kare)
                   if k.metin and (final is None or k.tur == "anlatim")]
        if not kutular:
            continue
        try:
            kaynak = (final_kareleri[indis] if final is not None
                      else dosya_girdisi(bolum, f"review/bindirme-ocr/kare-{indis}.png"))
        except ValueError as hata:
            uyarilar.extend({"tur": "bindirme_ocr", "id": kutu.id, "eksik": str(hata)} for kutu in kutular)
            continue
        with Image.open(kaynak) as resim:
            for kutu in kutular:
                if kutu.id in beklenen:
                    satir = beklenen[kutu.id]
                    if satir["t0"] <= indis / fps < satir["t1"] and satir["text"] == kutu.metin:
                        eksik_idler.discard(kutu.id)
                x0, y0, x1, y1 = kutu.bolge
                kirpim = resim.crop((max(0, math.floor(x0 * resim.width)), max(0, math.floor(y0 * resim.height)),
                                     min(resim.width, math.ceil(x1 * resim.width)),
                                     min(resim.height, math.ceil(y1 * resim.height))))
                if kirpim.mode == "RGBA":
                    fon = Image.new("RGBA", kirpim.size, "#182338")
                    kirpim = Image.alpha_composite(fon, kirpim)
                yol = dizin / f"kutu-{len(kirpmalar)}.png"
                kirpim.convert("RGB").save(yol)
                kirpmalar[yol] = kutu

    uyarilar.extend({"tur": "bindirme_ocr", "id": kimlik, "eksik": "Kararlı anlatım örneği yok"}
                    for kimlik in sorted(eksik_idler))
    if not kirpmalar:
        return uyarilar or [{"tur": "bindirme_ocr", "id": "bindirme", "eksik": "Okunacak TEXTS örneği yok"}]
    okumalar = kareleri_oku(list(kirpmalar), kutulu=True, timeout=timeout)
    if okumalar is None:
        raise ValueError("Vision çalıştırıcısı bulunamadı")
    satirlar = defaultdict(list)
    for yol, guven, metin, konum in okumalar:
        if guven >= ASGARI_GUVEN and konum is not None:
            satirlar[yol].append((konum, metin))
    for yol, kutu in kirpmalar.items():
        ifade = ifade_tokenleri(kutu.metin)
        kapsam = set(), set()
        sirali = [(konum, tokenler, i) for i, (konum, metin) in enumerate(okuma_sirasi(satirlar[yol]))
                  if (tokenler := okuma_tokenleri(kutu.metin, metin))]
        # Coverage is measured per sampled crop using the same contiguous reading rules.
        for _, adaylar in okuma_adaylari((ifade,), sirali, dil):
            for _, okuma in adaylar:
                ekle_kapsam(kapsam, okuma)
        if eksik := ifade_eksigi(ifade, kapsam, dil, kutu.tur == "anlatim"):
            uyarilar.append({"tur": "bindirme_ocr", "id": kutu.id, "eksik": eksik})
    return uyarilar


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
    parser.add_argument("--kip", metavar="{katman,texts}")
    parser.add_argument("--dil", choices=("en", "tr"))
    args = parser.parse_args(argv)
    dosya_argumanlari = (args.video, args.lines, args.izinli, args.kanal)
    if (args.bolum is not None and any(dosya_argumanlari)) or (args.bolum is None and not all(dosya_argumanlari)):
        parser.error("--bolum veya video lines --izinli --kanal verilmelidir")
    baslama = perf_counter()
    kare_sayisi, nedenler, uyarilar = 0, [], []
    dusuk_guven_sayisi = 0
    kod, hata_nedeni, kip, sahne_sha256 = 2, None, None, None
    try:
        if args.kip == "fark":
            raise ValueError("Fark kipi kaldırıldı; şablonlu bölümde katman kipini kullanın")
        if args.kip not in (None, "katman", "texts"):
            raise ValueError("OCR kipi katman veya texts olmalıdır")
        if args.bolum is not None:
            bolum = args.bolum.absolute()
            if not bolum.is_dir() or bolum.is_symlink():
                raise ValueError("Bölüm düz bir dizin olmalıdır")
            kip = kip_sec(bolum)
            if args.kip is not None and args.kip != kip:
                raise ValueError(f"Bu bölümde {kip} kipi zorunludur")
            if kip == "katman":
                ret_dizini, durum = duz_girdi(bolum, "review/ocr-ret")
                if durum is not None:
                    if not stat.S_ISDIR(durum.st_mode):
                        raise ValueError("OCR ret yolu dizin olmalıdır")
                    shutil.rmtree(ret_dizini)
                video = dosya_girdisi(bolum, "review/sahne.mp4")
                kapak = dosya_girdisi(bolum, "review/kapak-sahne.png")
                for alt in ("script/kanal.json", "script/lines.json", "script/narration.json"):
                    dosya_girdisi(bolum, alt)
                duz_girdi(bolum, "script/texts.json")
                sahne_sha256 = dosya_sha256(video)
            if kip == "katman":
                _, zamanlama, kanal, izinli, ekran_yazilari = bolum_girdileri(bolum, katman=True)
            else:
                video, zamanlama, kanal, izinli, ekran_yazilari = bolum_girdileri(bolum)
        else:
            if args.kip is not None:
                raise ValueError("--kip yalnız --bolum ile kullanılabilir")
            for dosya in dosya_argumanlari:
                for yol in (dosya.absolute(), dosya.resolve()):
                    for ust in yol.parents:
                        if kip_sec(ust) == "katman":
                            raise ValueError("Ajan kodlu veya şablonlu bölüm --bolum ile denetlenmelidir")
            video, zamanlama, kanal = args.video.resolve(), json_oku(args.lines), json_oku(args.kanal)
            izinli, logo = izinleri_oku(json_oku(args.izinli))

        alanlar = guvenli_alanlar(kanal["profil"])
        dil = args.dil or kanal.get("dil") or kanal["profil"].get("dil", "en")
        if kip != "katman":
            kapak = video.with_name("cover.jpg")
            if not kapak.is_file():
                raise ValueError("kapak bulunamadı")
        if kip in ("katman", "texts"):
            video_sure, zamanlar, fps = video_bilgisi(video, fps_ile=True)
        else:
            video_sure, zamanlar = video_bilgisi(video)
        if kip == "texts":
            zamanlar = [render_zamani(t, fps) for t in zamanlar]
        ogeler = []
        if kip is None:
            ogeler, kapak_ogeleri = beklenen_ekran(zamanlama, kanal, izinli, logo, None, [], video_sure, alanlar)
        zaman_asimi = max(OCR_ASGARI_ZAMAN_ASIMI_SN, OCR_ZAMAN_ASIMI_CARPANI * video_sure)
        if kip == "katman":
            taban = katman_ornekleri(len(zamanlar), fps)
            kucuk = katman_kucuk_kareler(video, len(zamanlar), kanal["profil"]["kare"],
                                        timeout=kalan_sure(baslama, zaman_asimi))
            secilen = katman_degisen_ornekler(kucuk, taban)
            del kucuk
        else:
            secilen = ornekler(zamanlama, video_sure, zamanlar, ogeler)
        with TemporaryDirectory(prefix="bolum-ocr-") as gecici:
            dizin = Path(gecici)
            if kip == "texts":
                render_zamanlari = [zamanlar[i] for i in secilen]
                kutu_kareleri = texts_kayitlari(bolum, render_zamanlari, dizin / "texts", kanal["profil"]["kare"],
                                               timeout=kalan_sure(baslama, zaman_asimi))
            if kip == "katman":
                kareler, kapak_karesi = ocr_dosyalarini_hazirla(
                    video, kapak, secilen, dizin / "sahne", None, timeout=kalan_sure(baslama, zaman_asimi),
                )
                okunan = kareleri_oku([*kareler.values(), kapak_karesi], kutulu=True, yazi_kutulu=True, dil=dil,
                                     timeout=kalan_sure(baslama, zaman_asimi))
                if okunan is None:
                    raise ValueError("Vision çalıştırıcısı bulunamadı")
                kare_sayisi = len(kareler) + 1
            else:
                hedef_sure = OCR_HEDEF_SN * video_sure / OCR_HEDEF_VIDEO_SN
                for boyut, butce in ((1080, hedef_sure), (540, zaman_asimi)):
                    try:
                        kareler, kapak_karesi = ocr_dosyalarini_hazirla(video, kapak, secilen, dizin / str(boyut), boyut)
                        kare_sayisi = len(kareler) + 1
                        okunan = kareleri_oku([*kareler.values(), kapak_karesi], kutulu=True,
                                             timeout=kalan_sure(baslama, butce))
                        if okunan is None:
                            raise ValueError("Vision çalıştırıcısı bulunamadı")
                        break
                    except subprocess.TimeoutExpired:
                        if boyut == 540:
                            raise
            dusuk_guven_sayisi = sum(satir[1] < ASGARI_GUVEN for satir in okunan)
            kare_zamanlari = {yol: zamanlar[i] for i, yol in kareler.items()}
            sahne_metinleri = [s["text"] for s in ekran_yazilari] if kip else []
            if kip == "katman":
                if dosya_sha256(video) != sahne_sha256:
                    raise ValueError("Sahne videosu OCR sırasında değişti")
                nedenler = sahne_denetle(okunan, kare_zamanlari, kapak_karesi, alanlar, sahne_metinleri, dil, ret_dizini)
                kalan_sure(baslama, zaman_asimi)
                try:
                    uyarilar = bindirme_denetle(bolum, zamanlama, dil, dizin / "bindirme",
                                               timeout=kalan_sure(baslama, zaman_asimi))
                except (OSError, ValueError, TypeError, KeyError, OverflowError, subprocess.SubprocessError) as hata:
                    uyarilar = [{"tur": "bindirme_ocr", "id": "bindirme", "eksik": str(hata)}]
            elif kip == "texts":
                kutular = dict(zip(kareler.values(), kutu_kareleri))
                nedenler = texts_denetle(okunan, kare_zamanlari, kutular, alanlar, sahne_metinleri=sahne_metinleri, dil=dil)
                nedenler.extend(kapak_denetimi(okunan, kapak_karesi, izinli, ekran_yazilari, alanlar, kanal["profil"], dil))
            else:
                kare_zamanlari[kapak_karesi] = 0
                nedenler = denetle(okunan, kare_zamanlari, ogeler, alanlar,
                                   kapak=kapak_karesi, kapak_ogeleri=kapak_ogeleri, dil=dil)
            kod = int(bool(nedenler) and kip != "texts")
    except subprocess.CalledProcessError as hata:
        hata_nedeni = hata.stderr.decode(errors="replace").strip() if hata.stderr else f"araç çıkışı {hata.returncode}"
    except subprocess.TimeoutExpired:
        hata_nedeni = "Araç zaman aşımına uğradı"
    except (OSError, ImportError, subprocess.SubprocessError, ValueError, TypeError, KeyError, OverflowError,
            AttributeError, ZeroDivisionError) as hata:
        hata_nedeni = str(hata)
    if hata_nedeni:
        kod = 2
        print(f"OCR yapılamadı: {hata_nedeni}", file=sys.stderr)
    rapor = {"gecti": kod == 0 and not nedenler, "nedenler": nedenler, "kare_sayisi": kare_sayisi,
             "dusuk_guven_sayisi": dusuk_guven_sayisi, "sure_sn": round(perf_counter() - baslama, 3)}
    if kip:
        rapor.update(kip=kip, gecit=kip == "katman")
        if kip == "texts":
            rapor["bilgi"] = True
        else:
            rapor.update(uyarilar=uyarilar, sahne_sha256=sahne_sha256)
    if hata_nedeni:
        rapor["hata"] = hata_nedeni
    print(json.dumps(rapor, ensure_ascii=False))
    return kod


if __name__ == "__main__":
    raise SystemExit(main())
