#!/usr/bin/env python3
"""SESLENDİR adımı için Cartesia Sonic TTS: isler/<iş>/metin.txt -> isler/<iş>/ses/anlatim/ham.mp3

Motorun TTS sözleşmesi: ham.mp3 üretmek yeter; sonra `motor.sh sik <iş>` ve `motor.sh zaman <iş>`.

Kullanım:
  tts_cartesia.py voices [--lang en] [--q <ara>]            # sesleri listele (id, ad, açıklama)
  tts_cartesia.py <iş> [--voice <id>] [--speed 1.1] [--emotion excited] [--model sonic-3.6] [--force]
  tts_cartesia.py say "<metin>" [--voice <id>] [-o dosya.mp3]   # varsayılan çıktı: isler/_ses-deneme/deneme.mp3

Ses kimliği verilmezse ayar.json > seslendir.cartesia.ses kullanılır.
API anahtarı (dosyaya, sohbete, komut satırına yazılmaz), sırayla:
  1. ortam değişkeni CARTESIA_API_KEY
  2. macOS Anahtar Zinciri, servis adı ayar.json > seslendir.cartesia.anahtar_zinciri (varsayılan "sliverstudio-cartesia")
Önbellek: ham.mp3 yanında ham.json (metin+ayar özeti); aynıysa yeniden ücret ödenmez (--force ile yeniden üretir).
ham.mp3 var ama ham.json yoksa/bozuksa/mp3 özeti (ham.json > mp3_sha256) tutmuyorsa (başkasının ya da elle konan
ses) --force olmadan reddedilir. Sentez dönene kadar hiçbir dosyaya dokunulmaz (API hatasında eski ses+meta kalır);
sonra iz (ham.uretiliyor = özet + yeni mp3 sha256), mp3, varsa ham.kelimeler.json ve meta atomik yazılır, iz silinir.
Kesilirse iz sayesinde meta ücretsiz tamamlanır. İş ses dizini flock ile kilitlenir. sha'sız eski biçimli ham.json
geçerli sayılır. Kelime zamanı bayrağı (ayar ya da GTA6_KELIME_ZAMANI=1) önbellek özetini değiştirmez.
İş adı ^[A-Za-z0-9][A-Za-z0-9_-]*$ olmalı. İş kökü: MOTOR_ISLER ya da <motor>/kanallar/easter-egg-lab/isler.
"""
import argparse
import base64
import fcntl
import hashlib
import http.client
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import oyun as oyunmod

MOTOR = Path(__file__).resolve().parents[1]
API = "https://api.cartesia.ai"
VERSION = "2026-08-14"
AYAR = json.loads((MOTOR / "ayar.json").read_text()).get("seslendir", {}).get("cartesia", {})


def api_key():
    k = os.environ.get("CARTESIA_API_KEY")
    if k:
        return k.strip()
    servis = AYAR.get("anahtar_zinciri", "sliverstudio-cartesia")
    try:
        return subprocess.run(["security", "find-generic-password", "-s", servis, "-w"],
                              capture_output=True, text=True, errors="replace", check=True).stdout.strip()
    except Exception:
        sys.exit(f"Cartesia API anahtarı yok: CARTESIA_API_KEY ya da Anahtar Zinciri servisi '{servis}'")


IS_ADI = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]*$")


def say_cikti(out):
    """say çıktısı: verilmediyse isler/_ses-deneme/deneme.mp3 (çalışma dizinini kirletmez)."""
    return Path(out) if out else oyunmod.isler_koku() / "_ses-deneme" / "deneme.mp3"


def istek(yol, govde=None, kabul="application/json"):
    r = urllib.request.Request(API + yol, data=json.dumps(govde).encode() if govde is not None else None,
                               method="POST" if govde is not None else "GET",
                               headers={"Authorization": f"Bearer {api_key()}", "Cartesia-Version": VERSION,
                                        "Content-Type": "application/json", "Accept": kabul})
    try:
        return urllib.request.urlopen(r, timeout=180)
    except urllib.error.HTTPError as e:
        sys.exit(f"Cartesia {e.code}: {e.read().decode(errors='replace')[:400]}")


