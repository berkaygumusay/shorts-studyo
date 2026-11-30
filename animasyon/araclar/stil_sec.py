"""Kullanım: python stil_sec.py <EP> <id> --secen <ad> — insanın stil seçimini kaydeder."""

from pathlib import Path
import sys

from ortak import Parser, calistir, dolu_metin, iso_now, iso_tarih, read_json, write_json_atomic
from stil_oner import proposals, report


SECIM_ALANLARI = ("id", "ad", "lemo_stil", "palet")


def stil_gecerli(ep):
    try:
        selection = read_json(ep / "stil/secim.json")
    except FileNotFoundError:
        return False, "stil/secim.json yok"
    except (OSError, ValueError):
        return False, "stil/secim.json okunamadı"
    if not isinstance(selection, dict) or not dolu_metin(selection.get("secen")) or not iso_tarih(selection.get("tarih")):
        return False, "stil/secim.json secen veya tarih geçersiz"
    entries, errors = proposals(ep)
    if errors:
        return False, f"stil/oneriler.json geçersiz: {'; '.join(errors)}"
    choice = next((item for item in entries if item["id"] == selection.get("id")), None)
    if choice is None:
        return False, "seçilen id önerilerde yok"
    if any(selection.get(key) != choice[key] for key in SECIM_ALANLARI):
        return False, "stil seçimi önerideki ad, lemo_stil veya palet ile eşleşmiyor"
    return True, ""


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep", type=Path)
    parser.add_argument("id")
    parser.add_argument("--secen", required=True)
    args = parser.parse_args()
    if not args.secen.strip():
        parser.error("--secen boş olamaz")
    if not (args.ep / "stil/oneriler.json").is_file():
        print("stil_sec: stil/oneriler.json yok", file=sys.stderr)
        return 1
    entries, errors = proposals(args.ep)
    if errors:
        return report(errors)
    choice = next((item for item in entries if item["id"] == args.id), None)
    if choice is None:
        return report([f"öneri bulunamadı: {args.id}"])
    selection = {key: choice[key] for key in SECIM_ALANLARI}
    path = args.ep / "stil/secim.json"
    write_json_atomic(path, selection | {"secen": args.secen, "tarih": iso_now()})
    print(path)
    return 0


if __name__ == "__main__":
    raise SystemExit(calistir(main))
