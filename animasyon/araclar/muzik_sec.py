"""Kullanım: python muzik_sec.py <EP> <kimlik> | liste — katalogdan lisanslı müzik seçer."""

import math
import os
from pathlib import Path
import shutil
import sys
import tempfile

from ortak import Parser, licensed, read_json, sha256, write_json


def kitaplik_koku():
    location = os.environ.get("MOTOR_MUZIK")
    if location:
        return Path(location).expanduser().resolve()
    base = (Path.home() / "Library" / "Application Support" if sys.platform == "darwin"
            else Path(os.environ.get("XDG_DATA_HOME") or "~/.local/share").expanduser())
    return (base / "shorts-studyo" / "muzik").resolve()


def select(ep, identity, root, entries):
    item = next((entry for entry in entries if entry["kimlik"] == identity), None)
    if item is None:
        raise ValueError(f"öğe bulunamadı: {identity}")
    if item["tur"] != "muzik":
        raise ValueError(f"öğe müzik değil: {identity}")
    if not licensed(item.get("lisans")):
        raise ValueError(f"lisans türü veya kaynağı eksik: {identity}")
    required = read_json(ep / "script/lines.json")["dur"] + 0.5
    if not math.isfinite(item["sure_sn"]) or item["sure_sn"] < required:
        raise ValueError(f"parça kısa: {identity} (en az {required:g} sn gerekli)")
    source = (root / item["dosya"]).resolve()
    if not source.is_relative_to(root):
        raise ValueError("katalog dosyası kitaplık dışında")
    audio = ep / "audio"
    audio.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=audio) as temp:
        wav, info = Path(temp) / "music.wav", Path(temp) / "music.json"
        shutil.copyfile(source, wav)
        digest = sha256(wav)
        if digest != item["sha256"]:
            raise ValueError(f"SHA-256 eşleşmedi: {identity}")
        meta = {field: item[field] for field in ("kimlik", "ad", "sanatci", "lisans")}
        write_json(info, meta | {"sha256": digest, "boyut": wav.stat().st_size})
        os.replace(wav, audio / wav.name)
        os.replace(info, audio / info.name)
    print(f"muzik_sec: {identity} → audio/music.wav")


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep")
    parser.add_argument("kimlik", nargs="?")
    args = parser.parse_args()
    listing = args.ep == "liste"
    if listing == bool(args.kimlik):
        parser.error("<EP> <kimlik> veya liste kullanın")
    try:
        root = kitaplik_koku()
        entries = read_json(root / "kitaplik.json")["ogeler"]
        if listing:
            for item in entries:
                license_type = (item.get("lisans") or {}).get("tur", "")
                print(f"{item['kimlik']}  {item['ad']} — {item['sanatci']}  [{item['sure_sn']} sn]  {license_type}")
        else:
            select(Path(args.ep), args.kimlik, root, entries)
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(f"muzik_sec: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
