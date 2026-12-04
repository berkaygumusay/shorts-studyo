#!/bin/sh
set -eu
usage() {
    printf '%s\n' 'Kullanım: sh build.sh [check | kare <t…> | stil | cover | temizle]' >&2
    exit 2
}
mode=${1:-}
case $mode in
    '') [ "$#" -eq 0 ] || usage ;;
    kare)
        shift
        [ "$#" -gt 0 ] || usage
        for t do
            case $t in ''|.*|*.*.*|*[!0-9.]*) usage ;; esac
        done ;;
    check|stil|cover|temizle|zamanlama|proxy) [ "$#" -eq 1 ] || usage ;;
    *) usage ;;
esac

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT=${PA_DEPO:-$(CDPATH= cd -- "$HERE/../../../.." && pwd)}
A="$ROOT/animasyon/araclar"
LIB="$ROOT/animasyon/lemo-opuscar"
PY="$LIB/.venv/bin/python"
export LIB LEMO_FF_THREADS=2 PYTHONDONTWRITEBYTECODE=1
export LEMO_DONE_SONRASI_SN="${LEMO_DONE_SONRASI_SN:-60}" LEMO_TOPLAM_SN="${LEMO_TOPLAM_SN:-3600}" LEMO_KAFES=1

abort() { printf '%s\n' "$1" >&2; exit "${2:-1}"; }
run() { nice -n 15 "$@"; }
render() {
    run "$PY" -B "$A/bekci.py" --done-sonrasi "$LEMO_DONE_SONRASI_SN" --toplam "$LEMO_TOPLAM_SN" -- node "$@"
}
tool() {
    file=$1
    shift
    run "$PY" -B "$A/$file" "$@"
}

for dir in out publish review; do
    [ ! -L "$HERE/$dir" ] || abort "build: $dir/ sembolik bağ olamaz"
done
mkdir -p "$HERE/out"
LOCK="$HERE/out/.kilit"
mkdir "$LOCK" 2>/dev/null || abort 'build: bu bölümde başka bir yapım çalışıyor (out/.kilit)'
WORK=
cleanup() {
    if [ -n "$WORK" ]; then rm -rf "$WORK"; fi
    rmdir "$LOCK"
}
trap cleanup 0
trap 'exit 1' HUP INT TERM

if [ "$mode" = temizle ]; then
    rm -f "$HERE/publish/final.mp4" "$HERE/publish/cover.jpg" "$HERE/review/contact.jpg"
    exit 0
fi
[ -x "$PY" ] && [ -f "$LIB/core/render/video.mjs" ] || abort 'build: lemo-opuscar ortamı yok' 2
if [ "$mode" = stil ]; then
    tool stil_oner.py "$HERE" --akis pa
    exit 0
fi

