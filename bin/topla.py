#!/usr/bin/env python3
"""TOPLA adımı: onaylanan aday için 2-3 kaynak videoyu indirir, künyeyi yazar, kilit anları bulmaya hazırlar.

  isler/<ad>/kaynak/ham/<id>.mp4 + .info.json   (yt-dlp, <=1080p; indirilen veri güvenilmez: yalnız okunur)
  isler/<ad>/kaynak/A.mp4, B.mp4 ...             (ham dosyalara GÖRELİ bağ ham/<id>.mp4; montaj bu harflerle çalışır)
  isler/<ad>/kaynaklar.json                       (harf -> kanal, @etiket, url, yükleme tarihi, süre)
  isler/<ad>/dokum/<id>.txt|srt|json               (YouTube altyazısı ya da yerel Whisper: oyun içi diyalog, yorum)
  isler/<ad>/kare/<id>_NN.jpg                      (4 sn arayla 6x6 kare sayfaları; kilit anı gözle bulmak için)
  isler/<ad>/kare/<id>_sahne.txt                   (ffmpeg sahne değişimi > 0,3 zamanları)
  isler/<ad>/kare/<id>_analiz.json                 (kotu araliklar, sabit katmanlar, kadraj onerileri)
Kilit an seçimi Ajan adımıdır (istemler/kurgu.md): kare sayfalarına bakılır, gerekirse 2 fps ayrıntı sayfası
çıkarılır. İsteğe bağlı ikinci göz: harici bir model/araçla kare incelemesi (motor çağırmaz).

is.json ve kaynaklar.json atomik yazılır. 2'den az kaynak hazırlandıysa VE en az bir meta/indirme hatası olduysa
kaynaklar.json yine yazılır ama çıkış kodu 3 (stderr'de hangi url, meta mı indirme mi). Hata yokken az kaynak (aynı
kanal elemesi) çıkış 0. Yeniden çalıştırmada inmiş sağlam <id>.mp4 kullanılır; yarım/bozuk (ffprobe) olan silinip yeniden iner.

Kullanım: topla.py <ad> <url1> <url2> [<url3>]   ya da   topla.py <ad> --aday <aday_id>
          (onaylanan.jsonl aday kimliğinin oyununa göre kuyruk/ ya da kuyruk/<oyun>/ altından okunur)
--whisper-yok yalnız yerel dökümü kapatır. youtube-once ayarında YouTube altyazısı yine denenir.
"""
from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from functools import cache
from pathlib import Path

import oyun as oyunmod

MOTOR = Path(__file__).resolve().parents[1]
KARE_BETIK = MOTOR / "bin" / "kare_sayfasi.py"
ANALIZ_BETIK = MOTOR / "bin" / "kare_analiz.py"
KARE_ARG = ("--aralik", "4", "--kare", "384x-1", "--izgara", "6x6", "--damga", "hms")
SAHNE_ARG = ("-vf", "select='gt(scene,0.3)',showinfo", "-an", "-f", "null", "-")
DOKUM_DIL = "en"
DOKUM_DOSYALARI = ("dokum.txt", "dokum.srt", "dokum.json")
YOUTUBE_DOKUM_SURUMU = "youtube-json3-1"
SAYFA_ADI = re.compile(r"(?:[0-9]{2}|[1-9][0-9]{2,})\.jpg")
_sinyal = None


def durdur(sinyal, _cerceve=None):
    global _sinyal
    if _sinyal is None:
        _sinyal = sinyal


def kesinti_denetle():
    if _sinyal is not None:
        raise SystemExit(128 + _sinyal)


