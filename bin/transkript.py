#!/usr/bin/env python3
"""Word-timed transcript with faster-whisper (bundled default for motor.sh).

Interface (kept stable so you can swap in your own script):
    python transkript.py <audio|video> --out <dir> --dil <lang>
Writes <dir>/<name>.json ({"words": [{"word", "start", "end"}], "segments": [...], "text": ...}), .srt and .txt.

Runs on an NVIDIA GPU when available (motor.sh adds the CUDA libraries), otherwise on CPU.
Model: GTA6_WHISPER_MODEL (default: large-v3 on GPU, small on CPU). GTA6_WHISPER_CPU=1 forces CPU.
"""
import argparse
import json
import os
import pathlib
import subprocess
import sys
import threading
import time

# The CUDA .so files ship inside pip packages; restart once with LD_LIBRARY_PATH so the loader finds them.
if not os.environ.get("GTA6_CUDA_HAZIR"):
    try:
        import nvidia.cublas
        import nvidia.cudnn
        libs = [str(pathlib.Path(p) / "lib") for m in (nvidia.cublas, nvidia.cudnn) for p in m.__path__]
        env = dict(os.environ, GTA6_CUDA_HAZIR="1",
                   LD_LIBRARY_PATH=":".join(libs + [os.environ.get("LD_LIBRARY_PATH", "")]))
        os.execve(sys.executable, [sys.executable, *sys.argv], env)
    except ImportError:
        pass  # no CUDA packages (no GPU / macOS): CPU below

import numpy as np
from faster_whisper import WhisperModel


def model_yukle(cihaz):
    ad = os.environ.get("GTA6_WHISPER_MODEL") or ("large-v3" if cihaz == "cuda" else "small")
    if cihaz == "cuda":
        return WhisperModel(ad, device="cuda", compute_type="int8_float32"), ad
    return WhisperModel(ad, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4), ad


def ilerleme(mesaj):
    print(f"[transkript] {mesaj}", file=sys.stderr, flush=True)   # sunucunun boşta kalma sınırı için


def cozumle(model, ses, dil):
    segs, bilgi = model.transcribe(ses, language=dil, beam_size=5, word_timestamps=True,
                                   vad_filter=True, condition_on_previous_text=False)
    toplam = getattr(bilgi, "duration", None) or len(ses) / 16000
    cikan = []
    for s in segs:  # the GPU runs lazily: errors surface here, not at load time
        cikan.append(s)
        ilerleme(f"segment {len(cikan)}: {s.end:.0f}/{toplam:.0f} sn")
    return cikan


def kalp_atisi(dur):
    """Model yüklerken/çözerken segment çıkmasa da en geç GTA6_KALP_ATIMI (vars. 30) sn'de bir satır."""
    aralik = float(os.environ.get("GTA6_KALP_ATIMI", "30"))
    t0 = time.time()
    while not dur.wait(aralik):
        ilerleme(f"çalışıyor ({time.time() - t0:.0f} sn)")


def srt_zaman(t):
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


def yaz(yol, metin):
    ara = yol.with_name(yol.name + ".tmp")
    try:
        ara.write_text(metin, encoding="utf-8")
        os.replace(ara, yol)
    finally:
        if ara.exists():
            ara.unlink()


def cikti_yaz(out, ad, segs, dil, model_adi, cihaz, sure):
    segments, words = [], []
    for i, s in enumerate(segs):
        segments.append({"id": i, "start": round(s.start, 3), "end": round(s.end, 3), "text": s.text.strip()})
        for w in s.words or []:
            words.append({"word": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)})

    veri = {"language": dil, "duration": round(sure, 3), "model": model_adi, "cihaz": cihaz,
            "text": " ".join(s["text"] for s in segments), "segments": segments, "words": words}
    # yarım çıktı kalmasın: her dosya geçici + os.replace; tamamlanma işareti olan .json EN SON
    yaz(out / f"{ad}.txt", veri["text"] + "\n")
    yaz(out / f"{ad}.srt", "\n".join(
        f"{s['id'] + 1}\n{srt_zaman(s['start'])} --> {srt_zaman(s['end'])}\n{s['text']}\n" for s in segments))
    yaz(out / f"{ad}.json", json.dumps(veri, ensure_ascii=False, indent=1))
    print(json.dumps({"cikti": str(out / ad), "cihaz": cihaz, "kelime": len(words)}, ensure_ascii=False))


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("girdi", nargs="+")
    ap.add_argument("--out", required=True)
    ap.add_argument("--dil", default="en")
    a = ap.parse_args()

    out = pathlib.Path(a.out).expanduser()
    out.mkdir(parents=True, exist_ok=True)
    cihaz = "cpu" if os.environ.get("GTA6_WHISPER_CPU") else "cuda"
    model = None
    hata = False
    for girdi in a.girdi:
        kaynak = pathlib.Path(girdi).expanduser().resolve()
        komut = ["ffmpeg", "-nostdin", "-v", "error", "-i", str(kaynak), "-map", "0:a:0",
                 "-ac", "1", "-ar", "16000", "-f", "f32le", "-"]
        ayrinti = None
        try:
            sonuc = subprocess.run(komut, capture_output=True)
            if sonuc.returncode:
                ayrinti = " | ".join(sonuc.stderr.decode(errors="replace").strip().splitlines()[-3:]) or "?"
        except OSError as exc:
            if len(a.girdi) == 1:
                raise
            ayrinti = str(exc)
        if ayrinti is not None:
            mesaj = f"transkript: ffmpeg sesi çıkaramadı ({kaynak}): {ayrinti}"
            if len(a.girdi) == 1:
                sys.exit(mesaj)
            print(mesaj, file=sys.stderr, flush=True)
            hata = True
            continue
        ses = np.frombuffer(sonuc.stdout, dtype=np.float32)

        dur = threading.Event()
        threading.Thread(target=kalp_atisi, args=(dur,), daemon=True).start()
        ilerleme(f"başladı ({cihaz})")
        try:
            try:
                if model is None:
                    model, model_adi = model_yukle(cihaz)
                segs = cozumle(model, ses, a.dil)
            except Exception as exc:
                if cihaz == "cpu":
                    raise
                print(f"GPU kullanılamadı ({type(exc).__name__}: {str(exc)[:120]}); CPU'ya geçiliyor", file=sys.stderr)
                cihaz = "cpu"
                model = None
            if model is None:
                model, model_adi = model_yukle(cihaz)
                segs = cozumle(model, ses, a.dil)
        finally:
            dur.set()
        cikti_yaz(out, kaynak.stem, segs, a.dil, model_adi, cihaz, len(ses) / 16000)
    if hata:
        sys.exit(1)


if __name__ == "__main__":
    main()
