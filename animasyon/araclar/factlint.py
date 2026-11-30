"""Kullanım: python factlint.py <EP> — İngilizce sayıları ve anlatım kaynaklarını denetler."""

from pathlib import Path
import re
from urllib.parse import urlparse

from ortak import Parser, calistir, read_json


def nums(text):
    numbers = set()
    for token in re.findall(r"\d[\d.,]*", text):
        token = token.rstrip(".,")
        if re.fullmatch(r"\d{1,3}(?:,\d{3})+(?:\.\d+)?", token):
            numbers.add(float(token.replace(",", "")))
        else:
            numbers.update(float(part) for part in re.findall(r"\d+(?:\.\d+)?", token))
    return numbers


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("ep", type=Path)
    ep = parser.parse_args().ep
    facts = {fact["id"]: fact for fact in read_json(ep / "research/facts.json")}
    schedule = read_json(ep / "script/lines.json")
    narration = read_json(ep / "script/narration.json")
    known = set()
    lonely = missing = unsourced = 0
    for fact_id, fact in facts.items():
        for field in ("claim", "number", "note"):
            known.update(nums(str(fact.get(field, ""))))
        if fact.get("status") == "unknown":
            continue
        domains = {urlparse(source["url"]).netloc.lower().removeprefix("www.")
                   for source in fact.get("sources", [])}
        if len(domains - {""}) < 2:
            print(f"ONESRC {fact_id}")
            lonely += 1
    for line in narration["lines"]:
        if not line.get("facts"):
            print(f"NOFACTS {line['id']}")
            missing += 1
        for fact_id in line.get("facts", []):
            if fact_id not in facts:
                print(f"NOFACT {line['id']}: {fact_id}")
                missing += 1
            elif facts[fact_id].get("status") == "unknown":
                print(f"UNKNOWN {line['id']}: {fact_id}")
                missing += 1
    for line in schedule["lines"]:
        if not line.get("pass"):
            for number in sorted(nums(line["text"]) - known):
                print(f"NOSRC {line['id']}: {number} ← {line['text']!r}")
                unsourced += 1
    print(f"kaynaksız sayı: {unsourced} · tek kaynaklı: {lonely} · eksik fact: {missing}")
    return int(bool(unsourced or lonely or missing))


if __name__ == "__main__":
    raise SystemExit(calistir(main))