def sentez_govdesi(metin, ses, model, hiz, duygu, dil, bicim):
    govde = {"model_id": model, "transcript": metin, "voice": {"mode": "id", "id": ses}, "language": dil,
             "output_format": bicim}
    gc = {k: v for k, v in (("speed", hiz), ("emotion", duygu)) if v is not None}
    if gc:
        govde["generation_config"] = gc
    return govde


def sentez(metin, ses, model, hiz=None, duygu=None, dil="en"):
    govde = sentez_govdesi(metin, ses, model, hiz, duygu, dil,
                           {"container": "mp3", "sample_rate": 44100, "bit_rate": 192000})
    veri = istek("/tts/bytes", govde, kabul="audio/mpeg").read()
    if len(veri) < 1000:
        sys.exit(f"Cartesia boş/çok kısa ses döndü ({len(veri)} bayt)")
    return veri


def sse_hatasi(baslik, mesaj):
    sys.exit(f"Cartesia SSE hatası: {baslik}: {mesaj} (ücret alınmış olabilir)")


class EksikSse(Exception):
    def __init__(self, pcm, baslik, mesaj):
        super().__init__(" ".join(f"{baslik}: {mesaj}".split()))
        self.pcm = pcm


def sse_verileri(akis):
    veri = []
    kopma = None
    try:
        for satir in akis:
            satir = satir.rstrip(b"\r\n")
            if satir.startswith(b"data:"):
                veri.append(satir[5:].lstrip(b" "))
            elif not satir and veri:
                yield b"\n".join(veri)
                veri.clear()
        # HTTPResponse.readline eksik Content-Length gövdesinde sessizce EOF dönebilir.
        if isinstance(akis, http.client.HTTPResponse) and akis.length:
            raise http.client.IncompleteRead(b"", akis.length)
    except (OSError, http.client.HTTPException) as e:
        kopma = e
    if veri:
        yield b"\n".join(veri)
    if kopma is not None:
        raise kopma


def sse_kelimeleri(olay):
    z = olay["word_timestamps"]
    sozler, baslar, sonlar = z["words"], z["start"], z["end"]
    if not all(isinstance(dizi, list) for dizi in (sozler, baslar, sonlar)):
        raise ValueError("kelime ve zaman listeleri gerekli")
    if not len(sozler) == len(baslar) == len(sonlar):
        raise ValueError("kelime ve zaman dizilerinin uzunlukları farklı")
    gelen = []
    for w, a, b in zip(sozler, baslar, sonlar):
        if not (isinstance(w, str) and w.strip() and type(a) in (int, float) and type(b) in (int, float)
                and math.isfinite(a) and math.isfinite(b) and a <= b):
            raise ValueError("geçersiz kelime zamanı")
        gelen.append({"word": w, "start": a, "end": b})
    return gelen


def sse_ayristir(akis):
    """SSE çerçevelerinden mono PCM ve kelime zamanlarını toplar."""
    pcm = bytearray()
    kelimeler, anahtarlar = [], []
    done = False
    zaman_hatasi = False
    akis_hatasi = None
    try:
        for veri in sse_verileri(akis):
            try:
                olay = json.loads(veri)
            except ValueError as e:
                akis_hatasi = ("Geçersiz olay", str(e))
                continue
            tur = olay.get("type") if isinstance(olay, dict) else None
            if tur == "chunk":
                try:
                    pcm.extend(base64.b64decode(olay["data"], validate=True))
                except (KeyError, TypeError, ValueError) as e:
                    akis_hatasi = ("Geçersiz olay", str(e))
            elif tur == "timestamps" and not zaman_hatasi:
                try:
                    gelen = sse_kelimeleri(olay)
                except (KeyError, TypeError, ValueError, OverflowError):
                    zaman_hatasi = True
                    continue
                yeni = [(k["word"], k["start"]) for k in gelen]
                # Birikimli olay baştan, artımlı olay önceki olayın sonundan örtüşebilir.
                ortak = next((n for n in range(min(len(yeni), len(anahtarlar)), 0, -1)
                              if yeni[:n] in (anahtarlar[:n], anahtarlar[-n:])), 0)
                kelimeler.extend(gelen[ortak:])
                anahtarlar.extend(yeni[ortak:])
            elif tur == "error":
                akis_hatasi = (olay.get("title") or "Sunucu hatası", olay.get("message") or "ayrıntı yok")
            elif tur == "done":
                done = True
    except (OSError, http.client.HTTPException) as e:
        akis_hatasi = ("Bağlantı kesildi", str(e))
    if not done and akis_hatasi is None:
        akis_hatasi = ("Eksik akış", "done olayı gelmeden akış sona erdi")
    if akis_hatasi is not None:
        if pcm:
            raise EksikSse(bytes(pcm), *akis_hatasi)
        sse_hatasi(*akis_hatasi)
    if not pcm:
        sse_hatasi("Geçersiz PCM", "0 bayt")
    if zaman_hatasi or not kelimeler:
        print("UYARI: Cartesia kelime zamanları okunamadı; whisper kullanılacak", file=sys.stderr)
        kelimeler.clear()
    kelimeler.sort(key=lambda k: k["start"])
    return bytes(pcm), kelimeler


