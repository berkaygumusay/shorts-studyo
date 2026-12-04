#!/usr/bin/env python3
"""Easter Egg Lab verisini aynı dosya sistemi içinde geri alınabilir biçimde taşı."""

import argparse
from contextlib import ExitStack, contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
import fcntl
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import signal
import stat
import subprocess
import sys
from tempfile import NamedTemporaryFile
from uuid import uuid4


KANAL = Path("kanallar/easter-egg-lab")
KOKLER = ("isler", "inceleme", "kesif", "kuyruk", "islenen.jsonl", "izin")
IZLI = {"kuyruk": "ONAY.md", "izin": "SABLON.md"}
BILDIRIM = ".tasima.json"
MOTOR_KOMUTU = re.compile(
    r"(?:^|[/\s\"'])(?:motor\.sh|zamanlayici/calistir\.sh|bin/[^/\s]+\.py|montaj/kur\.py)(?=$|[\s\"';])"
)
ZAMANLAYICI_KOMUTU = re.compile(
    r"(?:^|[/\s\"'])(?:motor\.sh|zamanlayici/calistir\.sh|bin/(?:tara|dogrula)\.py)(?=$|[\s\"';])"
)
STUDYO_KOMUTU = re.compile(r"(?:^|[/\s\"'])src/ana\.[tj]s(?=$|[\s\"'])|\bnpm\b.*\brun basla\b")
AJAN_KOMUTU = re.compile(r"(?:^|[/\s\"'])(?:claude|codex|antigravity|agy|claude-code|cli\.js)(?=$|[\s\"'])")
BIRIM_ADI = re.compile(r"gta6[-_.]motor|easter[-_.]egg[-_.]lab|shorts[-_.]studyo", re.I)
JSON_DIZE = re.compile(r'"(?:[^"\\]|\\.)*"')


class TasimaHatasi(Exception):
    pass


def bilgi(yol):
    try:
        return yol.lstat()
    except FileNotFoundError:
        return None


def dizin_yetkisi(yol):
    durum = bilgi(yol)
    if durum is None:
        return None
    if not stat.S_ISDIR(durum.st_mode):
        raise TasimaHatasi(f"dizin olmalı: {yol}")
    return stat.S_IMODE(durum.st_mode)


def girdiler(yol, izli=None):
    if dizin_yetkisi(yol) is None:
        return []
    if izli is not None:
        sablon = yol / izli
        durum = bilgi(sablon)
        if durum is not None and not stat.S_ISREG(durum.st_mode):
            raise TasimaHatasi(f"izli şablon düz dosya olmalı: {sablon}")
    return sorted(p for p in yol.iterdir() if p.name != izli)


@dataclass(frozen=True)
class Kok:
    eski: Path
    yeni: Path

    @property
    def izli(self):
        return IZLI.get(self.eski.name)

    def dosyalar(self, yol):
        durum = bilgi(yol)
        if durum is None:
            return []
        if self.eski.name == "islenen.jsonl":
            if not stat.S_ISREG(durum.st_mode):
                raise TasimaHatasi(f"düz dosya olmalı: {yol}")
            return [(yol, durum)]
        dosyalar = []
        yigin = girdiler(yol, self.izli)
        while yigin:
            girdi = yigin.pop()
            st = girdi.lstat()
            if st.st_dev != durum.st_dev:
                raise TasimaHatasi(f"farklı dosya sistemi: {girdi}")
            if stat.S_ISDIR(st.st_mode):
                yigin.extend(girdi.iterdir())
            elif stat.S_ISREG(st.st_mode):
                dosyalar.append((girdi, st))
            elif stat.S_ISLNK(st.st_mode):
                bag_denetle(girdi, yol)
                dosyalar.append((girdi, st))
            else:
                raise TasimaHatasi(f"desteklenmeyen dosya türü: {girdi}")
        return sorted(dosyalar)

    def bos_mu(self, yol):
        if self.eski.name == "islenen.jsonl":
            durum = bilgi(yol)
            return durum is None or stat.S_ISREG(durum.st_mode) and durum.st_size == 0
        return not girdiler(yol, self.izli)


def icinde(yol, kok):
    return os.path.commonpath([yol, kok]) == kok


