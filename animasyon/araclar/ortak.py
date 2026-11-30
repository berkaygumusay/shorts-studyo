"""BID araçları için ortak yapılandırma, dosya ve FFmpeg işlevleri; içe aktararak kullanın."""

import argparse
from datetime import UTC, datetime
import hashlib
import json
import os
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
SATIR_KIMLIGI = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]*")
ISO_TARIH = re.compile(r"\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?", re.ASCII)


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


def dolu_metin(value):
    return isinstance(value, str) and bool(value.strip())


def iso_tarih(value):
    if not isinstance(value, str) or not ISO_TARIH.fullmatch(value):
        return False
    try:
        datetime.fromisoformat(value)
    except ValueError:
        return False
    offset = re.search(r"[+-](\d{2}):?(\d{2})$", value) if "T" in value else None
    return offset is None or (int(offset[1]) < 24 and int(offset[2]) < 60)


def metin_girdileri(ep):
    script = Path(ep) / "script"
    narration = (script / "narration.json").read_bytes()
    try:
        say = (script / "say.json").read_bytes()
    except FileNotFoundError:
        say = None
    digest = hashlib.sha256(narration + b"\0" + (say or b"")).hexdigest()
    return narration, say, digest


def metin_ozeti(ep) -> str:
    return metin_girdileri(ep)[2]


def onay_sorunu(ep, digest):
    try:
        approval = read_json(Path(ep) / "script/onay.json")
    except FileNotFoundError:
        return "onay.json yok"
    except (OSError, ValueError):
        return "onay.json okunamadı"
    if not isinstance(approval, dict):
        return "onay.json nesne olmalı"
    if "narration_sha256" in approval:
        return "eski onay şeması: narration_sha256 geçersiz, metin_sha256 gerekli"
    if not dolu_metin(approval.get("onaylayan")):
        return "onaylayan boş veya geçersiz"
    if not iso_tarih(approval.get("tarih")):
        return "tarih geçerli bir ISO 8601 değeri olmalı"
    if approval.get("metin_sha256") != digest:
        return "metin onaydan sonra değişmiş"
    return ""


def onay_gecerli(ep) -> tuple[bool, str]:
    try:
        issue = onay_sorunu(ep, metin_ozeti(ep))
    except (OSError, ValueError):
        issue = "anlatım veya telaffuz dosyası okunamadı"
    return not issue, issue


def ses_gecerli(ep) -> tuple[bool, str]:
    ep = Path(ep)
    voice = ep / "audio/voice"
    try:
        source = read_json(voice / "kaynak.json")
    except FileNotFoundError:
        return False, "audio/voice/kaynak.json yok"
    except (OSError, ValueError):
        return False, "audio/voice/kaynak.json okunamadı"
    try:
        narration, _, digest = metin_girdileri(ep)
        if not isinstance(source, dict) or source.get("metin_sha256") != digest:
            return False, "kaynak.json metin özeti eşleşmedi"
        if issue := onay_sorunu(ep, digest):
            return False, issue
        ids = [line["id"] for line in json.loads(narration)["lines"]]
        if not ids or any(not isinstance(identity, str) or not SATIR_KIMLIGI.fullmatch(identity)
                          for identity in ids):
            return False, "anlatım satır kimlikleri geçersiz"
        expected = {f"{identity}.wav" for identity in ids}
        if len(expected) != len(ids):
            return False, "anlatım satır kimlikleri yineleniyor"
        actual = {path.name for path in voice.iterdir() if path.name.lower().endswith(".wav") and path.is_file()}
    except (OSError, ValueError, TypeError, KeyError):
        return False, "anlatım veya ses dosyaları okunamadı"
    if missing := expected - actual:
        return False, f"eksik WAV: {', '.join(sorted(missing))}"
    if extra := actual - expected:
        return False, f"fazladan WAV: {', '.join(sorted(extra))}"
    return True, ""


