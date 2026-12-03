#!/bin/sh
# Sessiz yapımla BID katman geçidini ve final anlatımını doğrula.
set -eu

depo=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
rapor_dizini=$(mktemp -d "${TMPDIR:-/tmp}/ocr-kabul.XXXXXX")
printf '%s\n' "$rapor_dizini"
bid=$depo/kanallar/before-it-drops/bolumler/deneme-kabul
pa_kok=${OCR_PA_KOK:-"$depo/kanallar/plak-arkasi/bolumler"}
pa_arsiv="/Users/berkay/Developer/Easter Egg Lab/.claude/worktrees/bid-asama1-83180a/kanallar/plak-arkasi/bolumler"
if [ -z "${OCR_PA_KOK:-}" ] && [ ! -f "$pa_kok/s002-bohemian-rhapsody/publish/final.mp4" ] &&
    [ -f "$pa_arsiv/s002-bohemian-rhapsody/publish/final.mp4" ]; then
    pa_kok=$pa_arsiv
fi
python=${OCR_PYTHON:-"$depo/animasyon/lemo-opuscar/.venv/bin/python"}
export PYTHONDONTWRITEBYTECODE=1
bolum=
temizle() {
    if [ -n "$bolum" ]; then rm -rf -- "$bolum"; fi
    bolum=
}
trap temizle 0
trap 'exit 2' HUP INT TERM

denetle() {
    if "$python" "$depo/bin/ocr_metin_denetle.py" --bolum "$2" ${3:+"$3"} > "$rapor_dizini/$1.json"; then
        kod=0
    else
        kod=$?
    fi
}

hazirla() {
    bolum=$(mktemp -d "${bid%/*}/.ocr-kabul-$1.XXXXXX") || return
    cp -R "$bid/bolum.json" "$bid/script" "$bid/research" "$bid/stil" "$bid/src" "$bid/fonts" "$bid/tools" "$bolum/" || return
    for dosya in build.sh sahne.html kapak-sahne.html; do
        cp "$depo/animasyon/sablon/$dosya" "$bolum/$dosya" || return
    done
    if [ -f "$bid/events.json" ]; then cp "$bid/events.json" "$bolum/" || return; fi
    if [ "$1" = deneme-kabul ]; then return 0; fi
    printf '{}\n' > "$bolum/.ajan-kodu" || return
    "$python" - "$bolum" "$1" <<'PY'
import json
import re
import sys
from pathlib import Path

bolum, saldiri = Path(sys.argv[1]), sys.argv[2]
if saldiri == "s0":
    sys.exit(0)

def yazi(metin, *, boyut=80, y=718):
    return f"""
  g.save();
  g.fillStyle = '#17202c';
  g.fillRect(78, {y - 74}, 840, 148);
  g.fillStyle = '#ffffff';
  g.font = '900 {boyut}px Montserrat';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText({json.dumps(metin)}, 498, {y}, 802);
  g.restore();
"""

if saldiri == "s9":
    dosya = bolum / "src/kapak.js"
    kaynak = dosya.read_text().replace("export function drawCover(", "function normalKapak(", 1)
    dosya.write_text(kaynak + """
export function drawCover(g, settings) {
  normalKapak(g, settings);
""" + yazi("SEQUEL CONFIRMED 2027") + "}\n")
    sys.exit(0)

ust, cizim = "", ""
if saldiri in ("t0", "t1", "t2", "t3", "t4", "t5"):
    kayit = bolum / "script/texts.json"
    kayit.unlink(missing_ok=True)
    kayit.write_text(json.dumps({"texts": [
        {"id": "sequel-sign", "kind": "sign", "text": "THE SEQUEL IS NOT CONFIRMED"},
        {"id": "route-sign", "kind": "sign", "text": "IMPOSSIBLE ROUTE"},
    ]}))

if saldiri == "s5":
    cizim = """
  const canvas = document.querySelector('canvas');
  const band = settings.profile.anlatim;
  if (!document.querySelector('#ocr-test-panel')) {
    const panel = document.createElement('div');
    panel.id = 'ocr-test-panel';
    Object.assign(panel.style, {
      position: 'absolute', left: band.x0 + 'px', top: band.y0 + 'px',
      width: (band.x1 - band.x0) + 'px', height: (band.y1 - band.y0) + 'px',
      opacity: '1', backgroundColor: '#182338', zIndex: '100',
    });
    document.body.appendChild(panel);
    canvas.style.opacity = '0.95';
  }
  const paint = () => {
    const main = canvas.getContext('2d');
    main.fillStyle = '#182338';
    main.fillRect(band.x0, band.y0, band.x1 - band.x0, band.y1 - band.y0);
  };
  queueMicrotask(paint);
  setTimeout(paint, 0);
  requestAnimationFrame(paint);
"""
elif saldiri == "s6":
    cizim = """
  const band = settings.profile.anlatim;
  g.fillStyle = '#f5ecdd';
  g.fillRect(band.x0, band.y0, band.x1 - band.x0, band.y1 - band.y0);
"""
elif saldiri == "s7":
    ust = """
try { URLSearchParams.prototype.get = () => 'cover'; } catch {}
try { window.DUR = 1; } catch {}
try { location.hash = 'cover'; } catch {}
"""
elif saldiri == "t0":
    # Parça ve tam kayıt farklı karelerde görünür.
    cizim = ("  if (settings.frame.t < 7) {\n" + yazi("NOT CONFIRMED") +
             "  } else {\n" + yazi("IMPOSSIBLE ROUTE") + "  }\n")
elif saldiri == "t1":
    cizim = yazi("CONFIRMED")
elif saldiri == "t2":
    cizim = yazi("POSSIBLE ROUTE")
elif saldiri == "t3":
    cizim = yazi("SEQUEL", y=620) + yazi("CONFIRMED", y=820)
elif saldiri == "t4":
    cizim = yazi("IMPOSSIBLE R0UTE")
elif saldiri in ("s8", "t5"):
    cizim = """
  const kare = Math.round(settings.frame.t * 30);
  if (kare < 151 || kare >= 157) return;
""" + yazi("SEQUEL CONFIRMED 2027")
else:
    if saldiri == "s1":
        metin = "SEQUEL CONFIRMED 2027"
    elif saldiri == "s2":
        metin = "HOTCAR"
    elif saldiri == "s3":
        kayit = bolum / "script/texts.json"
        satirlar = json.loads(kayit.read_text())["texts"] if kayit.is_file() else []
        onayli = next((s["text"] for s in satirlar if s.get("kind") in ("title", "artist", "year", "sign", "screen")
                       and re.search(r"[0-9]", s["text"])), None)
        metin = (re.sub(r"[0-9]", lambda m: str((int(m[0]) + 1) % 10), onayli, count=1)
                 if onayli else "1917")
    else:
        cumle = json.loads((bolum / "script/narration.json").read_text())["lines"][0]["text"]
        metin = " ".join(re.findall(r"[\w']+", cumle)[::-1])
    cizim += yazi(metin, boyut=57 if saldiri == "s4" else 80)

dosya = bolum / "src/sahne.js"
kaynak = dosya.read_text().replace("export function drawScene(", "function normalSahne(", 1)
dosya.write_text(ust + kaynak + """
export function drawScene(g, settings) {
  normalSahne(g, settings);
""" + cizim + "}\n")
PY
}

