"""Kullanım: python stil_oner.py <EP> [--kuru] — üç stil önerisini doğrular ve örnekler."""

import json
import math
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

from bindirme_kur import SABLON, bindirme_kur, bolum_girdisi, kopyala
from katman import render_kareler
from ortak import LEMO, Parser, profil, read_json, write_json


def proposals(ep, *, pa=False):
    try:
        data = read_json(ep / "stil/oneriler.json")
    except (OSError, ValueError) as error:
        return [], [str(error)]
    entries = data.get("oneriler") if isinstance(data, dict) else None
    if not isinstance(entries, list):
        return [], ["oneriler bir liste olmalı"]
    errors = []
    if len(entries) != 3:
        errors.append("tam olarak 3 öneri gerekli")
    seen = set()
    styles = LEMO / "styles"
    for index, item in enumerate(entries, 1):
        label = f"öneri {index}"
        if not isinstance(item, dict):
            errors.append(f"{label}: nesne olmalı")
            continue
        identity = item.get("id")
        if not isinstance(identity, str) or not re.fullmatch(r"[a-z0-9-]{2,30}", identity):
            errors.append(f"{label}: id geçersiz")
        elif identity == "karsilastirma":
            errors.append(f"{label}: id temas sayfasına ayrıldı: {identity}")
        elif identity in seen:
            errors.append(f"{label}: id tekrarı: {identity}")
        else:
            seen.add(identity)
        style = item.get("lemo_stil")
        if (not isinstance(style, str) or not re.fullmatch(r"[a-z0-9_-]+", style)
                or not (styles / style).is_dir()):
            errors.append(f"{label}: lemo_stil klasörü yok: {style}")
        for key in ("ad", "gerekce"):
            if not isinstance(item.get(key), str) or not item[key].strip():
                errors.append(f"{label}: {key} boş veya geçersiz")
        time = item.get("ornek_kare_t")
        if not pa and (type(time) not in (int, float) or not 0 <= time < math.inf):
            errors.append(f"{label}: ornek_kare_t geçersiz")
        palette = item.get("palet")
        for color in ("zemin", "murekkep", "vurgu"):
            value = palette.get(color) if isinstance(palette, dict) else None
            if not isinstance(value, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
                errors.append(f"{label}: palet.{color} geçersiz")
    return entries, errors


def render(ep, entries):
    from PIL import Image, ImageOps

    config = profil(ep)
    if config != read_json(bolum_girdisi(ep, Path("script/kanal.json")))["profil"]:
        raise ValueError("script/kanal.json profil kopyası güncel değil")
    frame = config["kare"]
    size = f"{frame['w']}x{frame['h']}"
    review = ep / "review/stil"
    review.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=review) as temp:
        pending = Path(temp)
        bindirme = pending / "bindirme"
        bindirme_kur(ep, bindirme, lines_zorunlu=False)
        if not (bindirme / "script/lines.json").is_file():
            subprocess.run(["node", SABLON / "tools/gen_lines.mjs", bindirme], stdout=sys.stderr, check=True)
        sahne = pending / "sahne"
        for alt in ("sahne.html", "src/sahne-ana.js", "src/sahne-girdileri.js", "src/zaman.js", "src/package.json"):
            kopyala(SABLON / alt, sahne / alt)
        for alt in ("script/kanal.json", "script/lines.json", "fonts/Montserrat.ttf"):
            kopyala(bindirme / alt, sahne / alt)
        kopyala(bolum_girdisi(ep, Path("src/sahne.js")), sahne / "src/sahne.js")
        if bolum_girdisi(ep, Path(".ajan-kodu"), zorunlu=False) is not None:
            (sahne / ".ajan-kodu").touch()

        duration = read_json(bindirme / "script/lines.json")["dur"]
        shots, references, posters = [], [], []
        for item in entries:
            identity, time, style = (item[key] for key in ("id", "ornek_kare_t", "lemo_stil"))
            if time >= duration:
                raise ValueError(f"{identity}: stil örneği sürenin dışında ({time} ≥ {duration})")
            choice = {key: item[key] for key in ("id", "ad", "lemo_stil", "palet")}
            for directory in (sahne, bindirme):
                selection = directory / "stil/secim.json"
                selection.parent.mkdir(exist_ok=True)
                write_json(selection, choice)
            time = str(time)
            render_kareler(sahne, bindirme, pending, size, [time])
            shot = pending / f"{identity}.jpg"
            (pending / f"t_{time}.jpg").rename(shot)
            shots.append(shot)
            poster = LEMO / "styles" / style / "poster.jpg"
            # Match the sheet's cell aspect ratio while keeping each poster undistorted.
            thumb = pending / f"{identity}.referans.jpg"
            dimensions = (375, 375 * frame["h"] // frame["w"])
            backdrop = Image.new("RGB", dimensions, (20, 20, 24))
            if poster.is_file():
                original = pending / f"{identity}.poster.jpg"
                shutil.copyfile(poster, original)
                posters.append(original)
                with Image.open(poster) as source:
                    image = ImageOps.contain(source.convert("RGB"), dimensions)
                    backdrop.paste(image, ((backdrop.width - image.width) // 2,
                                           (backdrop.height - image.height) // 2))
            backdrop.save(thumb)
            references.append(thumb)
        sheet = pending / "karsilastirma.jpg"
        subprocess.run(["nice", "-n", "15", sys.executable, "core/render/sheet.py", sheet,
                        *shots, *references, "--cols", "3", "--w", "375"],
                       cwd=LEMO, stdout=sys.stderr, check=True)
        for file in [*shots, *posters, sheet]:
            file.replace(review / file.name)
        for item in entries:
            filename = f"{item['id']}.poster.jpg"
            if not any(poster.name == filename for poster in posters):
                (review / filename).unlink(missing_ok=True)
    return {"kareler": [f"review/stil/{shot.name}" for shot in shots],
            "karsilastirma": f"review/stil/{sheet.name}"}


def render_pa(ep, entries):
    from pa_sablon import pa_bindirme_kur, sablon_kopyala

    config = profil(ep)
    frame = config["kare"]
    size = f"{frame['w']}x{frame['h']}"
    if (ep / "review").is_symlink() or (ep / "review/stil").is_symlink():
        raise ValueError("PA stil örnek yolu sembolik bağ olamaz")
    review = ep / "review/stil"
    review.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=review) as temp:
        pending = Path(temp)
        scene = pending / "sahne"
        sablon_kopyala(scene)
        for alt in ("bolum.json", "script/kanal.json"):
            kopyala(bolum_girdisi(ep, Path(alt)), scene / alt)
        style = scene / "stil/secim.json"
        style.parent.mkdir()
        write_json(scene / "script/kunye.json", {"yayin_no": 999})
        write_json(scene / "timeline.json", {"beats": [0.8 * i for i in range(14)]})
        write_json(scene / "script/lines.json", {
            "dur": 10.4, "fps": frame["fps"], "fade": {"t0": 8, "t1": 8.8, "tail_beats": 2},
            "lines": [
                {"id": "s1a", "text": "Bir plak dönmeye başlar.", "card": 1, "role": "cumle1",
                 "bar": 1, "beat": 1, "t0": 0, "t1": 3.2, "wipe_t1": 0.4},
                {"id": "s1b", "text": "İlk ses odaya yayılır.", "card": 1, "role": "cumle2",
                 "bar": 2, "beat": 1, "t0": 3.2, "t1": 8, "wipe_t1": 3.6},
            ],
        })
        times = ["0.8", "3.8", "6.4"]
        sheets = []
        overlays = pending / "bindirmeler"
        overlays.mkdir()
        for item in entries:
            write_json(style, {key: item[key] for key in ("id", "ad", "lemo_stil", "palet", "yazi_tipi")})
            overlay = overlays / item["id"]
            pa_bindirme_kur(scene, overlay)
            render_kareler(scene, overlay, overlay, size, times)
            sheet = pending / f"{item['id']}.jpg"
            subprocess.run(["nice", "-n", "15", sys.executable, "core/render/sheet.py", sheet,
                            *(overlay / f"t_{time}.jpg" for time in times), "--cols", "3", "--w", "360"],
                           cwd=LEMO, stdout=sys.stderr, check=True)
            sheets.append(sheet)
        for sheet in sheets:
            sheet.replace(review / sheet.name)
    return {"kareler": [f"review/stil/{sheet.name}" for sheet in sheets]}


def report(errors):
    for error in errors:
        print(f"STIL: {error}", file=sys.stderr)
    return 1


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep", type=Path)
    parser.add_argument("--kuru", action="store_true")
    parser.add_argument("--akis", choices=("bid", "pa"), default="bid")
    args = parser.parse_args()
    pa = args.akis == "pa"
    entries, errors = proposals(args.ep, pa=pa)
    if errors:
        return report(errors)
    try:
        summary = {"kareler": [], "karsilastirma": None} if args.kuru else (render_pa if pa else render)(args.ep.resolve(), entries)
    except (OSError, ValueError, TypeError, KeyError, ImportError, subprocess.CalledProcessError) as error:
        return report([str(error)])
    print(json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
