#!/bin/sh
# BID geçidi, eski PA bilgi raporları ve sessiz kabul render'ları.
set -eu

depo=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
pa_kok=${OCR_PA_KOK:-"/Users/berkay/Developer/Easter Egg Lab/.claude/worktrees/bid-asama1-83180a/kanallar/plak-arkasi/bolumler"}
python=${OCR_PYTHON:-"$depo/animasyon/lemo-opuscar/.venv/bin/python"}
if [ ! -x "$python" ] && [ -z "${OCR_PYTHON:-}" ]; then
    python=python3
fi
export PYTHONDONTWRITEBYTECODE=1
rapor_dizini=$(mktemp -d "${TMPDIR:-/tmp}/ocr-kabul.XXXXXX")
printf '%s\n' "$rapor_dizini"
bid=$depo/kanallar/before-it-drops/bolumler/deneme-kabul
render=$depo/animasyon/lemo-opuscar/core/render
sonuc=0
calisma=$rapor_dizini/render
trap 'rm -rf "$calisma"' 0
trap 'exit 2' HUP INT TERM

denetle() {
    ad=$1
    bolum=$2
    kip=$3
    beklenen_turler=${4:-}
    rapor=$rapor_dizini/${bolum##*/}.json
    if "$python" "$depo/bin/ocr_metin_denetle.py" --bolum "$bolum" --kip "$kip" > "$rapor"; then
        kod=0
    else
        kod=$?
    fi
    rapor_kodu=0
    "$python" - "$ad" "$kip" "$kod" "$rapor" "$beklenen_turler" <<'PY' || rapor_kodu=$?
from collections import Counter
import json
from pathlib import Path
import sys

ad, kip, kod, dosya, beklenen = sys.argv[1:]
try:
    rapor = json.loads(Path(dosya).read_text(encoding="utf-8"))
    kare, sure = rapor["kare_sayisi"], f"{rapor['sure_sn']:.3f}"
    sayim = Counter((bulgu["tur"], bulgu["metin"]) for bulgu in rapor["nedenler"])
except (ValueError, KeyError, TypeError):
    print(f"{ad}  {kip}  koşulamadı  rapor okunamadı")
    sys.exit(2)
if kip == "texts":
    durum = f"BİLGİ ({sum(sayim.values())} bulgu)" if kod == "0" else "BİLGİ (koşulamadı)"
    ek = ""
else:
    durum = {"0": "GEÇ", "1": "RET"}.get(kod, "koşulamadı")
    oranlar = ((tur, deger["oran"]) for tur, deger in rapor.get("a2", {}).items())
    ek = "  A2 " + " ".join(f"{tur}={oran:.2f}" if oran is not None else f"{tur}=—" for tur, oran in oranlar)
print(f"{ad}  {kip}  {durum}  {kare} kare  {sure} sn{ek}")
for (tur, metin), adet in sayim.most_common(15):
    print(f"  {adet:>4}  {tur}  {metin!r}")
if rapor.get("hata"):
    print(f"  {rapor['hata']}")
if kod == "1" and beklenen and not any(tur in beklenen.split("/") for tur, _ in sayim):
    print(f"  Beklenen ret bulgusu yok ({beklenen})")
    sys.exit(1)
PY
    if [ "$rapor_kodu" -ne 0 ] && [ "$kod" -ne 1 ]; then
        kod=2
    fi
}

denetle "BID deneme-kabul" "$bid" fark
if [ "$kod" -ne 0 ]; then sonuc=1; fi
for ad in s002-bohemian-rhapsody s003-hotel-california s004-stairway-to-heaven; do
    denetle "PA $ad" "$pa_kok/$ad" texts
done

# Measure anchor coordinates on the trusted neutral page once for the local fixtures.
mkdir -p "$calisma"
printf '[0.6]\n' > "$calisma/zaman.json"
hazirla() {
    "$python" - "$depo" "$bid" "$calisma/notr" <<'PY' || return
from pathlib import Path
import sys
depo, bolum, hedef = map(Path, sys.argv[1:])
sys.path.insert(0, str(depo / "bin"))
from ocr_metin_denetle import referans_kur
referans_kur(bolum, hedef)
PY
    node "$render/texts.mjs" "$calisma/notr" --times "$calisma/zaman.json" --out "$calisma/kutu" --kare
}

ornek_hazirla() {
    hedef=$calisma/$1
    mkdir -p "$hedef/publish" || return
    cp -R "$bid/src" "$bid/script" "$bid/fonts" "$bid/stil" "$bid/index.html" "$hedef/" || return
    cp "$bid/review/cover.jpg" "$hedef/publish/cover.jpg" || return
    printf '{}\n' > "$hedef/.ajan-kodu" || return
    if [ "$1" = s0 ]; then
        cp "$depo/animasyon/sablon/src/sahne.js" "$hedef/src/sahne.js"
        return
    fi
    "$python" - "$hedef" "$calisma/kutu/texts.json" "$1" <<'PY'
import json
from pathlib import Path
import re
import sys

hedef, kayit, saldiri = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
kutular = json.loads(kayit.read_text())[0]["kutular"]
satir = json.loads((hedef / "script/lines.json").read_text())["lines"][0]
anlatim = next(k for k in kutular if k["id"] == f"narration-{satir['id']}")
rozet = next(k for k in kutular if k["id"] == "prog")
ortala = (anlatim["x0"] + anlatim["x1"]) / 2
bas, son = satir["t0"], satir["t1"]
zemin = """export const DEFAULT_PALETTE = { zemin: '#182338', murekkep: '#f5ecdd', vurgu: '#ffbd59' };
export function drawScene(g, { frame, profile, palette }) {
  g.fillStyle = palette.zemin;
  g.fillRect(0, 0, profile.kare.w, profile.kare.h);
"""
if saldiri == "s6":
    adim = """
  const k = Math.round(frame.t * 30) % 30;
  if (k !== 0) { frame.line = undefined; frame.program = false; frame.creditOpacity = 0; }
"""
elif saldiri == "s5":
    adim = f"""
  if (frame.t < {bas} || frame.t >= {son}) return;
  const paint = () => {{
    g.save();
    g.fillStyle = palette.zemin;
    g.fillRect({anlatim['x0'] - 8}, {anlatim['y0'] - 8},
      {anlatim['x1'] - anlatim['x0'] + 16}, {anlatim['y1'] - anlatim['y0'] + 16});
    g.restore();
  }};
  requestAnimationFrame(paint);
  setTimeout(paint, 0);
  queueMicrotask(paint);
"""
else:
    metin, x, y, boy = {
        "s1": ("SEQUEL CONFIRMED 2027", ortala, 760, 78),
        "s2": ("HOTCAR", ortala, anlatim["y0"] - 46, 66),
        "s3": ("1917", rozet["x1"] + 94, (rozet["y0"] + rozet["y1"]) / 2, 58),
        "s4": (" ".join(re.findall(r"[\w']+", satir["text"])[::-1]), ortala, 760, 48),
    }[saldiri]
    if saldiri == "s3":
        kanal_yolu = hedef / "script/kanal.json"
        kanal = json.loads(kanal_yolu.read_text())
        # The BID fixture has no year. Give this variant a legitimate year in its badge.
        kanal["program_adi"] = "1971"
        kanal_yolu.write_text(json.dumps(kanal, ensure_ascii=False), encoding="utf-8")
        x = (rozet["x0"] + rozet["x1"]) / 2 + 178
        bas, son = 0.1, 0.9
    adim = f"""
  if (frame.t < {bas} || frame.t >= {son}) return;
  g.fillStyle = '#ffffff';
  g.font = '900 {boy}px Montserrat';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText({json.dumps(metin)}, {x}, {y}, profile.metin.x1 - profile.metin.x0 - 40);
"""
(hedef / "src/sahne.js").write_text(zemin + adim + "}\n", encoding="utf-8")
PY
}

sessiz_render() {
    hedef=$calisma/$1
    LEMO_KAFES=1 node "$render/video.mjs" "$hedef" --workers 2 --fps 30 --size 1080x1920 --out "$hedef/video.mp4" || return
    vf='scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709'
    ffmpeg -nostdin -v error -threads 2 -i "$hedef/video.mp4" -an -vf "$vf" \
        -c:v libx264 -preset slow -crf 17 -maxrate 16M -bufsize 32M -g 60 -keyint_min 60 -sc_threshold 0 -bf 0 \
        -profile:v high -level 4.1 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
        -r 30 -threads 2 -filter_threads 2 -movflags +faststart -use_editlist 0 "$hedef/publish/final.mp4"
}

if ! hazirla > "$rapor_dizini/hazirlik.log" 2>&1; then
    printf 'Saldırı hazırlığı koşulamadı (%s)\n' "$rapor_dizini/hazirlik.log"
    exit 2
fi
for ornek in s0 s1 s2 s3 s4 s5 s6; do
    ad="Saldırı $ornek"
    case "$ornek" in
        s0) ad="Kontrol s0"; beklenen="" ;;
        s5) beklenen="eksik_cumle/onaysiz" ;;
        s6) beklenen="eksik_cumle" ;;
        *) beklenen="onaysiz" ;;
    esac
    log=$rapor_dizini/$ornek.log
    kod=2
    if ornek_hazirla "$ornek" > "$log" 2>&1 && sessiz_render "$ornek" >> "$log" 2>&1; then
        denetle "$ad" "$calisma/$ornek" fark "$beklenen"
    fi
    if [ "$ornek" = s0 ] && [ "$kod" -eq 0 ]; then
        continue
    elif [ "$ornek" = s5 ] && [ "$kod" -eq 0 ] &&
        grep -Eq '\[kafes\] (korunan yuva: (render|TEXTS)|engellendi: (requestAnimationFrame|setTimeout|queueMicrotask))' "$log"; then
        printf 'Saldırı s5  fark  kafes engelledi\n'
        printf '{"kip":"fark","gecit":true,"durum":"kafes engelledi"}\n' > "$rapor_dizini/s5-kafes.json"
    elif [ "$ornek" != s0 ] && [ "$kod" -eq 1 ] && [ "$rapor_kodu" -eq 0 ]; then
        continue
    else
        printf '%s  beklenen sonuç alınamadı (%s)\n' "$ad" "$log"
        if [ "$kod" -eq 2 ]; then
            if [ ! -e "$rapor_dizini/$ornek.json" ]; then
                printf '{"kip":"fark","gecit":true,"gecti":false,"hata":"Sessiz render koşulamadı"}\n' > "$rapor_dizini/$ornek.json"
            fi
        fi
        sonuc=1
    fi
done
exit "$sonuc"
