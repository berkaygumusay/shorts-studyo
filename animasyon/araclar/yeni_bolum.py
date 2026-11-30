"""Kullanım: python yeni_bolum.py <kanal> <bolum> [--sinif film-dizi]."""

from pathlib import Path
import re
import shutil
import sys
import tempfile

from ortak import ROOT, Parser, calistir, iso_now, oku_profil, read_json, write_json


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("kanal")
    parser.add_argument("bolum")
    parser.add_argument("--sinif", default="film-dizi")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,60}", args.bolum):
        parser.error("geçersiz bölüm adı")
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", args.kanal):
        parser.error("geçersiz kanal kimliği")
    channel_dir = ROOT / "kanallar" / args.kanal
    channel_path = channel_dir / "kanal.json"
    if not channel_path.is_file():
        print(f"yeni_bolum: kanal yok: {args.kanal}", file=sys.stderr)
        return 2
    channel = read_json(channel_path)
    category = channel["siniflar"].get(args.sinif)
    if category is None:
        parser.error(f"bilinmeyen sınıf: {args.sinif}")
    if category["acik"] is not True:
        print(f"yeni_bolum: sınıf kapalı: {args.sinif}", file=sys.stderr)
        return 1
    target = channel_dir / "bolumler" / args.bolum
    if target.exists() or target.is_symlink():
        print(f"yeni_bolum: hedef zaten var: {target}", file=sys.stderr)
        return 1

    meta = {
        "kanal": args.kanal, "bolum": args.bolum, "sinif": args.sinif,
        "program_adi": category["program_adi"], "kapanis_kunyesi": channel["kapanis_kunyesi"],
        "dil": channel["dil"], "profil": channel["animasyon_profili"], "olusturuldu": iso_now(),
    }
    summary = {key: meta[key] for key in ("program_adi", "kapanis_kunyesi")}
    summary["profil"] = oku_profil(meta["profil"])
    if "marka_paleti" in channel:
        summary["marka_paleti"] = channel["marka_paleti"]
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        pending = Path(temp) / args.bolum
        shutil.copytree(ROOT / "animasyon/sablon", pending, ignore=shutil.ignore_patterns("__pycache__"))
        font_dir = pending / "fonts"
        font_dir.mkdir(exist_ok=True)
        for asset in ("Montserrat.ttf", "Montserrat-OFL.txt"):
            shutil.copy2(ROOT / "montaj/font" / asset, font_dir / asset)
        write_json(pending / "bolum.json", meta)
        write_json(pending / "script/kanal.json", summary)
        # Concurrent creators stage independently; only one can reserve the target.
        try:
            target.mkdir()
        except FileExistsError:
            print(f"yeni_bolum: hedef zaten var: {target}", file=sys.stderr)
            return 1
        try:
            pending.rename(target)
        except OSError:
            target.rmdir()
            raise
    print(target)
    return 0


if __name__ == "__main__":
    raise SystemExit(calistir(main))
