"""Kullanım: python muzik_sec.py <EP> <kimlik> [--tekrar-izin] | liste."""

from collections import defaultdict
import math
import os
from pathlib import Path
import shutil
import sys
import tempfile

from ortak import ROOT, Parser, licensed, read_json, sha256, write_json


def kitaplik_koku():
    location = os.environ.get("MOTOR_MUZIK")
    if location:
        return Path(location).expanduser().resolve()
    base = (Path.home() / "Library" / "Application Support" if sys.platform == "darwin"
            else Path(os.environ.get("XDG_DATA_HOME") or "~/.local/share").expanduser())
    return (base / "shorts-studyo" / "muzik").resolve()


def usage(files):
    used = defaultdict(list)
    for file in sorted(files):
        used[read_json(file)["kimlik"]].append(file.parents[1])
    return used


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


def select_episode(ep, identity, root, entries, repeat):
    meta = ep / "bolum.json"
    if not meta.is_file():  # Legacy episodes need not have a channel.
        return select(ep, identity, root, entries)
    channel = read_json(meta)["kanal"]
    episodes = ROOT / "kanallar" / channel / "bolumler"
    if episodes.resolve() != ep.parent or Path(channel).name != channel or channel in (".", ".."):
        raise ValueError("bölüm kendi kanalının bolumler/ klasöründe olmalı")
    lock = episodes / ".muzik-kilidi"
    try:
        lock.mkdir()
    except FileExistsError:
        raise ValueError("kanalda başka bir müzik seçimi çalışıyor") from None
    try:
        if not repeat:
            files = (file for file in episodes.glob("*/audio/music.json") if file.parents[1].resolve() != ep)
            used = usage(files).get(identity, [])
            if used:
                raise ValueError(f"parça {identity} zaten {used[0].name} bölümünde kullanıldı "
                                 "(tekrar yok; --tekrar-izin ile geç)")
        return select(ep, identity, root, entries)
    finally:
        lock.rmdir()


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep")
    parser.add_argument("kimlik", nargs="?")
    parser.add_argument("--tekrar-izin", action="store_true")
    args = parser.parse_args()
    listing = args.ep == "liste"
    if listing == bool(args.kimlik) or (listing and args.tekrar_izin):
        parser.error("<EP> <kimlik> veya liste kullanın")
    try:
        root = kitaplik_koku()
        entries = read_json(root / "kitaplik.json")["ogeler"]
        if listing:
            used = usage((ROOT / "kanallar").glob("*/bolumler/*/audio/music.json"))
            for item in entries:
                license_type = (item.get("lisans") or {}).get("tur", "")
                episodes = ", ".join(f"{ep.parents[1].name}/{ep.name}" for ep in used.get(item["kimlik"], []))
                print(f"{item['kimlik']}  {item['ad']} — {item['sanatci']}  [{item['sure_sn']} sn]  "
                      f"{license_type}  | bölümler: {episodes or 'yok'}")
        else:
            select_episode(Path(args.ep).resolve(), args.kimlik, root, entries, args.tekrar_izin)
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(f"muzik_sec: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