def licensed(info):
    return isinstance(info, dict) and all(
        dolu_metin(info.get(field)) for field in ("tur", "kaynak")
    )


def music_info(ep):
    audio, info = ep / "audio/music.wav", ep / "audio/music.json"
    if not audio.is_file() or not info.is_file():
        return None, "lisanslı müzik yok (muzik_sec.py)"
    try:
        meta = read_json(info)
        if not licensed(meta.get("lisans")):
            return None, "müzik lisansı eksik"
        if sha256(audio) != meta.get("sha256"):
            return None, "müzik SHA-256 eşleşmedi"
    except (OSError, ValueError, AttributeError):
        return None, "müzik dosyası veya künyesi okunamadı"
    return meta, None


def music_error(ep):
    return music_info(ep)[1]


def kitaplik_koku():
    location = os.environ.get("MOTOR_MUZIK")
    if location:
        return Path(location).expanduser().resolve()
    base = (Path.home() / "Library" / "Application Support" if sys.platform == "darwin"
            else Path(os.environ.get("XDG_DATA_HOME") or "~/.local/share").expanduser())
    return (base / "shorts-studyo" / "muzik").resolve()


def kanal_bolumleri(ep):
    # The staged build links bolum.json from its original episode.
    metadata = Path(ep) / "bolum.json"
    channel = read_json(metadata)["kanal"]
    if not dolu_metin(channel) or Path(channel).name != channel or channel in (".", ".."):
        raise ValueError("kanal kimliği geçersiz")
    episodes = ROOT / "kanallar" / channel / "bolumler"
    original = metadata.resolve().parent
    if episodes.resolve() != original.parent:
        raise ValueError("bölüm kendi kanalının bolumler/ klasöründe olmalı")
    return episodes, original


def muzik_tekrari(ep, identity):
    episodes, original = kanal_bolumleri(ep)
    for info in sorted(episodes.glob("*/audio/music.json")):
        if info.parents[1].resolve() != original and read_json(info)["kimlik"] == identity:
            return (f"parça {identity} zaten {info.parents[1].name} bölümünde kullanıldı "
                    "(tekrar yok; --tekrar-izin ile geç)")
    return ""


def muzik_kapisi(ep) -> tuple[bool, str]:
    ep = Path(ep)
    meta, issue = music_info(ep)
    if issue:
        return False, issue
    try:
        if not all(dolu_metin(meta.get(key)) for key in ("kimlik", "ad", "sanatci")):
            return False, "music.json kimlik, ad veya sanatçı eksik"
        if type(meta.get("boyut")) is not int or meta["boyut"] != (ep / "audio/music.wav").stat().st_size:
            return False, "music.json boyut eşleşmedi"
        if "tekrar_izin" in meta and type(meta["tekrar_izin"]) is not bool:
            return False, "music.json tekrar_izin geçersiz"
    except OSError:
        return False, "müzik dosyası veya künyesi okunamadı"
    try:
        entries = read_json(kitaplik_koku() / "kitaplik.json")["ogeler"]
        if not isinstance(entries, list):
            return False, "katalog öğeleri geçersiz"
        tracks = [entry for entry in entries if entry["kimlik"] == meta["kimlik"]]
    except (OSError, ValueError, KeyError, TypeError):
        return False, "müzik kataloğu okunamadı"
    if len(tracks) != 1 or tracks[0].get("tur") != "muzik":
        return False, "müzik kimliği katalogda tek bir parça olmalı"
    track = tracks[0]
    if track.get("sha256") != meta.get("sha256"):
        return False, "katalog SHA-256 eşleşmedi"
    if not licensed(track.get("lisans")):
        return False, "katalog lisansı eksik"
    try:
        if meta.get("tekrar_izin") is not True and (issue := muzik_tekrari(ep, meta["kimlik"])):
            return False, issue
    except (OSError, ValueError, KeyError, TypeError) as error:
        return False, f"kanalın müzik geçmişi okunamadı: {error}"
    return True, ""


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
