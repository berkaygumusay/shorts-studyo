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

abort() { printf '%s\n' "$1" >&2; exit "${2:-1}"; }
run() { nice -n 15 "$@"; }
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
    '') require ffmpeg ffprobe ;;
    proxy|cover) require ffmpeg ;;
esac
WORK=$(mktemp -d "$HERE/out/build.XXXXXX")

# The page can only read the local copy. Reject a stale copy before rendering.
format=$(run "$PY" -B - "$A" "$HERE" "$mode" "${DENEME:-0}" <<'PYTHON'
from pathlib import Path
import sys

sys.path.insert(0, sys.argv[1])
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
    if source != read_json(ep / "script/kanal.json")["profil"]:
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

mkdir -p "$HERE/review"
if [ -n "$mode" ] || [ "${DENEME:-0}" != 1 ]; then mkdir -p "$HERE/publish"; fi
cd "$LIB"

generate() { run node "$HERE/tools/gen_lines.mjs"; }
still() { run node core/render/still.mjs "$HERE" --size "$SIZE" "$@"; }
video() { run node core/render/video.mjs "$HERE" --workers 2 --size "$SIZE" "$@"; }

check() {
    generate
    tool izgaracheck.py "$HERE"
    if [ -f "$HERE/research/facts.json" ]; then
        tool factlint.py "$HERE"
    else
        printf '%s\n' 'factlint: facts.json yok (deneme)'
    fi
    run node "$A/textcheck.mjs" "$HERE"
    printf '%s\n' 'check: ok'
}

make_cover() {
    still 0 --q 'cover=1' --out "$WORK"
    run ffmpeg -v error -y -threads 2 -i "$WORK/t_0.jpg" -threads 2 -frames:v 1 -q:v 2 "$WORK/cover.jpg"
}

case $mode in
    check) check; exit 0 ;;
    kare) generate; still "$@" --out "$HERE/review/kare"; exit 0 ;;
    stil) tool stil_oner.py "$HERE"; exit 0 ;;
    proxy)
        generate
        video --fps 2 --out "$WORK/proxy.mp4"
        tool motioncheck.py "$HERE" --video "$WORK/proxy.mp4"
        mv "$WORK/proxy.mp4" "$HERE/out/proxy.mp4"
        printf '%s\n' "$HERE/out/proxy.mp4"
        exit 0
        ;;
    cover)
        generate
        make_cover
        mv "$WORK/cover.jpg" "$HERE/publish/cover.jpg"
        printf '%s\n' "$HERE/publish/cover.jpg"
        exit 0
        ;;
esac

check
video --fps "$FPS" --out "$WORK/video.mp4"

# Grade into limited-range BT.709, with a closed two-second GOP and no edit list.
VF="scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709"
GOP=$((2 * FPS))
X264="-c:v libx264 -preset slow -crf 17 -maxrate 16M -bufsize 32M -g $GOP -keyint_min $GOP -sc_threshold 0 -bf 0 -profile:v high -level 4.1 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -r $FPS"
run ffmpeg -v error -y -threads 2 -i "$WORK/video.mp4" -an -vf "$VF" $X264 \
    -threads 2 -filter_threads 2 -movflags +faststart -use_editlist 0 "$WORK/final.mp4"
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

make_cover
TIMES=$(run "$PY" -B -c '
import json, sys
with open(sys.argv[1], encoding="utf-8") as source:
    duration = json.load(source)["dur"]
print(" ".join(f"{duration * (index + 0.5) / 12:.2f}" for index in range(12)))
' "$HERE/script/lines.json")
still $TIMES --out "$WORK/contact"
set --
for t in $TIMES; do set -- "$@" "$WORK/contact/t_$t.jpg"; done
run "$PY" -B core/render/sheet.py "$WORK/contact.jpg" "$@" --cols 6 --w 360
mv "$WORK/cover.jpg" "$STAGE/publish/cover.jpg"
if [ "${DENEME:-0}" = 1 ]; then
    mv "$STAGE/publish/final.mp4" "$STAGE/publish/cover.jpg" "$WORK/contact.jpg" "$HERE/review/"
    printf '%s\n' 'DENEME: yayınlanamaz (stil seçimi/metin onayı atlandı)'
    exit 0
fi
for output in "$STAGE/publish/"*; do mv "$output" "$HERE/publish/"; done
if [ -f "$STAGE/out/voice.wav" ]; then mv "$STAGE/out/voice.wav" "$HERE/out/voice.wav"; fi
mv "$WORK/contact.jpg" "$HERE/review/contact.jpg"
printf '%s\n' 'build: publish/final.mp4 · publish/cover.jpg · review/contact.jpg'
