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
ham.mp3 var ama ham.json yoksa (başkasının ya da elle konan ses) --force olmadan reddedilir.
İş adı ^[A-Za-z0-9][A-Za-z0-9_-]*$ olmalı. İş klasörü kökü: MOTOR_ISLER ya da <motor>/isler.
"""
import argparse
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
                              capture_output=True, text=True, check=True).stdout.strip()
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
    if cikti.exists() and not meta.exists() and not a.force:
        sys.exit(f"hata: {cikti} var ama {meta.name} yok (başkasının ya da elle konmuş ses olabilir); "
                 "yeniden ücret ödemeden/ezmeden durdum, üretmek için --force")
    if cikti.exists() and meta.exists() and not a.force and json.loads(meta.read_text()) == ozet:
        print(f"önbellekte (değişiklik yok): {cikti}")
        return
    cikti.write_bytes(sentez(metin, a.voice, a.model, a.speed, a.emotion))
    meta.write_text(json.dumps(ozet, ensure_ascii=False, indent=1))
    sure = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(cikti)],
                          capture_output=True, text=True).stdout.strip()
    print(json.dumps({"cikti": str(cikti), "sure_sn": float(sure or 0), "kelime": len(metin.split()), **ozet},
                     ensure_ascii=False))


if __name__ == "__main__":
    main()
