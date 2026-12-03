#!/bin/sh
# Build a silent master or run one review mode. All outputs stay in the episode.
set -eu
usage() {
    printf '%s\n' 'Kullanım: sh build.sh [check | kare <t…> | stil | proxy | cover | temizle]' >&2
    exit 2
}
mode=${1:-}
case $mode in
    '') [ "$#" -eq 0 ] || usage ;;
    kare)
        shift
        [ "$#" -gt 0 ] || usage
        for t do
            case $t in
                ''|.*|*.*.*|*[!0-9.]*) usage ;;
            esac
        done
        ;;
    check|stil|proxy|cover|temizle) [ "$#" -eq 1 ] || usage ;;
    *) usage ;;
esac

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT=$(CDPATH= cd -- "$HERE/../../../.." && pwd)
A="$ROOT/animasyon/araclar"
LIB="$ROOT/animasyon/lemo-opuscar"
PY="$LIB/.venv/bin/python"
export LIB LEMO_FF_THREADS=2 PYTHONDONTWRITEBYTECODE=1
export LEMO_DONE_SONRASI_SN="${LEMO_DONE_SONRASI_SN:-60}" LEMO_TOPLAM_SN="${LEMO_TOPLAM_SN:-3600}"

abort() { printf '%s\n' "$1" >&2; exit "${2:-1}"; }
run() { nice -n 15 "$@"; }
render() {
    run "$PY" -B "$A/bekci.py" --done-sonrasi "$LEMO_DONE_SONRASI_SN" --toplam "$LEMO_TOPLAM_SN" -- node "$@"
}
tool() {
    name=$1
    shift
    run "$PY" -B "$A/$name" "$@"
}

clean_publish() {
    for file in "$HERE/publish/"*.mp4; do
        [ "${file##*/}" = final.mp4 ] || rm -f -- "$file"
    done
    rm -f -- "$HERE/publish/cover.jpg"
}

made_out=0
if mkdir "$HERE/out" 2>/dev/null; then
    made_out=1
elif [ ! -d "$HERE/out" ]; then
    abort 'build: out/ açılamadı'
fi
LOCK="$HERE/out/.kilit"
mkdir "$LOCK" 2>/dev/null || abort 'build: bu bölümde başka bir yapım çalışıyor (out/.kilit)'
WORK=
cleanup() {
    if [ -n "$WORK" ]; then rm -rf "$WORK"; fi
    rmdir "$LOCK"
    if [ "$made_out" = 1 ]; then rmdir "$HERE/out" 2>/dev/null || :; fi
}
trap cleanup 0
trap 'exit 1' HUP INT TERM

case $mode in
    '') clean_publish ;;
    temizle) clean_publish; exit 0 ;;
esac
if [ -z "$mode" ] && [ "${DENEME:-0}" != 1 ]; then
    [ -f "$HERE/stil/secim.json" ] || abort 'build: stil seçilmedi (stil_sec.py)'
    [ -f "$HERE/script/onay.json" ] || abort 'build: metin onaylanmadı (script/onay.json)'
fi
[ -x "$PY" ] && [ -f "$LIB/core/render/video.mjs" ] || abort 'build: lemo-opuscar ortamı yok' 2
require() {
    for executable do
        command -v "$executable" >/dev/null || abort "build: komut bulunamadı: $executable" 2
    done
}
require nice node
case $mode in
    ''|proxy) require ffmpeg ffprobe ;;
esac
WORK=$(mktemp -d "$HERE/out/build.XXXXXX")