def bag_denetle(bag, kok):
    """Taşımadan sonra kırılacak bağ: taşınan kökü mutlak yolla gösteren ya da kökün dışına çıkan göreli hedef.

    Depo dışını mutlak yolla gösteren bağ taşımadan etkilenmez.
    """
    hedef = os.readlink(bag)
    kok = os.path.normpath(kok)
    if os.path.isabs(hedef):
        if icinde(os.path.normpath(hedef), kok):
            raise TasimaHatasi(f"taşınan kökü mutlak yolla gösteren sembolik bağ: {bag} → {hedef}")
        return
    cozulen = os.path.normpath(os.path.join(os.path.dirname(bag), hedef))
    if not icinde(cozulen, kok):
        raise TasimaHatasi(f"taşınan kökün dışına çıkan sembolik bağ: {bag} → {hedef}")


def sayim(dosyalar):
    return {"dosya": len(dosyalar), "bayt": sum(st.st_size for _, st in dosyalar)}


def komut_ciktisi(komut):
    return subprocess.run(komut, check=True, capture_output=True, text=True, errors="replace", timeout=10).stdout


def surec_ciktisi():
    return komut_ciktisi(["/bin/ps", "-axww", "-o", "pid=,command="])


def launchctl_ciktisi():
    yol = shutil.which("launchctl")
    if yol is None:
        if sys.platform == "darwin":
            raise TasimaHatasi("launchctl bulunamadı")
        return ""
    return komut_ciktisi([yol, "list"])


def ust_surecler(satirlar):
    """Bu betiği başlatan süreç zinciri (kabuk sarmalayıcıları kendi komutunu çalışan süreç sanmasın)."""
    ebeveyn = {}
    for satir in satirlar:
        alanlar = satir.split()
        if len(alanlar) >= 2 and alanlar[0].isdigit() and alanlar[1].isdigit():
            ebeveyn[int(alanlar[0])] = int(alanlar[1])
    zincir, pid = set(), os.getpid()
    while pid in ebeveyn and pid not in zincir and pid > 1:
        zincir.add(pid)
        pid = ebeveyn[pid]
    zincir.add(os.getpid())
    return zincir


def ebeveyn_ciktisi():
    return komut_ciktisi(["/bin/ps", "-axww", "-o", "pid=,ppid="])


def surecleri_denetle(depo, hatalar):
    try:
        kendim = ust_surecler(ebeveyn_ciktisi().splitlines())
    except (OSError, subprocess.SubprocessError):
        kendim = {os.getpid()}
    for satir in surec_ciktisi().splitlines():
        alanlar = satir.split(None, 1)
        if len(alanlar) != 2 or not alanlar[0].isdigit():
            continue
        pid, komut = alanlar
        depoda = any(str(depo) + son in komut for son in ("/", " ")) or komut.endswith(str(depo))
        if int(pid) in kendim or not depoda:
            continue
        for ad, desen in (("motor", MOTOR_KOMUTU), ("Stüdyo", STUDYO_KOMUTU), ("ajan", AJAN_KOMUTU)):
            if desen.search(komut):
                hatalar.append(f"çalışan {ad} süreci (PID {pid})")
                break


def birimleri_denetle(depo, hatalar):
    etiketler = set()
    for yol in sorted((Path.home() / "Library" / "LaunchAgents").glob("*.plist")):
        try:
            birim = plistlib.loads(yol.read_bytes())
            etiket = birim.get("Label", yol.stem)
            komut = str(birim.get("Program", "")) + " " + " ".join(birim.get("ProgramArguments", []))
            depoda = str(depo) + "/" in komut or birim.get("WorkingDirectory") == str(depo)
        except (OSError, ValueError, TypeError, AttributeError, OverflowError) as hata:
            hatalar.append(f"LaunchAgent okunamadı: {yol.name} ({hata})")
            continue
        if ZAMANLAYICI_KOMUTU.search(komut) or BIRIM_ADI.search(etiket) or depoda and MOTOR_KOMUTU.search(komut):
            etiketler.add(etiket)
            hatalar.append(f"motor LaunchAgent dosyası: {yol.name} ({etiket})")
    for satir in launchctl_ciktisi().splitlines():
        alanlar = satir.split()
        if len(alanlar) == 3 and alanlar[0] != "PID":
            etiket = alanlar[2]
            if etiket in etiketler or BIRIM_ADI.search(etiket):
                hatalar.append(f"launchctl list içinde motor birimi: {etiket}")