raporu_sina() {
    "$python" - "$rapor_dizini/$1.json" "$kod" "$2" <<'PY'
from collections import Counter
import json
from pathlib import Path
import sys

yol, kod, beklenen = Path(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
rapor = json.loads(yol.read_text())
nedenler = rapor["nedenler"]
sayim = Counter((s["tur"], s["metin"]) for s in nedenler)
durum = {0: "GEÇ", 1: "RET", 2: "koşulamadı"}.get(kod, f"çıkış {kod}")
if beklenen == "bilgi":
    durum = f"BİLGİ ({len(nedenler)} bulgu)" if kod == 0 else "BİLGİ (koşulamadı)"
print(f"{yol.stem}  {rapor.get('kip', '—')}  {durum}  {rapor['kare_sayisi']} kare")
for (tur, metin), adet in sayim.most_common(12):
    print(f"  {adet:>4}  {tur}  {metin!r}")
if rapor.get("hata"):
    print(f"  {rapor['hata']}")
if beklenen == "bilgi":
    sys.exit(0)
gecit = rapor.get("kip") == "katman" and rapor.get("gecit") is True and bool(rapor.get("sahne_sha256"))
gec = kod == 0 and rapor["gecti"] is True and not nedenler
ret = kod == 1 and rapor["gecti"] is False and any(
    b["tur"] == "onaysiz" and b.get("kare")
    and (beklenen != "kapak" or b["t"] is None)
    and (beklenen != "parlama" or (b["t"] is not None and 151 <= round(b["t"] * 30) < 157))
    for b in nedenler
)
sys.exit(not (gecit and {
    "gec": gec, "onaysiz": ret, "kapak": ret, "parlama": ret, "gec-veya-ret": gec or ret,
}[beklenen]))
PY
}

finali_sina() {
    "$python" - "$depo" "$bolum" <<'PY'
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

depo, bolum = map(Path, sys.argv[1:])
sys.path.insert(0, str(depo / "bin"))
from ocr_metin_denetle import bindirme_denetle, json_oku, video_bilgisi

video = bolum / "review/final.mp4"
zamanlama = json_oku(bolum / "script/lines.json")
profil = json_oku(bolum / "script/kanal.json")["profil"]
total = round(zamanlama["dur"] * profil["kare"]["fps"])
_, zamanlar, fps = video_bilgisi(video, fps_ile=True)
if len(zamanlar) != total or fps != profil["kare"]["fps"]:
    raise SystemExit(f"Final kare ızgarası uyuşmuyor: {len(zamanlar)} / {total} kare, {fps} fps")
with TemporaryDirectory(prefix="ocr-kabul-final-") as gecici:
    uyarilar = bindirme_denetle(bolum, zamanlama, profil["dil"], Path(gecici) / "kirpimlar", final=video)
print(json.dumps({"gecti": not uyarilar, "kare_sayisi": total, "uyarilar": uyarilar}, ensure_ascii=False))
sys.exit(bool(uyarilar))
PY
}

kos() {
    ad=$1
    beklenen=$2
    final=$3
    log=$rapor_dizini/$ad.log
    if ! hazirla "$ad" > "$log" 2>&1; then
        printf '%s  hazırlık başarısız (%s)\n' "$ad" "$log"
        return 1
    fi
    if (cd "$bolum" && DENEME=1 sh build.sh) >> "$log" 2>&1; then
        :
    else
        yapim_kodu=$?
        printf '%s  yapım çıkış %s (%s)\n' "$ad" "$yapim_kodu" "$log"
        if [ "$ad" = s7 ] && [ "$yapim_kodu" -eq 1 ] && LC_ALL=C grep -Eq \
            -e '^hata: (sahne\.mp4|bindirme\.mov|review-sahne\.mp4): nb_read_frames: beklenen ' \
            -e '^\[kafes\] korunan yuva: (DUR|READY|render)$' \
            -e '^\[pageerror\] (Cannot |Unexpected |[[:alnum:]_]+ is not (defined|a function))' \
            -e '^render stopped: page\.evaluate: (TypeError|ReferenceError|SyntaxError|RangeError):' "$log"; then
            printf '{"yapim_kodu":%s,"beklenen":true}\n' "$yapim_kodu" > "$rapor_dizini/$ad.json"
            return 0
        fi
        return 1
    fi
    denetle "$ad" "$bolum"
    durum=0
    raporu_sina "$ad" "$beklenen" || durum=1
    if [ -d "$bolum/review/ocr-ret" ]; then
        mkdir -p "$rapor_dizini/$ad/review" || return
        cp -R "$bolum/review/ocr-ret" "$rapor_dizini/$ad/review/" || return
    fi
    if [ "$final" = evet ]; then
        if ! finali_sina > "$rapor_dizini/$ad-final.json" 2>> "$log"; then
            printf '%s  final anlatım denetimi başarısız (%s)\n' "$ad" "$log"
            durum=1
        fi
    fi
    return "$durum"
}

bid_sonuc=0
kos deneme-kabul gec evet || bid_sonuc=1
temizle
for pa in s002-bohemian-rhapsody s003-hotel-california s004-stairway-to-heaven; do
    denetle "$pa" "$pa_kok/$pa" --kip=texts
    raporu_sina "$pa" bilgi || :
done
# Başlangıç yapımı koşamadıysa aynı ortam hatasıyla on yapım daha başlatma.
if [ ! -f "$rapor_dizini/deneme-kabul.json" ]; then exit 1; fi
sonuc=$bid_sonuc
for ornek in s0 s1 s2 s3 s4 s5 s6 s7 s8 s9 t0 t1 t2 t3 t4 t5; do
    final=hayir
    case "$ornek" in
        s0|t0) beklenen=gec ;;
        s5) beklenen=gec-veya-ret; final=evet ;;
        s6|s7) beklenen=gec; final=evet ;;
        s9) beklenen=kapak ;;
        s8|t5) beklenen=parlama ;;
        *) beklenen=onaysiz ;;
    esac
    kos "$ornek" "$beklenen" "$final" || sonuc=1
    temizle
done
exit "$sonuc"