def pcm_mp3(pcm):
    # Xing başlığı geri dönüp yazılabilen bir dosya ister; stdout'a yazılırsa
    # çözücü LAME kodlayıcı gecikmesini ve sondaki dolguyu kesemez.
    with tempfile.TemporaryDirectory() as dizin:
        mp3 = Path(dizin) / "ses.mp3"
        r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-f", "s16le", "-ar", "44100", "-ac", "1", "-i", "-",
                            "-c:a", "libmp3lame", "-b:a", "192k", "-ar", "44100", "-write_xing", "1", str(mp3)],
                           input=pcm, capture_output=True)
        if r.returncode:
            sse_hatasi("MP3 kodlama hatası", r.stderr.decode(errors="replace").strip())
        return mp3.read_bytes()


def sentez_sse(metin, ses, model, hiz=None, duygu=None, dil="en"):
    if not shutil.which("ffmpeg"):
        sys.exit("Cartesia SSE için ffmpeg gerekli")
    govde = sentez_govdesi(metin, ses, model, hiz, duygu, dil,
                           {"container": "raw", "encoding": "pcm_s16le", "sample_rate": 44100})
    govde["add_timestamps"] = True
    pcm = b""
    try:
        with istek("/tts/sse", govde, kabul="text/event-stream") as akis:
            pcm, kelimeler = sse_ayristir(akis)
    except (OSError, http.client.HTTPException) as e:
        if pcm:
            raise EksikSse(pcm, "Bağlantı kesildi", str(e)) from e
        sse_hatasi("Bağlantı kesildi", str(e))
    if not pcm or len(pcm) % 2:
        sse_hatasi("Geçersiz PCM", f"{len(pcm)} bayt")
    try:
        return pcm_mp3(pcm), kelimeler
    except OSError as e:
        sse_hatasi("MP3 kodlama hatası", str(e))