WORK=$(mktemp -d "$HERE/out/build.XXXXXX")
format=$(run "$PY" -B - "$A" "$HERE" "$mode" "${DENEME:-0}" <<'PYTHON'
from pathlib import Path
import sys

sys.path.insert(0, sys.argv[1])
from bindirme_kur import bolum_girdisi
from ortak import calistir, onay_gecerli, profil, read_json, sha256
from pa_sablon import manifest


def main():
    ep = Path(sys.argv[2])
    mode = sys.argv[3]
    for alt, record in manifest().items():
        # Only the two scene modules are replaceable by checked agent code.
        if alt not in ("src/sahne.js", "src/kapak.js") and sha256(bolum_girdisi(ep, Path(alt))) != record["sha256"]:
            raise ValueError(f"PA şablon SHA-256 uyuşmuyor: {alt}")
    for alt in ("script/narration.json", "timeline.json", "bolum.json", "stil/secim.json"):
        bolum_girdisi(ep, Path(alt))
    bolum_girdisi(ep, Path("script/lines.json"), zorunlu=False)
    production = not mode and sys.argv[4] != "1"
    if production:
        valid, issue = onay_gecerli(ep)
        if not valid:
            raise ValueError(f"PA metin onayı: {issue}")
    marker = bolum_girdisi(ep, Path(".ajan-kodu"), zorunlu=production)
    hashes = read_json(marker)["sha256"] if marker else None
    for file in ("sahne.js", "kapak.js"):
        module = bolum_girdisi(ep, Path("src") / file)
        if hashes is not None and hashes.get(file) != sha256(module):
            raise ValueError(f"PA denetlenmiş sahne SHA-256 uyuşmuyor: {file}")
    profile = profil(ep)
    if profile != read_json(bolum_girdisi(ep, Path("script/kanal.json")))["profil"]:
        raise ValueError("script/kanal.json profil kopyası güncel değil")
    shape = profile["kare"]
    print(f"{shape['w']}x{shape['h']} {shape['fps']}")
    return 0


raise SystemExit(calistir(main))
PYTHON
)
SIZE=${format% *}
FPS=${format##* }
cd "$LIB"

run node "$HERE/tools/gen_lines.mjs" "$HERE"
if [ "$mode" = zamanlama ]; then exit 0; fi

BINDIRME="$WORK/bindirme"
run "$PY" -B -c 'import sys; from pathlib import Path; sys.path.insert(0, sys.argv[1]); from pa_sablon import pa_bindirme_kur; pa_bindirme_kur(Path(sys.argv[2]), Path(sys.argv[3]))' "$A" "$HERE" "$BINDIRME"
still() { tool katman.py kare "$HERE" "$BINDIRME" "$@"; }
make_cover() { still "$WORK" "$SIZE" 0 --kapak; }
video() {
    rate=$1
    final=$2
    total=$(tool katman.py adet "$BINDIRME/script/lines.json" "$rate")
    render core/render/video.mjs "$HERE/sahne.html" --workers 2 --size "$SIZE" \
        --fps "$rate" --kare-sayisi "$total" --out "$WORK/sahne.mp4"
    render core/render/video.mjs "$BINDIRME/bindirme.html" --workers 2 --size "$SIZE" \
        --fps "$rate" --kare-sayisi "$total" --alfa --out "$WORK/bindirme.mov"
    tool katman.py video "$WORK/sahne.mp4" "$WORK/bindirme.mov" "$final" "$total" "$SIZE" "$rate"
    tool katman.py dogrula "$final" "$total" "$SIZE" "$rate"
}
kontrol() {
    ad=$1
    shift
    log="$WORK/kontrol-$ad.log"
    kod=0
    "$@" >"$log" 2>&1 || kod=$?
    cat "$log"
    durum=gecti
    if [ "$kod" -ne 0 ]; then
        durum=kaldi
    elif grep -q '^WARN ' "$log"; then
        durum=uyari
    fi
    if [ "$durum" = uyari ]; then
        ozet=$(grep '^WARN ' "$log" | tail -n 3 | tr '\n' ' ')
    else
        ozet=$(tail -n 3 "$log" | tr '\n' ' ')
    fi
    printf 'PA_KONTROL %s %s %s\n' "$ad" "$durum" "$ozet"
    return "$kod"
}
yazi_check() {
    render "$A/pa/textcheck.mjs" "$BINDIRME" --bindirme || return $?
    render "$A/pa/textcheck.mjs" "$BINDIRME" --kapak || return $?
    render "$HERE/tools/readcheck.mjs" "$BINDIRME" || return $?
}
check() {
    kontrol beatcheck tool pa/beatcheck.py "$HERE" --map timeline.json --sub 2
    kontrol factlint tool pa/factlint.py "$HERE"
    kontrol check yazi_check
}
hareket_check() {
    run "$PY" -B "$HERE/tools/kare_denetle.py" "$A" "$HERE" "$1" || return $?
    if [ -s "$HERE/out/blackdetect.txt" ]; then
        printf '%s\n' 'blackdetect: PA filminde siyah aralık var' >&2
        return 1
    fi
    tool pa/motioncheck.py "$HERE" --video "$1"
}

case $mode in
    check)
        check
        render core/render/still.mjs "$HERE/sahne.html" 0.5 --size "$SIZE" --out "$WORK/check"
        render core/render/still.mjs "$HERE/kapak-sahne.html" 0 --size "$SIZE" --out "$WORK/cover-check"
        printf '%s\n' 'check: ok'
        exit 0 ;;
    kare)
        still "$WORK/kare" "$SIZE" "$@"
        [ ! -L "$HERE/review/kare" ] || abort 'build: review/kare/ sembolik bağ olamaz'
        mkdir -p "$HERE/review/kare"
        mv "$WORK/kare/"*.jpg "$HERE/review/kare/"
        exit 0 ;;
    cover)
        make_cover
        mkdir -p "$HERE/publish"
        mv "$WORK/cover.jpg" "$HERE/publish/cover.jpg"
        exit 0 ;;
    proxy)
        video 2 "$WORK/proxy.mp4"
        tool pa/motioncheck.py "$HERE" --video "$WORK/proxy.mp4"
        exit 0 ;;
esac

check
video "$FPS" "$WORK/final.mp4"
kontrol motioncheck hareket_check "$WORK/final.mp4"
tool teslimcheck.py "$HERE" "$WORK/final.mp4" --sessiz
make_cover
TIMES=$(run "$PY" -B -c '
import json, sys
with open(sys.argv[1], encoding="utf-8") as source:
    duration = json.load(source)["dur"]
print(" ".join(f"{duration * (index + 0.5) / 12:.2f}" for index in range(12)))
' "$BINDIRME/script/lines.json")
still "$WORK/contact" "$SIZE" $TIMES
set --
for t in $TIMES; do set -- "$@" "$WORK/contact/t_$t.jpg"; done
run "$PY" -B core/render/sheet.py "$WORK/contact.jpg" "$@" --cols 6 --w 360
mkdir -p "$HERE/publish" "$HERE/review"
mv "$WORK/final.mp4" "$WORK/cover.jpg" "$HERE/publish/"
mv "$WORK/contact.jpg" "$HERE/review/contact.jpg"
printf '%s\n' 'build: publish/final.mp4 · publish/cover.jpg · review/contact.jpg'
