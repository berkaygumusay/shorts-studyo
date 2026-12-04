"""Kanonik PA şablon dosyalarını doğrula ve güvenilir bindirmeyi kur."""

import json
from pathlib import Path
import shutil

from bindirme_kur import bolum_girdisi, kopyala
from ortak import ROOT, sha256


def manifest(root=ROOT):
    return json.loads((root / "animasyon/sablon-pa/sha256.json").read_text(encoding="utf-8"))


def sablon_kopyala(target, *, overlay=False, root=ROOT):
    for alt, record in manifest(root).items():
        if overlay and not record.get("overlay"):
            continue
        source = root / record["source"]
        if sha256(source) != record["sha256"]:
            raise ValueError(f"PA şablon SHA-256 uyuşmuyor: {alt}")
        kopyala(source, target / alt)


def pa_bindirme_kur(ep, target):
    target.mkdir()
    try:
        sablon_kopyala(target, overlay=True)
        for alt in ("script/lines.json", "timeline.json", "bolum.json", "stil/secim.json",
                    "script/series.json", "script/kunye.json"):
            kopyala(bolum_girdisi(ep, Path(alt)), target / alt)
    except Exception:
        shutil.rmtree(target)
        raise
