"""Bölüm verilerinden ve kanonik dosyalardan ayrı bindirme dizinini kur."""

from pathlib import Path
import shutil
import stat
from urllib.parse import unquote, urlsplit

from ortak import ROOT, Parser, calistir, read_json


SABLON = ROOT / "animasyon/sablon"
BINDIRME_DOSYALARI = (
    "bindirme.html", "bindirme-kapak.html", "src/bindirme.js", "src/bindirme-video.js",
    "src/bindirme-kapak.js", "src/kontrast.js", "src/metin.js", "src/marka.js", "src/yazi.js",
    "src/yorum.js", "src/zaman.js", "src/package.json",
)


def bolum_girdisi(bolum, alt, *, zorunlu=True):
    """Kontrol etmeden ara dizin veya dosya izleme."""
    yol = bolum
    if not stat.S_ISDIR(yol.lstat().st_mode):
        raise ValueError("Bindirme girdisinin bölüm kökü gerçek dizin olmalıdır")
    for i, parca in enumerate(alt.parts):
        yol /= parca
        try:
            mode = yol.lstat().st_mode
        except FileNotFoundError:
            if not zorunlu:
                return None
            raise ValueError(f"Bindirme girdisi bulunamadı: {alt}") from None
        if stat.S_ISLNK(mode):
            raise ValueError(f"Bindirme girdisi sembolik bağ olamaz: {yol.relative_to(bolum)}")
        beklenen = stat.S_ISREG if i == len(alt.parts) - 1 else stat.S_ISDIR
        if not beklenen(mode):
            raise ValueError(f"Geçersiz bindirme girdisi: {yol.relative_to(bolum)}")
    return yol


def logo_yolu(source):
    if not source or source.lstrip().startswith("<svg"):
        return None
    url = urlsplit(source.strip())
    yol = unquote(url.path)
    if (url.scheme or url.netloc or url.query or url.fragment or yol.startswith("/")
            or any(char in yol for char in ("\\", ":", "\0")) or ".." in yol.split("/")
            or not yol.endswith(".svg")):
        raise ValueError("logo_svg bölüm içi yerel SVG olmalıdır")
    return Path(yol)


def kopyala(kaynak, hedef):
    hedef.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(kaynak, hedef)


def bindirme_kur(bolum, hedef, *, lines_zorunlu=True):
    hedef.mkdir()
    try:
        def veri(alt, *, zorunlu=True):
            kaynak = bolum_girdisi(bolum, Path(alt), zorunlu=zorunlu)
            if kaynak is not None:
                kopyala(kaynak, hedef / alt)

        veri("script/lines.json", zorunlu=lines_zorunlu)
        veri("script/kanal.json")
        veri("script/narration.json")
        veri("stil/secim.json", zorunlu=False)
        veri("events.json", zorunlu=False)
        logo = logo_yolu(read_json(hedef / "script/kanal.json").get("logo_svg"))
        if logo is not None:
            veri(logo)

        for alt in BINDIRME_DOSYALARI:
            kopyala(SABLON / alt, hedef / alt)
        kopyala(ROOT / "montaj/font/Montserrat.ttf", hedef / "fonts/Montserrat.ttf")
    except Exception:
        shutil.rmtree(hedef)
        raise


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("bolum", type=Path)
    parser.add_argument("hedef", type=Path)
    parser.add_argument("--zamanlama-istege-bagli", action="store_true")
    args = parser.parse_args()
    bindirme_kur(args.bolum, args.hedef, lines_zorunlu=not args.zamanlama_istege_bagli)
    return 0


if __name__ == "__main__":
    raise SystemExit(calistir(main))
