"""BID araçları için ortak yapılandırma, dosya ve FFmpeg işlevleri; içe aktararak kullanın."""

import argparse
from datetime import UTC, datetime
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile


TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parents[1]
LEMO = TOOLS.parent / "lemo-opuscar"
VARSAYILAN_PROFIL = "animasyon/profiller/shorts-reels.json"
SES_HIZI = 48000
KELIME_TOL = 0.05
ANLATIM_ARASI = 0.15
SON_ANLATIM_PAYI = 0.6


class Parser(argparse.ArgumentParser):
    def exit(self, status=0, message=None):
        super().exit(status or 2, message)


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def write_json(path, data):
    Path(path).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def write_json_atomic(path, data):
    with tempfile.TemporaryDirectory(dir=path.parent) as temp:
        pending = Path(temp) / path.name
        write_json(pending, data)
        pending.replace(path)


def iso_now():
    return datetime.now(UTC).isoformat(timespec="seconds")


def oku_profil(relative) -> dict:
    path = (ROOT / relative).resolve()
    if Path(relative).is_absolute() or not path.is_relative_to(ROOT):
        raise ValueError("profil yolu depo köküne göre olmalı")
    return read_json(path)


def profil(ep) -> dict:
    try:
        meta = read_json(Path(ep) / "bolum.json")
    except FileNotFoundError:
        print("UYARI: bolum.json yok, shorts-reels varsayıldı", file=sys.stderr)
        return oku_profil(VARSAYILAN_PROFIL)
    return oku_profil(meta["profil"])


def sha256(path):
    with Path(path).open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def licensed(info):
    return isinstance(info, dict) and all(
        isinstance(info.get(field), str) and info[field].strip() for field in ("tur", "kaynak")
    )


def music_error(ep):
    audio, info = ep / "audio/music.wav", ep / "audio/music.json"
    if not audio.is_file() or not info.is_file():
        return "lisanslı müzik yok (muzik_sec.py)"
    try:
        meta = read_json(info)
        if not licensed(meta.get("lisans")):
            return "müzik lisansı eksik"
        if sha256(audio) != meta.get("sha256"):
            return "müzik SHA-256 eşleşmedi"
    except (OSError, ValueError, AttributeError):
        return "müzik dosyası veya künyesi okunamadı"
    return None


def narration_lines(schedule):
    return sorted((line for line in schedule["lines"] if line["kind"] == "narration"), key=lambda line: line["t0"])


def ffmpeg(*args, text=True, input=None):
    return subprocess.run(["nice", "-n", "15", "ffmpeg", "-nostdin", "-hide_banner", "-nostats",
                           "-threads", "2", "-filter_threads", "2", "-filter_complex_threads", "2", *args],
                          input=input, capture_output=True, text=text, check=True)


def ffprobe(path, *args):
    result = subprocess.run(["nice", "-n", "15", "ffprobe", "-v", "error", "-threads", "2", *args,
                             "-of", "json", path], capture_output=True, text=True, check=True)
    return json.loads(result.stdout)


def loudness(path):
    log = ffmpeg("-i", path, "-map", "0:a:0", "-vn", "-af", "ebur128=peak=true", "-f", "null", "-").stderr
    summary = log.rsplit("Summary:", 1)[-1]
    integrated = re.search(r"\bI:\s+(\S+) LUFS", summary)
    peak = re.search(r"True peak:\s+Peak:\s+(\S+) dBFS", summary)
    if integrated is None or peak is None:
        raise ValueError("ebur128 ölçümü okunamadı")
    return float(integrated[1]), float(peak[1])


def calistir(main):
    try:
        return main()
    except subprocess.CalledProcessError as error:
        detail = error.stderr.decode(errors="replace") if isinstance(error.stderr, bytes) else error.stderr
        print(detail.strip() if detail else f"komut başarısız: {error.cmd[0]}", file=sys.stderr)
        return 1
    except (ImportError, FileNotFoundError) as error:
        print(f"çalışmadı: {error}", file=sys.stderr)
        return 2
    except (OSError, ValueError, KeyError, IndexError, TypeError) as error:
        print(f"hata: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    print("Kullanım: ortak.py bir modüldür; Python'da içe aktarın.")
    sys.exit(2)