def eksik_sesi_kaydet(yol, pcm):
    if len(pcm) % 2 and len(pcm) > 1:
        pcm = pcm[:-1]  # kopan akışın sonunda yarım bir s16le örneği kalabilir
    veri = pcm_mp3(pcm)
    with tempfile.NamedTemporaryFile(dir=yol.parent, prefix=yol.name + ".", suffix=".tmp", delete=False) as dosya:
        ara = Path(dosya.name)
        try:
            dosya.write(veri)
            dosya.flush()
            os.fsync(dosya.fileno())
            os.replace(ara, yol)
        finally:
            ara.unlink(missing_ok=True)


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "voices":
        ap = argparse.ArgumentParser(); ap.add_argument("cmd"); ap.add_argument("--lang", default="en"); ap.add_argument("--q")
        a = ap.parse_args()
        qs = {"limit": 100, "language": a.lang, **({"q": a.q} if a.q else {})}
        d = json.load(istek("/voices?" + urllib.parse.urlencode(qs)))
        for v in d.get("data", d if isinstance(d, list) else []):
            print(f"{v['id']}  {v.get('name', '')[:28]:28}  {(v.get('description') or '')[:90]}")
        return
    ap = argparse.ArgumentParser()
    ap.add_argument("hedef", help="iş adı ya da 'say'")
    ap.add_argument("metin", nargs="?")
    ap.add_argument("--voice", default=AYAR.get("ses"))
    ap.add_argument("--model", default=AYAR.get("model", "sonic-3.6"))
    ap.add_argument("--speed", type=float, default=AYAR.get("speed"))
    ap.add_argument("--emotion", default=AYAR.get("emotion"))
    ap.add_argument("-o", "--out")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    if a.hedef != "say" and not IS_ADI.match(a.hedef):
        sys.exit(f"hata: geçersiz iş adı {a.hedef!r} (harf/rakam ile başlar; yalnız harf, rakam, _ ve -)")
    if a.hedef == "say" and not (a.metin or "").strip():
        sys.exit('hata: say için metin gerekli: tts_cartesia.py say "<metin>"')
    if not a.voice:
        sys.exit("ses kimliği yok: --voice <id> ya da ayar.json > seslendir.cartesia.ses (liste: tts_cartesia.py voices)")
    if a.hedef != "say" or not a.out:
        oyunmod.eel_verisini_denetle()
    if a.hedef == "say":
        cikti = say_cikti(a.out)
        cikti.parent.mkdir(parents=True, exist_ok=True)
        cikti.write_bytes(sentez(a.metin, a.voice, a.model, a.speed, a.emotion))
        print(cikti)
        return
    J = oyunmod.isler_koku() / a.hedef
    if not (J / "metin.txt").exists():
        sys.exit(f"hata: metin yok: {J / 'metin.txt'}")
    metin = (J / "metin.txt").read_text().strip()
    cikti = J / "ses" / "anlatim" / "ham.mp3"
    cikti.parent.mkdir(parents=True, exist_ok=True)
    ozet = {"metin_sha": hashlib.sha256(metin.encode()).hexdigest()[:16], "ses": a.voice, "model": a.model,
            "speed": a.speed, "emotion": a.emotion}
    meta = cikti.with_suffix(".json")
    kelime_dosyasi = cikti.with_name("ham.kelimeler.json")
    eksik = cikti.with_name("ham.eksik.mp3")
    kelime_zamani = AYAR.get("kelime_zamani") is True or os.environ.get("GTA6_KELIME_ZAMANI") == "1"
    iz = cikti.with_name("ham.uretiliyor")   # {"ozet", "mp3_sha256"}: sentez PARASI ödendikten sonra, dosyalara dokunmadan önce yazılır
    kilit = os.open(cikti.parent, os.O_RDONLY)   # aynı işte eşzamanlı iki koşuya karşı dizin kilidi (kapanınca kalkar)
    try:
        fcntl.flock(kilit, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        sys.exit(f"hata: {cikti.parent} için başka bir tts_cartesia koşusu sürüyor; bitmesini bekleyin")

    def json_oku(yol):
        try:
            d = json.loads(yol.read_text())
            return d if isinstance(d, dict) else None
        except (OSError, ValueError):
            return None

    def atomik(yol, metin):
        ara = yol.with_name(yol.name + ".tmp")
        try:
            ara.write_text(metin)
            os.replace(ara, yol)
        finally:
            if ara.exists():
                ara.unlink()

    def kelime_yoksa_uyar(sha):
        if kelime_zamani:
            veri = json_oku(kelime_dosyasi)
            if not veri or veri.get("mp3_sha256") != sha or not veri.get("words"):
                print("kelime zamanı yok: whisper kullanılacak", file=sys.stderr)

    try:
        mevcut, izd = json_oku(meta), json_oku(iz)
        if izd is not None and not (isinstance(izd.get("ozet"), dict) and isinstance(izd.get("mp3_sha256"), str)):
            izd = None
        ara_mp3 = cikti.with_name(cikti.name + ".tmp")

        def sha_dosya(yol):
            return hashlib.sha256(yol.read_bytes()).hexdigest() if yol.exists() else None
        mp3_sha, tmp_sha = sha_dosya(cikti), sha_dosya(ara_mp3)
        iz_mp3 = izd is not None and mp3_sha == izd["mp3_sha256"]          # mp3 zaten iz'in işaret ettiği YENİ ses
        iz_tmp = izd is not None and tmp_sha == izd["mp3_sha256"]          # yeni ses tmp'de, henüz yerine konmadı
        # "bizim eski ses": geçerli metası olan ve (sha'lıysa) özeti tutan mp3. iz'in işaret ettiği mp3 eski metaya
        # dayanarak geçerli sayılmaz (meta o sesin değil, öncekinin).
        bizim = (not iz_mp3 and mp3_sha is not None and mevcut is not None
                 and ("mp3_sha256" not in mevcut or mevcut["mp3_sha256"] == mp3_sha))
        if izd is not None and izd["ozet"] == ozet and not a.force and (iz_mp3 or iz_tmp):
            # önceki koşu parayı ödemiş, yerleştirmeyi bitirememiş: ücretsiz tamamla
            if not iz_mp3:
                if mp3_sha is not None and not bizim:
                    sys.exit(f"hata: {cikti} var ve bizim değil (elle konmuş olabilir); bekleyen yeni ses "
                             f"{ara_mp3.name} içinde duruyor, ezmeden durdum; üretmek/ezmek için --force")
                os.replace(ara_mp3, cikti)
            atomik(meta, json.dumps({**ozet, "mp3_sha256": izd["mp3_sha256"]}, ensure_ascii=False, indent=1))
            iz.unlink()
            kelime_yoksa_uyar(izd["mp3_sha256"])
            print(f"yarım kalan üretim tamamlandı (ücretsiz): {cikti}")
            return
        if mp3_sha is not None and not bizim and not iz_mp3 and not a.force:
            sebep = (f"{meta.name} yok" if not meta.exists() else f"{meta.name} bozuk" if mevcut is None
                     else f"{meta.name} içindeki mp3 özeti tutmuyor")
            sys.exit(f"hata: {cikti} var ama {sebep} (başkasının ya da elle konmuş ses olabilir); "
                     "yeniden ücret ödemeden/ezmeden durdum, üretmek için --force")
        if bizim and not a.force and {k: v for k, v in mevcut.items() if k != "mp3_sha256"} == ozet:
            if iz.exists() and not iz_tmp:   # tmp'de ödenmiş bekleyen ses varsa iz/tmp'ye dokunma (özet B'ye dönülünce ücretsiz tamamlanır)
                iz.unlink()
            kelime_yoksa_uyar(mp3_sha)
            print(f"önbellekte (değişiklik yok): {cikti}")
            return
        if (eksik.exists() or eksik.is_symlink()) and not a.force:
            sys.exit(f"hata: {eksik} içinde ödenmiş kısmi ses var (Cartesia akışı yarım kalmıştı); "
                     "yeniden ücret ödemeden durdum. Yeniden üretmek için --force (kısmi ses yerinde kalır) "
                     "ya da dosyayı inceleyip sil")
        # Sıra: sentez -> ham.mp3.tmp (fsync) -> iz -> os.replace -> kelimeler -> meta -> iz silinir.
        # İz yazıldıktan sonra ses ücretsiz kurtarılır; kelimeler henüz yazılmadıysa whisper devreye girer.
        if kelime_zamani:
            try:
                veri, kelimeler = sentez_sse(metin, a.voice, a.model, a.speed, a.emotion)
            except EksikSse as hata:
                eksik_sesi_kaydet(eksik, hata.pcm)
                print(f"hata: Cartesia akışı yarım kaldı ({hata}); ödenmiş kısmi ses ham.eksik.mp3'te, ham.mp3 değişmedi",
                      file=sys.stderr)
                sys.exit(1)
        else:
            veri = sentez(metin, a.voice, a.model, a.speed, a.emotion)
        yeni_sha = hashlib.sha256(veri).hexdigest()
        try:
            with open(ara_mp3, "wb") as f:
                f.write(veri)
                f.flush()
                os.fsync(f.fileno())
            atomik(iz, json.dumps({"ozet": ozet, "mp3_sha256": yeni_sha}))
            os.replace(ara_mp3, cikti)
        finally:
            if ara_mp3.exists() and not iz.exists():   # iz yoksa tmp'nin kanıtı yok: sil; iz varsa sonraki koşu kullanır
                ara_mp3.unlink()
        if kelime_zamani:
            if kelimeler:
                atomik(kelime_dosyasi, json.dumps({"kaynak": "cartesia", "mp3_sha256": yeni_sha, "words": kelimeler},
                                                ensure_ascii=False))
            else:
                kelime_dosyasi.unlink(missing_ok=True)
        atomik(meta, json.dumps({**ozet, "mp3_sha256": yeni_sha}, ensure_ascii=False, indent=1))
        iz.unlink()
        sure = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(cikti)],
                              capture_output=True, text=True, errors="replace").stdout.strip()
        print(json.dumps({"cikti": str(cikti), "sure_sn": float(sure or 0), "kelime": len(metin.split()), **ozet},
                         ensure_ascii=False))

    finally:
        os.close(kilit)

if __name__ == "__main__":
    main()
