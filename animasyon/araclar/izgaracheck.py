"""Kullanım: python izgaracheck.py <EP> — metin ve olay zamanlarını kare ızgarasında denetler."""

import math
from pathlib import Path

from ortak import Parser, calistir, guvenli_alan, read_json


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep", type=Path)
    ep = parser.parse_args().ep
    fps = guvenli_alan()["kare"]["fps"]

    def on_grid(seconds):
        return math.isfinite(seconds) and abs(seconds - round(seconds * fps) / fps) <= 1e-3

    bad = []
    for line in read_json(ep / "script/lines.json")["lines"]:
        for field in ("t0", "t1"):
            seconds = line[field]
            if field == "t0" and seconds < 0:
                continue
            if not on_grid(seconds):
                bad.append(f"lines {line['id']}.{field}={seconds}")
    events = ep / "events.json"
    if events.exists():
        for event in read_json(events)["ev"]:
            if not on_grid(event["t"]):
                bad.append(f"event {event.get('type', '?')} t={event['t']}")
    for issue in bad:
        print(f"OFF  {issue}")
    print(f"ızgara 1/{fps} sn · ızgara dışı: {len(bad)}")
    return int(bool(bad))


if __name__ == "__main__":
    raise SystemExit(calistir(main))
