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
def kirpik_parcalar(beklenen, okunan, dil, *, bastan, sondan):
    if korumali_sozcuk(beklenen, dil) or korumali_sozcuk(okunan, dil):
        return ()
    harfler, boy = glifler(beklenen), len(glifler(okunan))
    return tuple(
        set(range(bas, son))
        for bas in (range(len(harfler)) if bastan else (0,))
        for son in range(bas + max(1, boy - 1), min(len(harfler), bas + boy + 1) + 1)
        if (sondan or son == len(harfler)) and sozcuk_eslesir(harfler[bas:son], okunan, dil)
    )


@lru_cache(maxsize=4096)
def bitisik_okuma(beklenen, okunan, dil):
    # İç sözcükler tam olmalı. Yalnız parçanın iki ucu aynı sözcük içinde kırpılabilir.
    okumalar = []
    for bas in range(len(beklenen) - len(okunan) + 1):
        tam_sozcukler, karakterler = set(), set()
        for j, (asli, metin) in enumerate(zip(beklenen[bas:], okunan)):
            i = bas + j
            if sozcuk_eslesir(asli, metin, dil):
                tam_sozcukler.add(i)
                konumlar = range(len(glifler(asli)))
            else:
                ilk, son = j == 0, j == len(okunan) - 1
                parcalar = kirpik_parcalar(asli, metin, dil, bastan=ilk, sondan=son) if ilk or son else ()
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


def kapsama_eksigi(oge, ifadeler, dil):
    ilk_eksik = None
    for ifade, (okunan_sozcukler, okunan_karakterler) in ifadeler.items():
        zorunlu = enumerate(ifade) if oge.anlatim else (
            (i, sozcuk) for i, sozcuk in enumerate(ifade) if korumali_sozcuk(sozcuk, dil)
        )
        eksik = list(dict.fromkeys(sozcuk for i, sozcuk in zorunlu if i not in okunan_sozcukler))
        if eksik:
            ayrinti = f"Kararlı aralıkta okunmayan sözcükler: {', '.join(eksik)}"
        elif oge.anlatim or 5 * len(okunan_karakterler) >= 4 * sum(
            h.isalnum() for sozcuk in ifade for h in glifler(sozcuk)
        ):
            return None
        else:
            ayrinti = "Kararlı aralıkta yazının en az %80'i okunmadı"
        ilk_eksik = ilk_eksik or ayrinti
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
            adlar = ("rozet", "kunye", "kunye_kullanici", "logo", "anlatim", "kapak_metin",
                     "ocr_gecis", "kapanis_programi", "ocr_tekrarlar")
            profil = {**{ad: guncel[ad] for ad in adlar if ad in guncel}, **profil}
    kanal["profil"] = profil
    if (script / "texts.json").is_file() and (script / "series.json").is_file():
        return pa_girdileri(bolum, zamanlama, kanal, anlatim)
    if gomulu:
        video = bolum / "review" / "final.mp4"
        if not video.is_file():
            video = bolum / "publish" / "final.mp4"
        return video, zamanlama, kanal, metin_listesi([anlatim["baslik"]]), [], None, []
    raise ValueError("bölümün kanal veya seri tanımı bulunamadı")


