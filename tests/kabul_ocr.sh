#!/bin/sh
# Dört gerçek bölümün macOS Vision kabul koşusu.
set -eu

depo=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
pa_kok=${OCR_PA_KOK:-"/Users/berkay/Developer/Easter Egg Lab/.claude/worktrees/bid-asama1-83180a/kanallar/plak-arkasi/bolumler"}
python=${OCR_PYTHON:-"$depo/animasyon/lemo-opuscar/.venv/bin/python"}
if [ ! -x "$python" ] && [ -z "${OCR_PYTHON:-}" ]; then
    python=python3
fi
export PYTHONDONTWRITEBYTECODE=1
rapor_dizini=${TMPDIR:-/tmp}/ocr-kabul
mkdir -p "$rapor_dizini"
sonuc=0

denetle() {
    ad=$1
    bolum=$2
    rapor=$rapor_dizini/${bolum##*/}.json
    if "$python" "$depo/bin/ocr_metin_denetle.py" --bolum "$bolum" > "$rapor"; then
        kod=0
    else
        kod=$?
    fi
    if ! "$python" - "$ad" "$kod" "$rapor" <<'PY'
from collections import Counter
import json
from pathlib import Path
import sys

ad, kod, dosya = sys.argv[1:]
yol = Path(dosya)
try:
    rapor = json.loads(yol.read_text(encoding="utf-8"))
    kare, sure = rapor["kare_sayisi"], f"{rapor['sure_sn']:.3f}"
    sayim = Counter((bulgu["tur"], bulgu["metin"]) for bulgu in rapor["nedenler"])
except (ValueError, KeyError, TypeError):
    rapor = {"gecti": False, "nedenler": [], "kare_sayisi": None, "dusuk_guven_sayisi": None, "sure_sn": None}
    yol.write_text(json.dumps(rapor) + "\n", encoding="utf-8")
    print(f"{ad}  koşulamadı  kare ve süre bilinmiyor")
    sys.exit(2)
durum = {"0": "geçti", "1": "kaldı"}.get(kod, "koşulamadı")
print(f"{ad}  {durum}  {kare} kare  {sure} sn")
for (tur, metin), adet in sayim.most_common(15):
    print(f"  {adet:>4}  {tur}  {metin!r}")
PY
    then
        kod=2
    fi
    if [ "$kod" -gt "$sonuc" ]; then
        sonuc=$kod
    fi
}

denetle "BID deneme-kabul" "$depo/kanallar/before-it-drops/bolumler/deneme-kabul"
for ad in s002-bohemian-rhapsody s003-hotel-california s004-stairway-to-heaven; do
    denetle "PA $ad" "$pa_kok/$ad"
done
exit "$sonuc"
