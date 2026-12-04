"""TTS kliplerinin baş ve son sessizliğini kırpar: sessizlik_kirp.py <EP> [--bas 0.03] [--son 0.08].

Her `audio/voice/<id>.wav` için ilk kelimeden `--bas` sn öncesi ve son kelimeden `--son` sn sonrası
tutulur. `words.json` kelime zamanları aynı miktar kaydırılır, `dur.json` yeni süreyle yazılır.
Ham klipler ilk çalıştırmada `audio/voice/.ham/` altına kopyalanır; sonraki çalıştırmalar hep ham
kopyadan kırpar, yani komut tekrar çalıştırılabilir. Metin onayı ve `kaynak.json` değişmez.
Çıkış: 0 tamam, 1 veri hatası, 2 kullanım.
"""
import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path


def sure(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)])
    return float(out.decode().strip())


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("ep")
    ap.add_argument("--bas", type=float, default=0.03)
    ap.add_argument("--son", type=float, default=0.08)
    args = ap.parse_args()
    voice = Path(args.ep).resolve() / "audio" / "voice"
    try:
        words = json.loads((voice / "words.json").read_text())
        durs = json.loads((voice / "dur.json").read_text())
    except (OSError, ValueError) as hata:
        print(f"sessizlik_kirp: {hata}", file=sys.stderr)
        return 1
    ham = voice / ".ham"
    ham.mkdir(exist_ok=True)
    yedek = ham / "words.json"
    if yedek.exists():
        words = json.loads(yedek.read_text())
    else:
        yedek.write_text(json.dumps(words))
    for kimlik, liste in words.items():
        wav, kaynak = voice / f"{kimlik}.wav", ham / f"{kimlik}.wav"
        if not kaynak.exists():
            shutil.copy2(wav, kaynak)
        if not liste:
            print(f"sessizlik_kirp: kelime yok: {kimlik}", file=sys.stderr)
            return 1
        toplam = sure(kaynak)
        a = max(0.0, liste[0]["start"] - args.bas)
        b = min(toplam, liste[-1]["end"] + args.son)
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(kaynak), "-af",
                        f"atrim=start={a}:end={b},asetpts=PTS-STARTPTS", "-c:a", "pcm_s16le", str(wav)], check=True)
        words[kimlik] = [{**k, "start": round(k["start"] - a, 6), "end": round(k["end"] - a, 6)} for k in liste]
        yeni = sure(wav)
        print(f"{kimlik}: {toplam:.2f} -> {yeni:.2f} sn")
        durs[kimlik] = round(yeni, 3)
    (voice / "words.json").write_text(json.dumps(words))
    (voice / "dur.json").write_text(json.dumps(durs))
    return 0


if __name__ == "__main__":
    sys.exit(main())