def pa_girdileri(bolum, zamanlama, kanal, anlatim):
    script = bolum / "script"
    baslik = json_oku(script / "series.json")["header"]
    if baslik["place"] != "block-bottom":
        raise ValueError("seri künyesi konumu geçersiz")
    x, y, w, h = map(sayi, baslik["block"])
    taban = y + h - sayi(baslik["inset"])
    boy = sayi(baslik["size"])
    profil = kanal["profil"]
    profil["anlatim"] = {"x0": x, "y0": y, "x1": x + w, "y1": h + y}
    profil["seri_kunyesi"] = {"x0": x, "y0": max(y, taban - boy), "x1": x + w, "y1": min(y + h, taban + boy)}
    if "logo" not in profil:
        # Yerleşimi eski bölüm profillerinde de bulunan merkez plak etiketi.
        kare_w, kare_h = (sayi(profil["kare"][alan]) for alan in ("w", "h"))
        profil["logo"] = {"x0": 435 * kare_w / 1080, "x1": 645 * kare_w / 1080,
                          "y0": 685 * kare_h / 1920, "y1": 895 * kare_h / 1920}
    if "sahne_metin" not in profil:
        # PA'nın resim alanı, bölümün onaylı anlatım bloğunun üstünde biter.
        profil["sahne_metin"] = {"x0": 0, "y0": 0, "x1": profil["kare"]["w"], "y1": y}

    metinler = json_oku(script / "texts.json")["texts"]
    baslik_satirlari = [s for s in metinler if s.get("kind") == "header"]
    kunye = dolu_metinler([baslik.get("text")]) or dolu_metinler(s["text"] for s in baslik_satirlari)
    if not kunye:
        kod = re.fullmatch(r"s([0-9]{3})(?:-.+)?", bolum.name)
        if not kod:
            raise ValueError("seri künyesi metni ve yayın numarası bulunamadı")
        kunye = [f"PLAK ARKASI · No. {kod[1]}"]
    if len(kunye) != 1:
        raise ValueError("birden fazla onaylı seri künyesi")
    zamanlar = {s["id"]: s for s in zamanlama["lines"] if "id" in s}
    seri_zamani = next((zamanlar[s["id"]] for s in baslik_satirlari if s.get("id") in zamanlar), {})
    if seri_zamani and seri_zamani.get("kind") != "header":
        raise ValueError("seri künyesinin zaman türü uyuşmuyor")
    seri = {"text": kunye[0], "t0": seri_zamani.get("t0", 0), "t1": seri_zamani.get("t1", zamanlama["fade"]["t0"])}
    ekran_yazilari = ekran_girdileri(metinler, zamanlar)
    # Eski Hotel bölümünde aynı onaylı tabela gece ve son afişte yeniden görünür.
    # Tekrarların sınırları profilce seçilen onaylı anlatım işaretleridir.
    tekrarlar = profil.get("ocr_tekrarlar", {}).get(bolum.name, [])
    if tekrarlar:
        varsayilan = {s["id"]: s for s in ekran_yazilari}
        for tekrar in tekrarlar:
            satir = varsayilan[tekrar["id"]]
            ekran_yazilari.append({
                **satir, "t0": zamanlar[tekrar["ilk"]]["t0"], "t1": zamanlar[tekrar["son"]]["t1"],
                "kapak": False,
            })

    gecis = profil.get("ocr_gecis", {})
    if "kunye_vurus" in gecis:
        bar0, vurus0 = map(sayi, anlatim["fade"]["from"])
        bar1, vurus1 = map(sayi, anlatim["fade"]["to"])
        if bar0 == bar1 and vurus1 > vurus0:
            vurus_sn = (zamanlama["fade"]["t1"] - zamanlama["fade"]["t0"]) / (vurus1 - vurus0)
            profil["ocr_gecis"] = {**gecis, "kunye_sn": vurus_sn * sayi(gecis["kunye_vurus"])}
    zamanlama = {**zamanlama, "lines": [s for s in zamanlama["lines"] if s.get("kind") == "narration"]}
    return bolum / "publish" / "final.mp4", zamanlama, kanal, [], [], seri, ekran_yazilari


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


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", nargs="?", type=Path)
    parser.add_argument("lines", nargs="?", type=Path)
    parser.add_argument("--izinli", type=Path, help="onaylı kapak metinleri ve eski girdilerde isteğe bağlı logo metni")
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
    kod, hata_nedeni = 2, None
    try:
        if args.bolum is not None:
            video, zamanlama, kanal, izinli, logo, seri, ekran_yazilari = bolum_girdileri(args.bolum.resolve())
        else:
            video, zamanlama, kanal = args.video.resolve(), json_oku(args.lines), json_oku(args.kanal)
            izinli, logo = izinleri_oku(json_oku(args.izinli))
            seri, ekran_yazilari = None, []
        alanlar = guvenli_alanlar(kanal["profil"])
        dil = args.dil or kanal.get("dil") or kanal["profil"].get("dil", "en")
        kapak = video.with_name("cover.jpg")
        if not kapak.is_file():
            raise ValueError("kapak bulunamadı")
        video_sure, zamanlar = video_bilgisi(video)
        ogeler, kapak_ogeleri = beklenen_ekran(zamanlama, kanal, izinli, logo, seri, ekran_yazilari,
                                             video_sure, alanlar)
        secilen = ornekler(zamanlama, video_sure, zamanlar, ogeler)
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
            dusuk_guven_sayisi = sum(guven < ASGARI_GUVEN for _, guven, _, _ in okunan)
            nedenler = denetle(okunan, kare_zamanlari, ogeler, alanlar,
                               kapak=kapak_karesi, kapak_ogeleri=kapak_ogeleri, dil=dil)
            kod = int(bool(nedenler))
    except subprocess.CalledProcessError as hata:
        ayrinti = hata.stderr.decode(errors="replace").strip() if hata.stderr else f"araç çıkışı {hata.returncode}"
        print(f"OCR yapılamadı: {ayrinti}", file=sys.stderr)
    except subprocess.TimeoutExpired:
        hata_nedeni = "Araç zaman aşımına uğradı"
        print(f"OCR yapılamadı: {hata_nedeni}", file=sys.stderr)
    except (OSError, subprocess.SubprocessError, ValueError, TypeError, KeyError, OverflowError, AttributeError) as hata:
        hata_nedeni = str(hata)
        print(f"OCR yapılamadı: {hata_nedeni}", file=sys.stderr)
    rapor = {"gecti": kod == 0, "nedenler": nedenler, "kare_sayisi": kare_sayisi,
             "dusuk_guven_sayisi": dusuk_guven_sayisi, "sure_sn": round(perf_counter() - baslama, 3)}
    if hata_nedeni:
        rapor["hata"] = hata_nedeni
    print(json.dumps(rapor, ensure_ascii=False))
    return kod


if __name__ == "__main__":
    raise SystemExit(main())