def kilidi_al(kilit):
    while True:
        kesinti_denetle()
        try:
            fcntl.flock(kilit, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return
        except BlockingIOError:
            time.sleep(0.05)


def alt_surec(komut, *, capture_output=False, timeout=None, **secenekler):
    kesinti_denetle()
    if capture_output:
        secenekler.update(stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    son = None if timeout is None else time.monotonic() + timeout
    with subprocess.Popen(komut, **secenekler) as surec:
        try:
            while True:
                kesinti_denetle()
                kalan = 1 if son is None else son - time.monotonic()
                if kalan <= 0:
                    raise subprocess.TimeoutExpired(komut, timeout)
                try:
                    stdout, stderr = surec.communicate(timeout=min(1, kalan))
                    break
                except subprocess.TimeoutExpired:
                    continue
            kesinti_denetle()
        except BaseException:
            surec.kill()
            raise
    return subprocess.CompletedProcess(komut, surec.returncode, stdout, stderr)


def calis(cmd, **k):
    print("$", " ".join(cmd)[:160], file=sys.stderr)
    return alt_surec(cmd, **k)


def ilerleme(mesaj):
    """Sunucu boşta kalma sınırı için ilerleme satırı (stderr; stdout yalnız kaynaklar.json)."""
    sys.stderr.write(f"[topla] {mesaj}\n")
    sys.stderr.flush()


class kalp_atisi:
    """Sessiz uzun adımlarda (kare sayfası, sahne taraması) her `aralik` sn'de bir satır basar."""

    def __init__(self, mesaj, aralik=20):
        self.mesaj, self.aralik, self.dur = mesaj, aralik, threading.Event()

    def __enter__(self):
        def don():
            gecen = 0
            while not self.dur.wait(self.aralik):
                gecen += self.aralik
                ilerleme(f"{self.mesaj} sürüyor ({gecen} sn)")
        self.isci = threading.Thread(target=don, daemon=True)
        self.isci.start()
        return self

    def __exit__(self, *a):
        self.dur.set()
        self.isci.join()


@contextmanager
def yerel_ilerleme(islem, vid):
    baslangic = time.monotonic()
    ilerleme(f"{islem}: {vid}")
    try:
        with kalp_atisi(f"{islem} {vid}"):
            yield
    finally:
        ilerleme(f"{islem} bitti: {vid} ({time.monotonic() - baslangic:.0f} sn)")


def dokum_tamam_mi(dokum, vid, *, youtube_kabul=True):
    """Geçerli JSON, .txt dosyası ve izin verilen kaynak varsa dökümü tamam say."""
    try:
        veri = json.loads((dokum / f"{vid}.json").read_text())
        if not youtube_kabul and isinstance(veri, dict) and veri.get("model") == "youtube":
            return False
        return (dokum / f"{vid}.txt").exists()
    except (OSError, ValueError):
        return False


def atomik_yaz(yol, metin):
    """Geçici dosyaya yaz, sonra os.replace: yarım json kalmaz (kesilirse eski dosya durur)."""
    ara = yol.with_name(yol.name + ".tmp")
    try:
        ara.write_text(metin)
        os.replace(ara, yol)
    finally:
        if ara.exists():
            ara.unlink()


def sha256(yol):
    ozet = hashlib.sha256()
    with yol.open("rb") as dosya:
        for parca in iter(lambda: dosya.read(1024 * 1024), b""):
            kesinti_denetle()
            ozet.update(parca)
    return ozet.hexdigest()


def kare_dosyalari(dizin, onek=""):
    return {yol.name[len(onek):]: yol for yol in sorted(dizin.glob(f"{onek}*.jpg"))
            if SAYFA_ADI.fullmatch(yol.name[len(onek):])}


def paket_whisper_mi(betik):
    secim = os.environ.get("GTA6_TRANSKRIPT")
    if not secim:
        try:
            ayar = json.loads((MOTOR / "ayar.json").read_text())
            secim = ayar.get("transkript", {}).get("betik", "")
        except (OSError, ValueError, AttributeError):
            return True
    if not isinstance(secim, str):
        return False
    try:
        return not secim or (MOTOR / secim).samefile(betik)
    except OSError:
        return False


def dokum_kaynagi():
    try:
        ayar = json.loads((MOTOR / "ayar.json").read_text())
        return ayar.get("transkript", {}).get("kaynak", "youtube-once")
    except (OSError, ValueError, AttributeError):
        return "youtube-once"


def donanim_cozucu():
    if sys.platform != "darwin":
        return False
    try:
        ayar = json.loads((MOTOR / "ayar.json").read_text())
        kip = ayar.get("topla", {}).get("donanim_cozucu")
    except (OSError, ValueError, AttributeError):
        kip = None
    if isinstance(kip, bool):
        return kip
    return os.environ.get("SHORTS_ONCELIK") == "sessiz"


def donanim_uyarisini_ilet(stderr):
    for satir in stderr.splitlines():
        if satir.startswith("UYARI: donanım çözücü başarısız, yazılıma düşüldü ("):
            print(satir, file=sys.stderr, flush=True)


class Onbellek:
    def __init__(self, whisper_yok):
        self.surumler = {}
        self.donanim = donanim_cozucu()
        self.dokum_kaynagi = dokum_kaynagi()
        self.youtube_dokumu = self.dokum_kaynagi == "youtube-once"
        self.whisper_yok = whisper_yok
        self.dokum_model = self.dokum_cihaz = None
        self.uyari_kilidi = threading.Lock()
        self.uyarildi = False
        self.kok = None
        secim = os.environ.get("MOTOR_ONBELLEK")
        if secim == "0":
            return
        try:
            if secim:
                self.kok = Path(secim).expanduser() / "topla"
            else:
                taban = (Path.home() / "Library" / "Caches" if sys.platform == "darwin" else
                         Path(os.environ.get("XDG_CACHE_HOME") or "~/.cache").expanduser())
                self.kok = taban / "shorts-studyo" / "motor" / "topla"
            self.surumler["kare"] = " ".join((sha256(KARE_BETIK), *KARE_ARG))
            self.surumler["sahne.txt"] = " ".join(("ffmpeg", "-nostdin", "-i", "<video>", *SAHNE_ARG))
            self.surumler["analiz"] = sha256(ANALIZ_BETIK) + "1"
            betik = MOTOR / "bin" / "transkript.py"
            if not whisper_yok and paket_whisper_mi(betik):
                model = os.environ.get("GTA6_WHISPER_MODEL", "")
                cpu = os.environ.get("GTA6_WHISPER_CPU", "")
                self.dokum_cihaz = "cpu" if cpu or not shutil.which("nvidia-smi") else "cuda"
                self.dokum_model = model or ("small" if self.dokum_cihaz == "cpu" else "large-v3")
                self.surumler["dokum"] = "\n".join((sha256(betik), DOKUM_DIL, model, cpu))
            elif self.youtube_dokumu:
                self.surumler["dokum"] = None
        except (OSError, RuntimeError, ValueError) as exc:
            self.uyari(exc)

    def uyari(self, hata):
        with self.uyari_kilidi:
            if not self.uyarildi:
                print(f"UYARI: önbellek kullanılamadı: {hata}", file=sys.stderr, flush=True)
                self.uyarildi = True

    def video_dizini(self, video):
        kilit = threading.Lock()

        @cache
        def hesapla():
            if self.kok is not None:
                try:
                    return self.kok / sha256(video)
                except OSError as exc:
                    self.uyari(exc)
            return None

        def al():
            with kilit:
                return hesapla()

        return al

    @contextmanager
    def kilitle(self, dizin):
        with (dizin / ".kilit").open("a") as kilit:
            kilidi_al(kilit)
            yield

    def dokum_surumu(self, dizin):
        veri = json.loads((dizin / "dokum.json").read_text())
        if not isinstance(veri, dict):
            return None
        if veri.get("model") == "youtube":
            return YOUTUBE_DOKUM_SURUMU if self.youtube_dokumu else None
        if veri.get("model") == self.dokum_model and veri.get("cihaz") == self.dokum_cihaz:
            return self.surumler["dokum"]
        return None

    def al(self, dizin_al, tur, hedef):
        if tur not in self.surumler or (dizin := dizin_al()) is None:
            return False
        giris = dizin / tur
        try:
            if not dizin.exists():
                return False
            with self.kilitle(dizin):
                if not giris.exists():
                    return False
                surum = self.dokum_surumu(giris) if tur == "dokum" else self.surumler[tur]
                if surum is None or (giris / "surum.txt").read_text() != surum:
                    return False
                if tur == "kare":
                    adlar = tuple(kare_dosyalari(giris))
                    if "01.jpg" not in adlar:
                        raise ValueError(f"ilk kare sayfası eksik: {giris}")
                elif tur == "dokum":
                    adlar = DOKUM_DOSYALARI
                else:
                    adlar = ("analiz.json" if tur == "analiz" else "sahne.txt",)
                with tempfile.TemporaryDirectory(dir=hedef(adlar[0]).parent) as gecici:
                    ara = Path(gecici)
                    for ad in adlar:
                        shutil.copyfile(giris / ad, ara / ad)
                    kesinti_denetle()
                    for ad in adlar:
                        os.replace(ara / ad, hedef(ad))
            return True
        except (OSError, ValueError) as exc:
            self.uyari(exc)
            return False

    def yaz(self, dizin_al, tur, dosyalar):
        if tur not in self.surumler or (dizin := dizin_al()) is None:
            return
        giris = dizin / tur
        try:
            dizin.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(dir=dizin) as gecici:
                yeni, eski = Path(gecici) / "yeni", Path(gecici) / "eski"
                yeni.mkdir()
                for ad, kaynak in dosyalar.items():
                    shutil.copyfile(kaynak, yeni / ad)
                surum = self.dokum_surumu(yeni) if tur == "dokum" else self.surumler[tur]
                if surum is None:
                    return
                (yeni / "surum.txt").write_text(surum)
                with self.kilitle(dizin):
                    if giris.exists():
                        os.replace(giris, eski)
                    try:
                        os.replace(yeni, giris)
                    except OSError:
                        if eski.exists():
                            os.replace(eski, giris)
                        raise
        except (OSError, ValueError) as exc:
            self.uyari(exc)


def kare_hazirla(kare_dir, vid, video, onbellek, dizin):
    kesinti_denetle()
    try:
        (kare_dir / f"{vid}_sahne.txt").unlink(missing_ok=True)
        for sayfa in kare_dosyalari(kare_dir, f"{vid}_").values():
            sayfa.unlink(missing_ok=True)
        if onbellek.al(dizin, "kare", lambda ad: kare_dir / f"{vid}_{ad}"):
            ilerleme(f"kare sayfası: {vid} (önbellekten)")
            return True
        with yerel_ilerleme("kare sayfası", vid):
            donanim = ["--donanim"] if onbellek.donanim else []
            sonuc = calis([str(KARE_BETIK), str(video), *KARE_ARG, *donanim,
                           "--cikti", str(kare_dir / f"{vid}_%02d.jpg")],
                          capture_output=True, text=True, errors="replace")
            if sonuc.returncode:
                raise RuntimeError(sonuc.stderr.strip())
            donanim_uyarisini_ilet(sonuc.stderr)
            sayfalar = kare_dosyalari(kare_dir, f"{vid}_")
            if "01.jpg" not in sayfalar:
                raise RuntimeError("ilk kare sayfası yok")
            onbellek.yaz(dizin, "kare", sayfalar)
        return True
    except BaseException as exc:
        for sayfa in kare_dosyalari(kare_dir, f"{vid}_").values():
            sayfa.unlink(missing_ok=True)
        if not isinstance(exc, Exception):
            raise
        print(f"UYARI: kare sayfası üretilemedi ({vid}): {exc}", file=sys.stderr)
        return False


def sahne_tara(video, donanim):
    for donanimli in (True, False) if donanim else (False,):
        secenek = ["-hwaccel", "videotoolbox"] if donanimli else []
        sonuc = alt_surec(["ffmpeg", "-nostdin", *secenek, "-i", str(video), *SAHNE_ARG],
                          capture_output=True, text=True, errors="replace")
        kesinti_denetle()
        kod = sonuc.returncode
        if kod == 255 or any(kod in (-iptal, 128 + iptal) for iptal in (signal.SIGINT, signal.SIGKILL, signal.SIGTERM)):
            raise SystemExit(128 - kod if kod < 0 else kod)
        if not kod or not donanimli:
            return sonuc
        print("UYARI: donanım çözücü başarısız, yazılıma düşüldü (topla)", file=sys.stderr, flush=True)


def sahne_hazirla(kare_dir, vid, video, onbellek, dizin, kare, paralel):
    try:
        if (not paralel or kare.done()) and not kare.result():
            ilerleme(f"sahne taraması: {vid} (kare sayfası başarısız, atlandı)")
            return
        sahne_yolu = kare_dir / f"{vid}_sahne.txt"
        with tempfile.TemporaryDirectory(dir=kare_dir) as gecici:
            ara = Path(gecici) / "sahne.txt"
            onbellekten = onbellek.al(dizin, "sahne.txt", lambda ad: ara)
            if not onbellekten:
                with yerel_ilerleme("sahne taraması", vid):
                    sonuc = sahne_tara(video, onbellek.donanim)
                    if sonuc.returncode:
                        raise RuntimeError(son_satirlar(sonuc.stderr))
                    sahne = [satir.split("pts_time:")[1].split()[0] for satir in sonuc.stderr.splitlines() if "pts_time:" in satir]
                    ara.write_text("\n".join(sahne) + "\n")
            if not kare.result():
                ilerleme(f"sahne taraması: {vid} (kare sayfası başarısız, atlandı)")
                return
            kesinti_denetle()
            os.replace(ara, sahne_yolu)
            if onbellekten:
                ilerleme(f"sahne taraması: {vid} (önbellekten)")
            else:
                onbellek.yaz(dizin, "sahne.txt", {"sahne.txt": sahne_yolu})
    except Exception as exc:
        print(f"UYARI: sahne taraması üretilemedi ({vid}): {exc}", file=sys.stderr)


def analiz_hazirla(kare_dir, vid, video, onbellek, dizin):
    kesinti_denetle()
    hedef = kare_dir / f"{vid}_analiz.json"
    if hedef.is_file():
        ilerleme(f"kare analizi: {vid} (var, atlandı)")
        return
    if onbellek.al(dizin, "analiz", lambda ad: hedef):
        ilerleme(f"kare analizi: {vid} (önbellekten)")
        return
    with yerel_ilerleme("kare analizi", vid), tempfile.TemporaryDirectory(dir=kare_dir) as gecici:
        ara = Path(gecici) / "analiz.json"
        ortam = {**os.environ, "UV_OFFLINE": "1", "UV_PYTHON_DOWNLOADS": "never"}
        donanim = ["--donanim"] if onbellek.donanim else []
        sonuc = calis([str(ANALIZ_BETIK), str(video), *donanim, "--cikti", str(ara)], capture_output=True,
                      text=True, errors="replace", env=ortam)
        if sonuc.returncode:
            raise RuntimeError(son_satirlar(sonuc.stderr))
        donanim_uyarisini_ilet(sonuc.stderr)
        kesinti_denetle()
        os.replace(ara, hedef)
        onbellek.yaz(dizin, "analiz", {"analiz.json": hedef})


def son_satirlar(stderr):
    return " | ".join(stderr.strip().splitlines()[-3:]) or "?"


def dosya_kimligi(yol):
    try:
        return yol.stat().st_ino
    except OSError:
        return None


def youtube_json3_cevir(veri: dict, sure: float | None) -> dict:
    """YouTube json3 altyazısını kaynak dökümü biçimine çevir."""
    segments, words = [], []
    for olay in veri["events"]:
        parcalar = olay.get("segs", [])
        metin = "".join(parca.get("utf8", "") for parca in parcalar).strip()
        if not metin:
            continue
        bas = olay["tStartMs"]
        son = bas + olay["dDurationMs"]
        bitis = round(son / 1000, 3)
        if segments and segments[-1]["text"] == metin:
            segments[-1]["end"] = max(segments[-1]["end"], bitis)
            continue
        segment_baslangic = round(bas / 1000, 3)
        if segments:
            segment_baslangic = max(segment_baslangic, segments[-1]["start"])
        segments.append({"id": len(segments), "start": segment_baslangic,
                         "end": max(segment_baslangic, bitis), "text": metin})
        for parca in parcalar:
            kelime = parca.get("utf8", "").strip()
            if not kelime:
                continue
            baslangic = round(min(bas + parca.get("tOffsetMs", 0), son) / 1000, 3)
            if words:
                onceki = words[-1]
                baslangic = max(baslangic, onceki["start"])
                onceki["end"] = min(onceki["end"], baslangic)
            words.append({"word": kelime, "start": baslangic, "end": max(baslangic, bitis)})

    dokum = {"language": DOKUM_DIL, "model": "youtube", "cihaz": "youtube",
             "text": " ".join(segment["text"] for segment in segments), "segments": segments, "words": words}
    if sure is not None:
        dokum["duration"] = round(sure, 3)
    return dokum


def srt_zaman(t):
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


def youtube_dokumu_yaz(dokum, gecici, vid, url, sure, manuel_diller):
    try:
        gecici.mkdir()
        try:
            sonuc = alt_surec(["yt-dlp", "--skip-download", "--write-subs", "--write-auto-subs",
                               "--sub-langs", "en.*,en", "--sub-format", "json3", "--no-warnings",
                               "-o", str(gecici / "%(id)s.%(ext)s"), "--", url],
                              capture_output=True, text=True, errors="replace", timeout=120)
            if sonuc.returncode:
                return False
            altyazilar = {yol.name[len(vid) + 1:-len(".json3")]: yol
                          for yol in gecici.glob(f"{vid}.en*.json3")}
            if not altyazilar:
                return False
            # Meta verideki diller insan yazımıdır. yt-dlp de varsa bu dilleri önce listeler.
            onek = f"{vid}: Downloading subtitles: "
            diller = next((satir.split(onek, 1)[1] for satir in (sonuc.stdout or "").splitlines() if onek in satir), "")
            dil = next((dil for dil in (*manuel_diller, *diller.split(", ")) if dil in altyazilar), min(altyazilar))
            veri = youtube_json3_cevir(json.loads(altyazilar[dil].read_text(encoding="utf-8")), sure)
            if not veri["segments"]:
                return False
            srt = "\n".join(f"{s['id'] + 1}\n{srt_zaman(s['start'])} --> {srt_zaman(s['end'])}\n{s['text']}\n"
                            for s in veri["segments"])
            ciktilar = {".txt": veri["text"] + "\n", ".srt": srt, ".json": json.dumps(veri, ensure_ascii=False, indent=1)}
            for uzanti, icerik in ciktilar.items():
                (gecici / (vid + uzanti)).write_text(icerik, encoding="utf-8")
            kesinti_denetle()
            # Geçerli ama eksik eski bir döküm, yeni .txt taşınınca tamamlanmış görünmesin.
            (dokum / f"{vid}.json").unlink(missing_ok=True)
            for uzanti in ciktilar:  # Tamamlanma işareti .json en son.
                os.replace(gecici / (vid + uzanti), dokum / (vid + uzanti))
            return True
        finally:
            shutil.rmtree(gecici, ignore_errors=True)
    except (OSError, subprocess.TimeoutExpired, ValueError, TypeError, KeyError, AttributeError, OverflowError):
        return False


def dokum_hazirla(dokum, videolar, onbellek):
    if not videolar or (onbellek.whisper_yok and not onbellek.youtube_dokumu):
        return
    # Aynı işin iki çalışması .yt dizinini ve döküm çıktılarını paylaşır.
    kilit = os.open(dokum, os.O_RDONLY | os.O_DIRECTORY)
    try:
        kilidi_al(kilit)
        kaynak_dokumlerini_uret(dokum, videolar, onbellek)
    finally:
        os.close(kilit)


def kaynak_dokumlerini_uret(dokum, videolar, onbellek):
    bekleyen = {}
    for vid, (video, dizin, url, sure, manuel_diller) in videolar.items():
        gecici = dokum / f".yt-{vid}"
        shutil.rmtree(gecici, ignore_errors=True)  # Zorla sonlandırılmış önceki çalışmadan kalabilir.
        if dokum_tamam_mi(dokum, vid, youtube_kabul=onbellek.dokum_kaynagi != "whisper"):
            ilerleme(f"döküm: {vid} (var, atlandı)")
            continue
        dosyalar = {ad: dokum / f"{vid}{Path(ad).suffix}" for ad in DOKUM_DOSYALARI}
        if onbellek.al(dizin, "dokum", lambda ad: dosyalar[ad]):
            ilerleme(f"döküm: {vid} (önbellekten)")
            continue
        if onbellek.youtube_dokumu:
            if youtube_dokumu_yaz(dokum, gecici, vid, url, sure, manuel_diller):
                ilerleme(f"döküm: {vid} (YouTube altyazısı)")
                onbellek.yaz(dizin, "dokum", dosyalar)
                continue
            ilerleme(f"döküm: {vid} (YouTube altyazısı alınamadı)")
        if not onbellek.whisper_yok:
            bekleyen[vid] = (video, dizin, dosyalar, dosya_kimligi(dosyalar["dokum.json"]))
    if not bekleyen:
        return
    vidler = ", ".join(bekleyen)
    try:
        with yerel_ilerleme("döküm", vidler):
            sonuc = calis([str(MOTOR / "motor.sh"), "transkript-coklu", str(dokum), DOKUM_DIL,
                           *(str(video) for video, _, _, _ in bekleyen.values())],
                          stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, errors="replace")
            if sonuc.stderr:
                print(sonuc.stderr.rstrip(), file=sys.stderr)
            if sonuc.returncode:
                print(f"UYARI: döküm üretilemedi ({vidler}): {son_satirlar(sonuc.stderr)}", file=sys.stderr)
            for vid, (_, dizin, dosyalar, eski_json) in bekleyen.items():
                if (dosya_kimligi(dosyalar["dokum.json"]) != eski_json and dokum_tamam_mi(dokum, vid)
                        and all(yol.is_file() for yol in dosyalar.values())):
                    onbellek.yaz(dizin, "dokum", dosyalar)
    except Exception as exc:
        print(f"UYARI: döküm üretilemedi ({vidler}): {exc}", file=sys.stderr)


class IncelemeAraciYok(Exception):
    """ffprobe/ffmpeg yok ya da zaman aşımı: dosya bozuk DEĞİL, doğrulanamadı (silinmez)."""


_YARIM = re.compile(r"partial file|truncat|Invalid data|moov atom|end of file|corrupt", re.I)


def video_saglam_mi(yol):
    """True/False. ffprobe: görüntü akışı var ve süre > 0; ayrıca SON bölümden bir kare çözülebilmeli (başı tam,
    gövdesi eksik faststart mp4 sağlam sayılmaz). Son konum görüntü akışının KENDİ süresinden alınır (-ss d-2):
    sesi görüntüden uzun/kısa dosyada dosya sonuna göre (-sseof) bakmak yanıltırdı; akış süresi yoksa -sseof.
    Araç yok/zaman aşımı -> IncelemeAraciYok (dosya bozuk sayılmaz)."""
    try:
        r = alt_surec(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                            "format=duration:stream=codec_type,duration", "-of", "json", str(yol)],
                           capture_output=True, text=True, errors="replace", timeout=60)
        try:
            d = json.loads(r.stdout or "{}")
            if r.returncode or not d.get("streams") or not float(d["format"]["duration"]) > 0:
                return False
        except (ValueError, KeyError, TypeError):
            return False
        try:
            akis_sure = float(d["streams"][0].get("duration"))
        except (TypeError, ValueError):
            akis_sure = None
        konum = ["-ss", f"{max(0.0, akis_sure - 2):.3f}"] if akis_sure and akis_sure > 0 else ["-sseof", "-2"]
        t = alt_surec(["ffmpeg", "-nostdin", "-v", "error", *konum, "-i", str(yol), "-map", "0:v:0",
                            "-vf", "scale=16:16", "-pix_fmt", "gray", "-frames:v", "1", "-f", "rawvideo", "-"],
                           capture_output=True, timeout=120)
        return t.returncode == 0 and len(t.stdout) >= 256 and not _YARIM.search(t.stderr.decode(errors="replace"))
    except (OSError, subprocess.TimeoutExpired) as e:
        raise IncelemeAraciYok(f"{e.__class__.__name__}: {e}")


_KALICI = re.compile(r"private video|video unavailable|has been removed|video is (no longer|not) available|"
                     r"account .* terminated|members[- ]only", re.I)
_GECICI = re.compile(r"HTTP Error (403|5\d\d|429)|timed out|Temporary failure|temporarily|Connection|Unable to download|"
                     r"Network is unreachable|try again later|Sign in to confirm|not a bot|rate[- ]?limit|"
                     r"Too Many Requests|captcha|proxy|SSL|certificate|HTTP Error|No space left|server unavailable", re.I)


def kalici_hata_mi(stderr):
    """yt-dlp'nin `ERROR:` satırları videonun kalıcı olarak alınamadığını söylüyor mu (özel/silinmiş/hesap kapalı/
    üyelere özel)? YALNIZ ERROR satırlarına bakılır; geçici/ağ/bot-doğrulama izi ya da kuşku varsa False (tekrar denenir)."""
    satirlar = [x for x in (stderr or "").splitlines() if x.lstrip().startswith("ERROR:")]
    if not satirlar:
        return False
    metin = "\n".join(satirlar)
    return bool(_KALICI.search(metin)) and not _GECICI.search(stderr)


def is_json_yaz(J, aday, kayit):
    """isler/<ad>/is.json: aday, oyun, tur. Varsa yalnız bu üç anahtar güncellenir, ötekiler kalır."""
    o = kayit.get("oyun")
    try:
        oyun = oyunmod.oyun_bilgisi({"oyun": {"ad": o} if isinstance(o, str) else o} if o else {})
    except ValueError as e:
        sys.exit(f"hata: aday kaydındaki oyun geçersiz: {e}")
    yol = J / "is.json"
    try:
        mevcut = json.loads(yol.read_text()) if yol.exists() else {}
        if not isinstance(mevcut, dict):
            raise ValueError("nesne değil")
    except (OSError, ValueError) as e:
        sys.exit(f"hata: {yol} okunamadı ({e}); elle düzeltin ya da silin")
    mevcut.update({"aday": aday, "oyun": oyun, "tur": kayit.get("tur")})
    J.mkdir(parents=True, exist_ok=True)
    atomik_yaz(yol, json.dumps(mevcut, ensure_ascii=False, indent=1) + "\n")


def indir(urller, azami, ham, kaynaklar, hatalar):
    kanallar = set()
    harfler = iter("ABCDEFGH")
    for url in urller:
        if len(kaynaklar) >= azami:
            break
        ilerleme(f"meta: {url}")
        r = alt_surec(["yt-dlp", "-j", "--skip-download", "--no-warnings", "--", url], capture_output=True, text=True, errors="replace")
        m = None
        kalici = False
        if r.returncode:
            if r.stderr.strip():
                print(r.stderr.strip(), file=sys.stderr)
            kalici = kalici_hata_mi(r.stderr)
        else:
            try:
                m = json.loads(r.stdout.splitlines()[0])
                vid = m["id"]
                if not isinstance(vid, str) or not re.fullmatch(r"[\w.-]+", vid) or vid.startswith("."):
                    raise ValueError(f"geçersiz video kimliği {vid!r}")
            except (ValueError, IndexError, KeyError, TypeError) as e:
                print(f"meta veri okunamadı ({e.__class__.__name__}: {e}): {url}", file=sys.stderr)
                m = None
        if m is None:
            print(f"meta veri alınamadı: {url}", file=sys.stderr)
            hatalar.append((url, "meta veri (yt-dlp -j)", kalici))
            continue
        kaynak_anahtari = m.get("channel_id") or m.get("channel")   # kimlik yoksa kanal adı
        if kaynak_anahtari in kanallar:
            continue
        hedef = ham / f"{vid}.mp4"
        try:
            if hedef.exists() and not video_saglam_mi(hedef):   # yarım kalmış birleşme/indirme hazır sanılmaz
                print(f"UYARI: {hedef.name} bozuk ya da yarım; silinip yeniden indirilecek", file=sys.stderr)
                hedef.unlink()
            kalici = False
            if not hedef.exists():   # inmiş sağlam dosya yeniden inmez; yt-dlp kalan .part'ı kendisi sürdürür
                ilerleme(f"indirme: {url}")
                # --newline: her ilerleme güncellemesi ayrı satır; yt-dlp stdout'u stderr'e akar (stdout yalnız JSON kalır)
                dr = calis(["yt-dlp", "-f", "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[height<=1080]", "--merge-output-format",
                            "mp4", "--write-info-json", "--newline", "-o", str(ham / "%(id)s.%(ext)s"), "--", url],
                           stdout=sys.stderr, stderr=subprocess.PIPE, text=True, errors="replace")
                if dr.stderr and dr.stderr.strip():
                    print(dr.stderr.strip(), file=sys.stderr)
                kalici = dr.returncode != 0 and kalici_hata_mi(dr.stderr)
                if hedef.exists() and not video_saglam_mi(hedef):
                    hedef.unlink()
        except IncelemeAraciYok as e:
            sys.exit(f"hata: ffprobe/ffmpeg çalıştırılamadı ({e}); {hedef.name} bozuk sayılıp silinmedi. "
                     "ffmpeg kurulumunu denetleyip yeniden çalıştırın")
        if not hedef.exists():
            print(f"indirilemedi: {url}", file=sys.stderr)
            hatalar.append((url, "indirme", kalici))
            continue
        h = next(harfler)
        bag = ham.parent / f"{h}.mp4"
        if bag.is_symlink() or bag.exists():
            bag.unlink()
        bag.symlink_to(os.path.relpath(hedef, bag.parent))   # göreli: ham/<id>.mp4 (iş dizini taşınınca kırılmaz)
        kanallar.add(kaynak_anahtari)
        kaynaklar[h] = {"dosya": f"kaynak/{h}.mp4", "kanal": m.get("channel"),
                        "etiket": "@" + (m.get("uploader_id") or m.get("channel", "")).lstrip("@"),
                        "url": m.get("webpage_url"), "tarih": m.get("upload_date"), "sure": m.get("duration"),
                        "baslik": m.get("title")}
        altyazilar = m.get("subtitles")
        manuel_diller = tuple(altyazilar) if isinstance(altyazilar, dict) else ()
        yield vid, hedef, url, m.get("duration"), manuel_diller


def isci_sayisi():
    varsayilan = max(2, min(4, (os.cpu_count() or 4) // 2))
    secim = os.environ.get("MOTOR_TOPLA_ISCI")
    if not secim:
        return varsayilan
    try:
        sayi = int(secim)
        if sayi >= 1:
            return sayi
    except ValueError:
        pass
    print(f"UYARI: MOTOR_TOPLA_ISCI pozitif tamsayı olmalı; {varsayilan} kullanılıyor", file=sys.stderr)
    return varsayilan


def kaynaklari_hazirla(urller, azami, whisper_yok, is_dir, ham, kaynaklar, hatalar):
    kare_dir = is_dir / "kare"
    videolar, isler = {}, []
    paralel = len(urller) > 1 and azami > 1
    with kalp_atisi("toplama"):
        onbellek = Onbellek(whisper_yok)
        with ThreadPoolExecutor(max_workers=isci_sayisi()) as havuz:
            try:
                for vid, video, url, sure, manuel_diller in indir(urller, azami, ham, kaynaklar, hatalar):
                    if vid in videolar:
                        continue
                    dizin = onbellek.video_dizini(video)
                    videolar[vid] = (video, dizin, url, sure, manuel_diller)
                    if (kare_dir / f"{vid}_01.jpg").exists() and (kare_dir / f"{vid}_sahne.txt").exists():
                        ilerleme(f"kare sayfası: {vid} (var, atlandı)")
                        ilerleme(f"sahne taraması: {vid} (var, atlandı)")
                    else:
                        kare = havuz.submit(kare_hazirla, kare_dir, vid, video, onbellek, dizin)
                        sahne = havuz.submit(sahne_hazirla, kare_dir, vid, video, onbellek, dizin, kare, paralel)
                        isler.extend((("kare sayfası", vid, kare), ("sahne taraması", vid, sahne)))
                    analiz = havuz.submit(analiz_hazirla, kare_dir, vid, video, onbellek, dizin)
                    isler.append(("kare analizi", vid, analiz))
                dokum_hazirla(is_dir / "dokum", videolar, onbellek)
                for islem, vid, istek in isler:
                    try:
                        istek.result()
                    except Exception as exc:
                        print(f"UYARI: {islem} üretilemedi ({vid}): {exc}", file=sys.stderr)
                kesinti_denetle()
            except BaseException:
                durdur(signal.SIGTERM)
                havuz.shutdown(cancel_futures=True)
                raise


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ad")
    ap.add_argument("urller", nargs="*")
    ap.add_argument("--aday")
    ap.add_argument("--azami", type=int, default=3)
    ap.add_argument("--whisper-yok", action="store_true")
    a = ap.parse_args()
    oyunmod.eel_verisini_denetle()
    urller = list(a.urller)
    aday_kaydi = None
    if a.aday:
        try:
            onayli = oyunmod.kuyruk_dizini(a.aday, oyunmod.kuyruk_koku()) / "onaylanan.jsonl"
        except ValueError as e:
            sys.exit(f"hata: {e}")
        if not onayli.exists():
            sys.exit(f"hata: onaylanan aday yok: {a.aday} ({onayli} bulunamadı)")
        bulundu = False
        for x in onayli.read_text().splitlines():
            if not x.strip():
                continue
            d = json.loads(x)
            if d["id"] == a.aday:
                bulundu = True
                aday_kaydi = d
                urller += [v["url"] for v in d.get("videolar", [])]
        if not bulundu:
            sys.exit(f"hata: aday onaylananlar arasında değil: {a.aday} ({onayli})")
    J = oyunmod.isler_koku() / a.ad
    if aday_kaydi is not None:   # oyun kimliği indirmeden önce işe yazılır; sonraki adımlar (kontrol, paket) buradan okur
        is_json_yaz(J, a.aday, aday_kaydi)
    ham = J / "kaynak" / "ham"
    ham.mkdir(parents=True, exist_ok=True)
    (J / "dokum").mkdir(exist_ok=True)
    (J / "kare").mkdir(exist_ok=True)
    kaynaklar, hatalar = {}, []
    kaynaklari_hazirla(urller, a.azami, a.whisper_yok, J, ham, kaynaklar, hatalar)
    if len(kaynaklar) < 2:
        print("UYARI: 2'den az bağımsız kaynak indirildi; kural gereği bu iş kurgulanmaz.", file=sys.stderr)
    atomik_yaz(J / "kaynaklar.json", json.dumps(kaynaklar, ensure_ascii=False, indent=1))
    print(json.dumps(kaynaklar, ensure_ascii=False, indent=1))
    # hata yokken ya da yalnız KALICI hatalarla (özel/silinmiş/kapalı video) az kaynak bugünkü gibi 0: görüntü yetersiz,
    # tekrar denemek işe yaramaz. Ağ/bilinmeyen hata varsa 3: bağlantı düzelince yeniden çalıştırılır.
    if len(kaynaklar) < 2 and any(not k for _, _, k in hatalar):
        print(f"HATA: yalnız {len(kaynaklar)} bağımsız kaynak hazırlanabildi (en az 2 gerekir); başarısız adımlar:",
              file=sys.stderr)
        for url, tur, k in hatalar:
            print(f"  - {tur}: {url}" + (" (kalıcı: video alınamaz)" if k else ""), file=sys.stderr)
        print("kaynaklar.json yine de yazıldı. Ağı/bağlantıyı denetleyip komutu yeniden çalıştırın "
              "(inmiş sağlam dosyalar yeniden indirilmez).", file=sys.stderr)
        sys.exit(3)

if __name__ == "__main__":
    signal.signal(signal.SIGTERM, durdur)
    signal.signal(signal.SIGINT, durdur)
    main()
