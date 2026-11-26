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
sonra iz (ham.uretiliyor = özet + yeni mp3 sha256), mp3, meta atomik yazılır, iz silinir. Kesilirse iz sayesinde meta
ücretsiz tamamlanır. İş ses dizini flock ile kilitlenir. sha'sız eski biçimli ham.json geçerli sayılır.
İş adı ^[A-Za-z0-9][A-Za-z0-9_-]*$ olmalı. İş klasörü kökü: MOTOR_ISLER ya da <motor>/isler.
"""
import argparse
import fcntl
import hashlib
import json
import os
import re
import subprocess
import sys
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


def sentez(metin, ses, model, hiz=None, duygu=None, dil="en"):
    govde = {"model_id": model, "transcript": metin, "voice": {"mode": "id", "id": ses}, "language": dil,
             "output_format": {"container": "mp3", "sample_rate": 44100, "bit_rate": 192000}}
    gc = {k: v for k, v in (("speed", hiz), ("emotion", duygu)) if v is not None}
    if gc:
        govde["generation_config"] = gc
    veri = istek("/tts/bytes", govde, kabul="audio/mpeg").read()
    if len(veri) < 1000:
        sys.exit(f"Cartesia boş/çok kısa ses döndü ({len(veri)} bayt)")
    return veri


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
            print(f"önbellekte (değişiklik yok): {cikti}")
            return
        # Sıra: sentez (hata = hiçbir dosya değişmez) -> ham.mp3.tmp (fsync) -> iz -> os.replace -> meta -> iz silinir.
        # iz, yeni sesin tmp'de TAM olduğunu kanıtlar (sha); her adımda SIGKILL'den sonra sonraki koşu ücretsiz tamamlar.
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
