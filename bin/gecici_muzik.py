#!/usr/bin/env python3
"""Geçici müzik: ses/anlatim.wav süresi + 2,5 sn, alçak sinüs drone -> ses/muzik.wav (+ ses/muzik.json {"gecici": true}).

Yayından önce lisanslı müzikle değiştirilir. Geçici olarak işaretli olmayan mevcut ses/muzik.wav
(lisanslı parça olabilir) --uzerine-yaz olmadan ASLA ezilmez.

Kullanım: gecici_muzik.py <iş klasörü> [--uzerine-yaz]
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

# Tepe: 2 sinüs x 0.07 x zarf(<=1) -> <= 0.14 (~ -17 dBFS). Zarf en az 0.55: hiçbir aralık sessiz kalmaz.
KANAL = ("0.07*(0.775+0.225*sin(2*PI*0.18*t))*sin(2*PI*{f1}*t)"
         "+0.07*(0.775+0.225*sin(2*PI*0.11*t+1))*sin(2*PI*{f2}*t)")


def gecici_mi(muzik_json):
    try:
        return bool(json.loads(muzik_json.read_text()).get("gecici"))
    except (OSError, ValueError, AttributeError):
        return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("is_klasoru")
    ap.add_argument("--uzerine-yaz", action="store_true")
    a = ap.parse_args()
    ses = Path(a.is_klasoru).resolve() / "ses"
    anlatim, muzik, bilgi = ses / "anlatim.wav", ses / "muzik.wav", ses / "muzik.json"
    if not anlatim.exists():
        sys.exit(f"anlatım yok: {anlatim}")
    if muzik.exists() and not gecici_mi(bilgi) and not a.uzerine_yaz:
        sys.exit(f"{muzik} geçici olarak işaretli değil (lisanslı müzik olabilir); ezmek için --uzerine-yaz")
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(anlatim)],
                         capture_output=True, text=True, check=True).stdout
    sure = float(out) + 2.5
    sol = KANAL.format(f1=55.0, f2=82.7)    # iki hafif akortsuz alçak sinüs (sol)
    sag = KANAL.format(f1=55.4, f2=82.3)    # sağda biraz farklı: hafif stereo kayma
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi",
                    "-i", f"aevalsrc='{sol}|{sag}':s=48000:d={sure:.3f}", "-c:a", "pcm_s16le", str(muzik)], check=True)
    bilgi.write_text(json.dumps({"gecici": True}) + "\n")
    print(f"{muzik} ({sure:.1f} sn, geçici)")


if __name__ == "__main__":
    main()