# The page can only read the local copy. Reject a stale copy before rendering.
format=$(run "$PY" -B - "$A" "$HERE" "$mode" "${DENEME:-0}" <<'PYTHON'
from pathlib import Path
import sys

sys.path.insert(0, sys.argv[1])
from bindirme_kur import bolum_girdisi
from ortak import calistir, onay_gecerli, profil, read_json
from stil_sec import stil_gecerli


def main():
    ep = Path(sys.argv[2])
    if not sys.argv[3] and sys.argv[4] != "1":
        for gate, validate in (("stil", stil_gecerli), ("onay", onay_gecerli)):
            valid, issue = validate(ep)
            if not valid:
                print(f"build: {gate}: {issue}", file=sys.stderr)
                return 1
    source = profil(ep)
    if source != read_json(bolum_girdisi(ep, Path("script/kanal.json")))["profil"]:
        print("build: script/kanal.json profil kopyası güncel değil", file=sys.stderr)
        return 1
    frame = source["kare"]
    print(f"{frame['w']}x{frame['h']} {frame['fps']}")
    return 0


raise SystemExit(calistir(main))
PYTHON
)
SIZE=${format% *}
FPS=${format##* }

[ ! -L "$HERE/review" ] || abort 'build: review/ sembolik bağ olamaz'
mkdir -p "$HERE/review"
if [ -n "$mode" ] || [ "${DENEME:-0}" != 1 ]; then mkdir -p "$HERE/publish"; fi
cd "$LIB"

generate() { run node "$HERE/tools/gen_lines.mjs"; }
BINDIRME="$WORK/bindirme"
prepare() {
    # Detect links in the episode inputs before gen_lines can overwrite lines.json.
    tool bindirme_kur.py "$HERE" "$BINDIRME" --zamanlama-istege-bagli
    generate
    cp "$HERE/script/lines.json" "$BINDIRME/script/lines.json"
}
still() { tool katman.py kare "$HERE" "$BINDIRME" "$@"; }
video() {
    rate=$1
    final=$2
    shift 2
    total=$(tool katman.py adet "$BINDIRME/script/lines.json" "$rate")
    render core/render/video.mjs "$HERE/sahne.html" --workers 2 --size "$SIZE" \
        --fps "$rate" --kare-sayisi "$total" --out "$WORK/sahne.mp4"
    render core/render/video.mjs "$BINDIRME/bindirme.html" --workers 2 --size "$SIZE" \
        --fps "$rate" --kare-sayisi "$total" --alfa --out "$WORK/bindirme.mov"
    tool katman.py video "$WORK/sahne.mp4" "$WORK/bindirme.mov" "$final" "$total" "$SIZE" "$rate" "$@"
}

check() {
    prepare
    tool izgaracheck.py "$HERE"
    if [ -f "$HERE/research/facts.json" ]; then
        tool factlint.py "$HERE"
    else
        printf '%s\n' 'factlint: facts.json yok (deneme)'
    fi
    if [ "$mode" = check ]; then
        render core/render/still.mjs "$HERE/sahne.html" 0.5 --size "$SIZE" --out "$WORK/check"
    fi
    run node "$A/textcheck.mjs" "$HERE" --bindirme "$BINDIRME" "$@"
}

make_cover() {
    still "$WORK" "$SIZE" 0 --kapak "$@"
}

case $mode in
    check)
        check
        printf '%s\n' 'check: ok'
        exit 0
        ;;
    kare)
        prepare
        still "$WORK/kare" "$SIZE" "$@"
        mkdir -p "$HERE/review/kare"
        mv "$WORK/kare/"*.jpg "$HERE/review/kare/"
        exit 0
        ;;
    stil) tool stil_oner.py "$HERE"; exit 0 ;;
    proxy)
        prepare
        video 2 "$WORK/proxy.mp4"
        tool motioncheck.py "$HERE" --video "$WORK/proxy.mp4"
        mv "$WORK/proxy.mp4" "$HERE/out/proxy.mp4"
        printf '%s\n' "$HERE/out/proxy.mp4"
        exit 0
        ;;
    cover)
        prepare
        make_cover
        mv "$WORK/cover.jpg" "$HERE/publish/cover.jpg"
        printf '%s\n' "$HERE/publish/cover.jpg"
        exit 0
        ;;
esac

check --ocr-cikti "$WORK"
printf '%s\n' 'check: ok'
video "$FPS" "$WORK/final.mp4" --review "$WORK/review-sahne.mp4"
run "$PY" -B "$HERE/tools/kare_denetle.py" "$A" "$HERE" "$WORK/final.mp4"
tool motioncheck.py "$HERE" --video "$WORK/final.mp4"

tool teslimcheck.py "$HERE" "$WORK/final.mp4" --sessiz
STAGE="$WORK/teslim"
mkdir -p "$STAGE/publish"
mv "$WORK/final.mp4" "$STAGE/publish/final.mp4"
if [ "${DENEME:-0}" != 1 ]; then
    if [ -f "$HERE/audio/voice/dur.json" ]; then
        # Mix against staged video and read-only episode inputs until the whole build passes.
        for input in bolum.json stil script audio; do
            ln -s "$HERE/$input" "$STAGE/$input"
        done
        sh "$A/karistir.sh" "$STAGE"
    else
        printf '%s\n' 'ses yok: yalnız sessiz ana kopya (deneme)'
    fi
fi

make_cover --kapak-sahne "$WORK/kapak-sahne.png"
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
mv "$WORK/cover.jpg" "$STAGE/publish/cover.jpg"
mv "$WORK/review-sahne.mp4" "$HERE/review/sahne.mp4"
mv "$WORK/kapak-sahne.png" "$HERE/review/kapak-sahne.png"
rm -rf "$HERE/review/bindirme-ocr"
rm -f "$HERE/review/bindirme-texts.json"
if [ -f "$WORK/bindirme-texts.json" ]; then
    mv "$WORK/bindirme-ocr" "$WORK/bindirme-texts.json" "$HERE/review/"
fi
if [ "${DENEME:-0}" = 1 ]; then
    mv "$STAGE/publish/final.mp4" "$STAGE/publish/cover.jpg" "$WORK/contact.jpg" "$HERE/review/"
    printf '%s\n' 'DENEME: yayınlanamaz (stil seçimi/metin onayı atlandı)'
    exit 0
fi
for output in "$STAGE/publish/"*; do mv "$output" "$HERE/publish/"; done
if [ -f "$STAGE/out/voice.wav" ]; then mv "$STAGE/out/voice.wav" "$HERE/out/voice.wav"; fi
mv "$WORK/contact.jpg" "$HERE/review/contact.jpg"
printf '%s\n' 'build: publish/final.mp4 · publish/cover.jpg · review/sahne.mp4 · review/contact.jpg'
