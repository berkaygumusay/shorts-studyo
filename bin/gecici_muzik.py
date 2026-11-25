#!/usr/bin/env python3
"""Geçici müzik: ses/anlatim.wav süresi + 2,5 sn, alçak sinüs drone -> ses/muzik.wav
(+ ses/muzik.json {"gecici": true, "boyut": <bayt>, "sha256": <özet>}).

Yayından önce lisanslı müzikle değiştirilir. İşaret yalnız muzik.wav hâlâ yazılan boyut ve özetteyse geçerlidir
(`gecici_mi`); elle değiştirilmiş ya da özetsiz (eski) işaretli muzik.wav --uzerine-yaz olmadan ASLA ezilmez.

Kullanım: gecici_muzik.py <iş klasörü> [--uzerine-yaz]
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

# Tepe: 2 sinüs x 0.07 x zarf(<=1) -> <= 0.14 (~ -17 dBFS). Zarf en az 0.55: hiçbir aralık sessiz kalmaz.
KANAL = ("0.07*(0.775+0.225*sin(2*PI*0.18*t))*sin(2*PI*{f1}*t)"
         "+0.07*(0.775+0.225*sin(2*PI*0.11*t+1))*sin(2*PI*{f2}*t)")


def ozet(yol):
    return {"boyut": yol.stat().st_size, "sha256": hashlib.sha256(yol.read_bytes()).hexdigest()}


def gecici_mi(is_klasoru):
    """ses/muzik.wav bu betiğin ürettiği geçici parça mı? muzik.json geçerli, gecici:true ve dosya boyut+özetle tutmalı."""
    ses = Path(is_klasoru) / "ses"
    try:
        bilgi = json.loads((ses / "muzik.json").read_text())
        return (bilgi.get("gecici") is True and "boyut" in bilgi and "sha256" in bilgi
                and ozet(ses / "muzik.wav") == {"boyut": bilgi["boyut"], "sha256": bilgi["sha256"]})
    except (OSError, ValueError, AttributeError):
        return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("is_klasoru")
    ap.add_argument("--uzerine-yaz", action="store_true")
    a = ap.parse_args()
    is_klasoru = Path(a.is_klasoru).resolve()
    ses = is_klasoru / "ses"
    anlatim, muzik, bilgi = ses / "anlatim.wav", ses / "muzik.wav", ses / "muzik.json"
    if not anlatim.exists():
        sys.exit(f"anlatım yok: {anlatim}")
    if muzik.exists() and not gecici_mi(is_klasoru) and not a.uzerine_yaz:
        sys.exit(f"{muzik} bu betiğin ürettiği geçici parça değil (lisanslı müzik olabilir ya da elle değiştirilmiş); ezmek için --uzerine-yaz")
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(anlatim)],
                       capture_output=True, text=True, errors="replace")
    try:
        sure = float(r.stdout) + 2.5
    except ValueError:
        sys.exit(f"ffprobe anlatımı okuyamadı ({anlatim}): {' | '.join(r.stderr.strip().splitlines()[-3:]) or '?'}")
    sol = KANAL.format(f1=55.0, f2=82.7)    # iki hafif akortsuz alçak sinüs (sol)
    sag = KANAL.format(f1=55.4, f2=82.3)    # sağda biraz farklı: hafif stereo kayma
    ara_wav, ara_json = muzik.with_name("muzik.yarim.wav"), bilgi.with_name("muzik.json.yarim")   # geçici + os.replace
    try:
        r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi",
                            "-i", f"aevalsrc='{sol}|{sag}':s=48000:d={sure:.3f}", "-c:a", "pcm_s16le", str(ara_wav)],
                           capture_output=True, text=True, errors="replace")
        if r.returncode:
            sys.exit(f"ffmpeg geçici müziği üretemedi: {' | '.join(r.stderr.strip().splitlines()[-3:]) or '?'}")
        ara_json.write_text(json.dumps({"gecici": True, **ozet(ara_wav)}) + "\n")   # özet, yerine geçecek dosyanınkiyle aynı
        os.replace(ara_wav, muzik)
        os.replace(ara_json, bilgi)
    finally:
        for t in (ara_wav, ara_json):
            if t.exists():
                t.unlink()
    print(f"{muzik} ({sure:.1f} sn, geçici)")


if __name__ == "__main__":
    main()