def pid_canli_mi(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        pass
    return True


def studio_denetle(isler, hatalar):
    for ad in (".arayuz.kilitli", ".arayuz.kilit", ".arayuz.kilit.kir"):
        yol = isler / ad
        durum = bilgi(yol)
        if durum is None:
            continue
        if ad != ".arayuz.kilitli" and stat.S_ISREG(durum.st_mode):
            try:
                pid = int(yol.read_text(encoding="utf-8"))
                if pid > 0 and not pid_canli_mi(pid):
                    continue
            except (ValueError, OverflowError):
                pass
        hatalar.append(f"Stüdyo kilidi: {yol}")


def kuyrugu_denetle(kuyruk, kilitler, tutulan_kilitler, hatalar):
    yol = kuyruk / ".uretim-kilit"
    durum = bilgi(yol)
    if durum is None:
        return
    if not stat.S_ISREG(durum.st_mode):
        raise TasimaHatasi(f"kuyruk kilidi düz dosya olmalı: {yol}")
    kimlik = (durum.st_dev, durum.st_ino)
    if kimlik in tutulan_kilitler:
        return
    fd = os.open(yol, os.O_RDONLY | os.O_NOFOLLOW)
    kilitler.callback(os.close, fd)
    acilan = os.fstat(fd)
    if (acilan.st_dev, acilan.st_ino) != kimlik:
        raise TasimaHatasi(f"denetim sırasında kuyruk kilidi değişti: {yol}")
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        hatalar.append(f"kuyrukta üretim sürüyor: {yol}")
    else:
        tutulan_kilitler.add(kimlik)


def calisma_denetle(depo, kanal, kilitler, tutulan_kilitler, hatalar):
    durumlar = []
    for konum in (depo,) if kanal is None else (depo, kanal):
        if denetle(hatalar, dizin_yetkisi, konum / "isler") is not None:
            denetle(hatalar, studio_denetle, konum / "isler", hatalar)
            for is_dizini in denetle(hatalar, girdiler, konum / "isler") or []:
                if stat.S_ISDIR(is_dizini.lstat().st_mode):
                    denetle(hatalar, durum_denetle, is_dizini / "is.json", {"calisiyor", "sirada"}, durumlar)
        if denetle(hatalar, dizin_yetkisi, konum / "kuyruk") is not None:
            denetle(hatalar, kuyrugu_denetle, konum / "kuyruk", kilitler, tutulan_kilitler, hatalar)
        for kesif in denetle(hatalar, girdiler, konum / "kesif") or []:
            if kesif.suffix == ".json":
                denetle(hatalar, durum_denetle, kesif, {"calisiyor", "taraniyor"}, durumlar)
    denetle(hatalar, surecleri_denetle, depo, hatalar)
    denetle(hatalar, birimleri_denetle, depo, hatalar)
    if hatalar:  # Kilit, flock, süreç ya da birim varken durum kaydı gerçekten süren iş olabilir.
        hatalar.extend(durumlar)
    else:
        # Canlı süreç ve kilit yok: kayıt yarıda kalmış bir çalışmadan bayat kalmıştır. Stüdyo açılışta bunu
        # yarida/hata yapar; taşımayı engellemez.
        for durum in durumlar:
            print(f"Uyarı: bayat durum (canlı süreç ve kilit yok), taşınır: {durum}")


def durum_denetle(yol, aktif_durumlar, hatalar):
    durum = bilgi(yol)
    if durum is None or not stat.S_ISREG(durum.st_mode):
        return
    try:
        kayit = json.loads(yol.read_bytes())
    except (ValueError, UnicodeError):
        return  # Taşınacak JSON ayrıca yol taramasından geçer.
    if isinstance(kayit, dict) and isinstance(kayit.get("durum"), str) and kayit["durum"] in aktif_durumlar:
        hatalar.append(f"süren iş veya keşif ({kayit['durum']}): {yol}")


def denetle(hatalar, islem, *argumanlar):
    try:
        return islem(*argumanlar)
    except (OSError, ValueError, TasimaHatasi, subprocess.SubprocessError) as hata:
        hatalar.append(f"{islem.__name__}: {hata}")
        return None


def bilinen_alan(dosya, alan):
    parcalar = dosya.parts
    if len(parcalar) == 3 and parcalar[0] == "isler" and dosya.name == "is.json":
        return alan == ("paket",)
    if len(parcalar) == 3 and parcalar[0] == "inceleme" and dosya.name == "paket-bilgi.json":
        return alan in {("video",), ("paylas",), ("srt",)} or kapak_dosyasi(alan, "kapak")
    if len(parcalar) == 4 and parcalar[0] == "inceleme" and parcalar[2:] == ("kapak", "kapak.json"):
        return kapak_dosyasi(alan, "adaylar")
    return False


def dokunulmayan_alan(dosya, alan):
    """Eski yolu taşıyan ama yeniden yazılmayan alanlar: geçmiş olay metni ve kurgu önbelleği anahtarı.

    Olay iletileri geçmiş kaydıdır; önbellek anahtarı eşleşmezse önbellek yeniden kurulur.
    """
    parcalar = dosya.parts
    if len(parcalar) == 3 and parcalar[0] == "isler" and dosya.name == "olaylar.jsonl":
        return alan == ("ileti",)
    if len(parcalar) == 5 and parcalar[0] == "isler" and parcalar[2:] == ("ara", "cekim", "kimlik.json"):
        return True
    return False


def kapak_dosyasi(alan, dizi):
    return len(alan) == 3 and alan[0] == dizi and isinstance(alan[1], int) and alan[2] == "dosya"


def json_alanlari(veri, alan=()):
    if isinstance(veri, dict):
        for ad, deger in veri.items():
            yield (*alan, ad, "<anahtar>"), ad, None, None
            yield from json_alanlari(deger, (*alan, ad))
            if isinstance(deger, str):
                yield (*alan, ad), deger, veri, ad
    elif isinstance(veri, list):
        for i, deger in enumerate(veri):
            yield from json_alanlari(deger, (*alan, i))
            if isinstance(deger, str):
                yield (*alan, i), deger, veri, i
    elif not alan and isinstance(veri, str):
        yield (), veri, None, None


def alan_adi(alan):
    return "$" + "".join(f"[{i}]" if isinstance(i, int) else f"[{json.dumps(i, ensure_ascii=False)}]" for i in alan)


def ozet(metin):
    return hashlib.sha256(metin.encode("utf-8")).hexdigest()


def benzersiz_alanlar(ciftler):
    sonuc = dict(ciftler)
    if len(sonuc) != len(ciftler):
        raise ValueError("yinelenen JSON alanı")
    return sonuc


def eski_yol_izi(belge, yol_deseni):
    if yol_deseni.search(belge):
        return True
    for parca in JSON_DIZE.finditer(belge):
        try:
            dize = json.loads(parca[0])
        except ValueError:
            continue
        if yol_deseni.search(dize):
            return True
    return False


def json_tara(depo, dosya, yol_deseni, yeni_yollar, hatalar):
    eski_metin = dosya.read_bytes().decode("utf-8")
    goreli = dosya.relative_to(depo)
    jsonl = dosya.suffix == ".jsonl"
    belgeler = eski_metin.split("\n") if jsonl else [eski_metin]
    degisiklikler = []
    for i, belge in enumerate(belgeler):
        if jsonl and not belge.strip():
            continue
        konum = f"{goreli}:{i + 1}" if jsonl else str(goreli)
        try:
            veri = json.loads(belge.removeprefix("\ufeff"), object_pairs_hook=benzersiz_alanlar)
        except ValueError:
            # Kesik/stale satırları olduğu gibi bırak, içlerinde eski yol varsa inceleme iste.
            if eski_yol_izi(belge, yol_deseni):
                hatalar.append(f"eski yol içeren geçersiz veya yinelenen alanlı JSON: {konum}")
            continue
        degisti = False
        for alan, deger, ust, anahtar in json_alanlari(veri):
            eslesme = yol_deseni.search(deger)
            if eslesme is None:
                continue
            alan_konumu = f"{konum} {alan_adi(alan)}"
            if dokunulmayan_alan(goreli, alan):
                print(f"  dokunulmayacak (geçmiş/önbellek): {alan_konumu}")
                continue
            if (eslesme.start() != 0 or ust is None or not bilinen_alan(goreli, alan)
                    or ".." in Path(deger).parts or yol_deseni.search(deger, eslesme.end())):
                hatalar.append(f"bilinmeyen alanda eski yol: {alan_konumu}")
                continue
            yeni = yeni_yollar[eslesme[0]] + deger[eslesme.end():]
            print(f"  yeniden yazılacak: {alan_konumu}")
            ust[anahtar] = yeni
            degisiklikler.append({"alan": alan_adi(alan), "satir": i + 1 if jsonl else None, "eski": deger, "yeni": yeni})
            degisti = True
        if degisti:
            if jsonl:
                belgeler[i] = json.dumps(veri, ensure_ascii=False) + ("\r" if belge.endswith("\r") else "")
            else:
                belgeler[i] = json.dumps(veri, ensure_ascii=False, indent=1) + "\n"
    if not degisiklikler:
        return None
    yeni_metin = "\n".join(belgeler)
    return {
        "dosya": str(goreli), "alanlar": degisiklikler, "eski_metin": eski_metin,
        "yeni_ozet": ozet(yeni_metin),
    }, yeni_metin


def ayni_birim(kaynak, hedef):
    while bilgi(hedef) is None:
        hedef = hedef.parent
    if len({kaynak.lstat().st_dev, kaynak.parent.lstat().st_dev, hedef.lstat().st_dev}) != 1:
        raise TasimaHatasi(f"aynı dosya sistemi gerekli (kopyalama yok): {kaynak} → {hedef}")


def esitle(dizin):
    fd = os.open(dizin, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def atomik_yaz(yol, metin, bildirim, kimlik, yetki=None):
    eski = bilgi(yol)
    if yetki is None:
        yetki = 0o600 if eski is None else stat.S_IMODE(eski.st_mode)
    with NamedTemporaryFile(mode="wb", prefix=f".eel-tasi-{kimlik}-", dir=bildirim.parent, delete=False) as dosya:
        gecici = Path(dosya.name)
        try:
            dosya.write(metin.encode("utf-8"))
            dosya.flush()
            os.fchmod(dosya.fileno(), yetki)
            os.fsync(dosya.fileno())
            os.replace(gecici, yol)
            esitle(yol.parent)
        finally:
            gecici.unlink(missing_ok=True)


def dizin_olustur(yol, yetki=None):
    mevcut_yetki = dizin_yetkisi(yol)
    if mevcut_yetki is None:
        dizin_olustur(yol.parent)
        yol.mkdir(mode=0o755 if yetki is None else yetki)
        esitle(yol.parent)
    if yetki is not None and mevcut_yetki != yetki:
        yol.chmod(yetki)
        esitle(yol)


def dizin_sil(yol):
    yol.rmdir()
    esitle(yol.parent)


def dosya_sil(yol):
    yol.unlink()
    esitle(yol.parent)


def tasi(kaynak, hedef):
    if bilgi(hedef) is not None:
        raise TasimaHatasi(f"hedef dolu: {hedef}")
    os.rename(kaynak, hedef)
    esitle(hedef.parent)
    if hedef.parent != kaynak.parent:
        esitle(kaynak.parent)


def bos_hedefi_kaldir(kok, hedef):
    if not kok.bos_mu(hedef):
        raise TasimaHatasi(f"hedef dolu: {hedef}")
    if bilgi(hedef) is not None:
        if kok.eski.name == "islenen.jsonl":
            dosya_sil(hedef)
        else:
            dizin_sil(hedef)


def sayimi_dogrula(kok, yol, beklenen):
    simdiki = sayim(kok.dosyalar(yol))
    if simdiki != beklenen:
        raise TasimaHatasi(f"dosya sayısı veya bayt eşleşmiyor: {yol} ({simdiki}, beklenen {beklenen})")


def planla(depo, kanal, kokler, bildirim, hatalar):
    if bilgi(bildirim) is not None:
        hatalar.append(f"önceki taşıma bildirimi var: {bildirim}")
    yeni_yollar = {str(kok.eski): str(kok.yeni) for kok in kokler.values()}
    yol_deseni = re.compile("(?:" + "|".join(re.escape(kok) for kok in yeni_yollar) + ")(?=/|$)")
    plan, yazilar = {}, {}
    for ad, kok in kokler.items():
        hedef = denetle(hatalar, kok.bos_mu, kok.yeni)
        if hedef is False:
            icerik = girdiler(kok.yeni, kok.izli) if ad != "islenen.jsonl" else [kok.yeni]
            hatalar.append(f"hedef dolu: {kok.yeni} ({', '.join(p.name for p in icerik)})")
        dosyalar = denetle(hatalar, kok.dosyalar, kok.eski)
        if dosyalar is None or bilgi(kok.eski) is None:
            continue
        denetle(hatalar, ayni_birim, kok.eski, kok.yeni)
        for dosya, durum in dosyalar:
            if stat.S_ISREG(durum.st_mode) and dosya.suffix in {".json", ".jsonl"}:
                degisiklik = denetle(hatalar, json_tara, depo, dosya, yol_deseni, yeni_yollar, hatalar)
                if degisiklik:
                    kayit, metin = degisiklik
                    yazilar[dosya] = (kayit, metin)
        once = sayim(dosyalar)
        print(f"{ad} → {kok.yeni.relative_to(depo)}: {once['dosya']} dosya, {once['bayt']} bayt")
        fark = sum(len(yazilar[dosya][1].encode("utf-8")) - durum.st_size
                   for dosya, durum in dosyalar if dosya in yazilar)
        hedef_bilgisi = bilgi(kok.yeni)
        plan[ad] = {
            "eski": ad, "yeni": str(kok.yeni.relative_to(depo)), "once": once,
            "tasindiktan_sonra": once, "son": {**once, "bayt": once["bayt"] + fark},
            "eski_yetki": dizin_yetkisi(kok.eski) if kok.izli else None,
            "yeni_yetki": stat.S_IMODE(hedef_bilgisi.st_mode) if hedef and hedef_bilgisi is not None else None,
            "inode": kok.eski.lstat().st_ino,
            "girdiler": {yol.name: yol.lstat().st_ino for yol in girdiler(kok.eski, kok.izli)} if kok.izli else {},
        }
    gunluk = {
        "surum": 1, "depo": str(depo), "tarih": datetime.now(timezone.utc).isoformat(), "kimlik": uuid4().hex,
        "eksik_ust_dizinler": [str(yol.relative_to(depo)) for yol in (kanal, kanal.parent) if bilgi(yol) is None],
        "kokler": list(plan.values()), "yeniden_yazilan": [kayit for kayit, _ in yazilar.values()],
    }
    return plan, yazilar, gunluk


def bildirim_metni(gunluk, durum):
    return json.dumps({**gunluk, "durum": durum}, ensure_ascii=False, indent=1) + "\n"


def bos_ust_dizinleri_kaldir(depo, bildirim, eksik):
    for yol in (bildirim.parent, bildirim.parent.parent):
        if str(yol.relative_to(depo)) in eksik and not girdiler(yol):
            dizin_sil(yol)


def baslama_isareti(depo, bildirim, gunluk, durum, son_denetim):
    kimlik = gunluk["kimlik"]
    onceki = bildirim.read_bytes().decode("utf-8") if bilgi(bildirim) is not None else None
    atomik_yaz(bildirim, bildirim_metni(gunluk, durum), bildirim, kimlik)
    try:
        son_denetim()
    except (OSError, TasimaHatasi, KeyboardInterrupt):
        if onceki is None:
            dosya_sil(bildirim)
            bos_ust_dizinleri_kaldir(depo, bildirim, gunluk["eksik_ust_dizinler"])
        else:
            atomik_yaz(bildirim, onceki, bildirim, kimlik)
        raise


def uygula(depo, kokler, bildirim, plan, yazilar, gunluk, son_denetim):
    if not plan:
        print("Taşınacak eski kök yok.")
        return
    kimlik = gunluk["kimlik"]
    dizin_olustur(bildirim.parent)
    baslama_isareti(depo, bildirim, gunluk, "uygulanıyor", son_denetim)
    try:
        for ad, kayit in plan.items():
            kok = kokler[ad]
            sayimi_dogrula(kok, kok.eski, kayit["once"])
            if kok.izli:
                if not kok.bos_mu(kok.yeni):
                    raise TasimaHatasi(f"hedef dolu: {kok.yeni}")
                yetki = kayit["yeni_yetki"]
                dizin_olustur(kok.yeni, kayit["eski_yetki"] if yetki is None else yetki)
                for girdi in kayit["girdiler"]:
                    tasi(kok.eski / girdi, kok.yeni / girdi)
                if not girdiler(kok.eski):
                    dizin_sil(kok.eski)
            else:
                bos_hedefi_kaldir(kok, kok.yeni)
                tasi(kok.eski, kok.yeni)
            sayimi_dogrula(kok, kok.yeni, kayit["tasindiktan_sonra"])
        for dosya, (kayit, metin) in yazilar.items():
            hedef = bildirim.parent / dosya.relative_to(depo)
            if hedef.read_bytes() != kayit["eski_metin"].encode("utf-8"):
                raise TasimaHatasi(f"tarama sonrasında değişen dosya: {hedef}")
            atomik_yaz(hedef, metin, bildirim, kimlik)
        for ad, kayit in plan.items():
            sayimi_dogrula(kokler[ad], kokler[ad].yeni, kayit["son"])
        atomik_yaz(bildirim, bildirim_metni(gunluk, "tamamlandı"), bildirim, kimlik)
    except (OSError, TasimaHatasi, KeyboardInterrupt):
        try:
            geri_al(depo, kokler, bildirim, son_denetim)
        except (OSError, ValueError, TasimaHatasi, KeyboardInterrupt) as hata:
            print(f"Geri alma tamamlanamadı: {hata}. Bildirim: {bildirim}", file=sys.stderr)
        raise
    print(f"Taşıma tamamlandı: {bildirim}")


def dosya_konumlari(kok, kayit, tamamlandi):
    """Yarıda kalan adımdaki dosyaların tek kopyasının nerede olduğunu doğrula."""
    if kok.izli:
        konumlar = {}
        for konum in (kok.eski, kok.yeni):
            for girdi in girdiler(konum, kok.izli):
                if girdi.name in konumlar or kayit["girdiler"].get(girdi.name) != girdi.lstat().st_ino:
                    raise TasimaHatasi(f"taşıma sonrasında değişen girdi: {girdi}")
                konumlar[girdi.name] = girdi
        if set(konumlar) != set(kayit["girdiler"]) or tamamlandi and any(
            yol.parent != kok.yeni for yol in konumlar.values()
        ):
            raise TasimaHatasi(f"taşınan girdiler bildirimle eşleşmiyor: {kok.eski}")
        return [yol for yol in konumlar.values() if yol.parent == kok.yeni], (kok.eski, kok.yeni)

    konumlar = [
        yol for yol in (kok.eski, kok.yeni)
        if bilgi(yol) is not None and yol.lstat().st_ino == kayit["inode"]
    ]
    if len(konumlar) != 1 or tamamlandi and konumlar[0] != kok.yeni:
        raise TasimaHatasi(f"taşınan kök bildirimle eşleşmiyor: {kok.eski}")
    asil = konumlar[0]
    bos = kok.eski if asil == kok.yeni else kok.yeni
    if not kok.bos_mu(bos):
        raise TasimaHatasi(f"geri alma hedefi dolu: {bos}")
    return [asil] if asil == kok.yeni else [], (asil,)


def geri_al(depo, kokler, bildirim, son_denetim):
    durum = bilgi(bildirim)
    if durum is None or not stat.S_ISREG(durum.st_mode):
        raise TasimaHatasi(f"taşıma bildirimi bulunamadı: {bildirim}")
    gunluk = json.loads(bildirim.read_bytes())
    durum = gunluk["durum"]
    kimlik = gunluk["kimlik"]
    if (gunluk["surum"] != 1 or gunluk["depo"] != str(depo)
            or durum not in {"uygulanıyor", "tamamlandı", "geri alınıyor"}
            or re.fullmatch(r"[a-f0-9]{32}", kimlik) is None):
        raise TasimaHatasi(f"taşıma bildiriminin konumu, sürümü veya durumu geçersiz: {bildirim}")
    eksik = gunluk["eksik_ust_dizinler"]
    if any(yol not in (str(KANAL), str(KANAL.parent)) for yol in eksik):
        raise TasimaHatasi("bildirimde geçersiz üst dizin")

    plan = {}
    for kayit in gunluk["kokler"]:
        ad = kayit["eski"]
        kok = kokler[ad]
        if ad in plan or kayit["yeni"] != str(kok.yeni.relative_to(depo)):
            raise TasimaHatasi(f"bildirimde geçersiz kök: {ad}")
        tasinacak, konumlar = dosya_konumlari(kok, kayit, durum == "tamamlandı")
        for kaynak in tasinacak:
            ayni_birim(kaynak, kok.eski)
        plan[ad] = kayit, tasinacak, konumlar

    yazilar = {}
    beklenen_yazilar = {kayit["dosya"]: kayit for kayit in gunluk["yeniden_yazilan"]}
    for ad, (kayit, _tasinacak, konumlar) in plan.items():
        kok = kokler[ad]
        dosyalar = []
        bayt_farki = 0
        for konum in konumlar:
            for yol, st in kok.dosyalar(konum):
                dosyalar.append((yol, st))
                goreli = str((kok.eski / yol.relative_to(konum)).relative_to(depo))
                yazi = beklenen_yazilar.pop(goreli, None)
                if yazi is None:
                    continue
                if not stat.S_ISREG(st.st_mode):
                    raise TasimaHatasi(f"yeniden yazılan dosya düz dosya değil: {yol}")
                mevcut = yol.read_bytes().decode("utf-8")
                eski = yazi["eski_metin"]
                if ozet(mevcut) == yazi["yeni_ozet"]:
                    yazilar[yol] = eski
                    bayt_farki += st.st_size - len(eski.encode("utf-8"))
                elif durum == "tamamlandı" or mevcut != eski:
                    raise TasimaHatasi(f"taşıma sonrasında değişen dosya: {yol}")
        simdiki = sayim(dosyalar)
        simdiki["bayt"] -= bayt_farki
        if simdiki != kayit["once"]:
            raise TasimaHatasi(f"taşıma sonrasında dosya sayısı veya bayt değişti: {kok.yeni}")
    if beklenen_yazilar:
        raise TasimaHatasi("bildirimdeki yeniden yazılan dosyalar bulunamadı")

    baslama_isareti(depo, bildirim, gunluk, "geri alınıyor", son_denetim)
    for hedef, eski_metin in yazilar.items():
        atomik_yaz(hedef, eski_metin, bildirim, kimlik)
    for ad, (kayit, tasinacak, _) in reversed(list(plan.items())):
        kok = kokler[ad]
        if kok.izli:
            dizin_olustur(kok.eski, kayit["eski_yetki"])
            for kaynak in tasinacak:
                tasi(kaynak, kok.eski / kaynak.name)
        elif tasinacak:
            bos_hedefi_kaldir(kok, kok.eski)
            tasi(kok.yeni, kok.eski)
        if kayit["yeni_yetki"] is not None:
            if ad == "islenen.jsonl":
                if bilgi(kok.yeni) is None:
                    atomik_yaz(kok.yeni, "", bildirim, kimlik, kayit["yeni_yetki"])
            else:
                dizin_olustur(kok.yeni, kayit["yeni_yetki"])
        elif kok.izli and bilgi(kok.yeni) is not None and not girdiler(kok.yeni):
            dizin_sil(kok.yeni)
        sayimi_dogrula(kok, kok.eski, kayit["once"])

    for gecici in bildirim.parent.glob(f".eel-tasi-{kimlik}-*"):
        dosya_sil(gecici)
    dosya_sil(bildirim)
    bos_ust_dizinleri_kaldir(depo, bildirim, eksik)
    print("Taşıma geri alındı.")


@contextmanager
def depo_kilidi(depo, yazacak):
    fd = os.open(depo, os.O_RDONLY | os.O_DIRECTORY)
    try:
        kip = fcntl.LOCK_EX if yazacak else fcntl.LOCK_SH
        try:
            fcntl.flock(fd, kip | fcntl.LOCK_NB)
        except BlockingIOError as hata:
            raise TasimaHatasi("başka bir taşıma işlemi bu depoda sürüyor") from hata
        yield
    finally:
        os.close(fd)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    kipler = ap.add_mutually_exclusive_group()
    kipler.add_argument("--kuru", action="store_true", help="yalnız denetle ve planı göster (varsayılan)")
    kipler.add_argument("--uygula", action="store_true", help="verileri yeni konumlarına taşı")
    kipler.add_argument("--geri", action="store_true", help="bildirime göre taşıma işlemini geri al")
    ap.add_argument("--depo", type=Path, default=Path(__file__).resolve().parents[1], help="depo kökü")
    args = ap.parse_args(argv)
    try:
        depo = args.depo.expanduser().resolve(strict=True)
        kanal = depo / KANAL
        bildirim = kanal / BILDIRIM
        kokler = {ad: Kok(depo / ad, kanal / ad) for ad in KOKLER}
        hatalar = []
        with depo_kilidi(depo, args.uygula or args.geri), ExitStack() as kilitler:
            tutulan_kilitler = set()
            guvenli_kanal = True
            for konum in (kanal.parent, kanal):
                try:
                    dizin_yetkisi(konum)
                except (OSError, TasimaHatasi) as hata:
                    hatalar.append(str(hata))
                    guvenli_kanal = False
                    break
            denetle(hatalar, calisma_denetle, depo, kanal if guvenli_kanal else None, kilitler, tutulan_kilitler, hatalar)
            if not args.geri and guvenli_kanal:
                plan, yazilar, gunluk = planla(depo, kanal, kokler, bildirim, hatalar)
            if hatalar:
                for hata in hatalar:
                    print(f"Hata: {hata}", file=sys.stderr)
                return 1
            def son_denetim():
                sorunlar = []
                denetle(sorunlar, calisma_denetle, depo, kanal, kilitler, tutulan_kilitler, sorunlar)
                if sorunlar:
                    raise TasimaHatasi("\n".join(sorunlar))

            if args.uygula:
                uygula(depo, kokler, bildirim, plan, yazilar, gunluk, son_denetim)
            elif args.geri:
                geri_al(depo, kokler, bildirim, son_denetim)
            else:
                print("Kuru koşum tamamlandı.")
    except (OSError, ValueError, KeyError, TypeError, TasimaHatasi) as hata:
        print(f"Hata: {hata}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("Taşıma kesildi.", file=sys.stderr)
        return 130
    return 0


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, signal.default_int_handler)
    sys.exit(main())
