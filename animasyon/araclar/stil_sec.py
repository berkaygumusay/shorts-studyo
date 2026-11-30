"""Kullanım: python stil_sec.py <EP> <id> --secen <ad> — insanın stil seçimini kaydeder."""

from pathlib import Path

from ortak import Parser, calistir, iso_now, write_json_atomic
from stil_oner import proposals, report


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep", type=Path)
    parser.add_argument("id")
    parser.add_argument("--secen", required=True)
    args = parser.parse_args()
    if not args.secen.strip():
        parser.error("--secen boş olamaz")
    entries, errors = proposals(args.ep)
    if errors:
        return report(errors)
    choice = next((item for item in entries if item["id"] == args.id), None)
    if choice is None:
        return report([f"öneri bulunamadı: {args.id}"])
    selection = {key: choice[key] for key in ("id", "ad", "lemo_stil", "palet")}
    path = args.ep / "stil/secim.json"
    write_json_atomic(path, selection | {"secen": args.secen, "tarih": iso_now()})
    print(path)
    return 0


if __name__ == "__main__":
    raise SystemExit(calistir(main))
