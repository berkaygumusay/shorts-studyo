#!/bin/bash
# Shorts Stüdyo derleme/paketleme girişi.
#   paketle.sh                      derle ve .app'i kur (sunucu kilidi canlıysa derlemez)
#   paketle.sh --guncel-mi          .app kaynak özetiyle eşitse 0, değilse 1
#   paketle.sh --derleme-yolu | --uygulama-yolu | --test [swift test argümanları…]
set -eu
DEPO="$(cd "$(dirname "$0")/.." && pwd -P)"
if [ -n "${STUDYO_CIKTI:-}" ]; then
  CIKTI="$STUDYO_CIKTI"
else
  OZET="$(printf '%s' "$DEPO" | shasum -a 1 | cut -c1-12)"
  CIKTI="$HOME/Library/Caches/shorts-studyo/$OZET"
fi
UYGULAMA="$CIKTI/Shorts Stüdyo.app"
ISLER="${MOTOR_ISLER:-$DEPO/isler}"

# masaustu/ altındaki kaynakların (Package.swift, Sources/**, *.sh, Ornekler/**) sıralı sha256 özeti.
kaynak_ozeti() {
  (
    cd "$DEPO/masaustu"
    { printf '%s\n' Package.swift; find Sources Ornekler -type f ! -name '.DS_Store'; find . -maxdepth 1 -type f -name '*.sh' | sed 's|^\./||'; } \
      | LC_ALL=C sort | while IFS= read -r f; do shasum -a 256 "$f"; done | shasum -a 256 | cut -d' ' -f1
  )
}

case "${1:-}" in
  --derleme-yolu) printf '%s\n' "$CIKTI/build" ;;
  --uygulama-yolu) printf '%s\n' "$UYGULAMA" ;;
  --test)
    shift
    exec swift test --package-path "$DEPO/masaustu" --scratch-path "$CIKTI/build" "$@"
    ;;
  --guncel-mi)
    [ -x "$UYGULAMA/Contents/MacOS/ShortsStudyo" ] && [ -f "$UYGULAMA/Contents/Resources/kaynak-ozeti" ] || exit 1
    [ "$(cat "$UYGULAMA/Contents/Resources/kaynak-ozeti")" = "$(kaynak_ozeti)" ] || exit 1
    ;;
  "")
    if [ -f "$ISLER/.arayuz.kilit" ]; then   # çalışan sunucunun bütünlük kapısı altında derleme yapma
      kp="$(tr -dc '0-9' < "$ISLER/.arayuz.kilit" 2>/dev/null || true)"
      if [ -n "$kp" ] && kill -0 "$kp" 2>/dev/null; then
        echo "arayuz açık (pid $kp); derleme yapılmadı" >&2
        exit 1
      fi
    fi
    mkdir -p "$CIKTI"
    swift build -c release --package-path "$DEPO/masaustu" --scratch-path "$CIKTI/build"
    BIN="$(swift build -c release --package-path "$DEPO/masaustu" --scratch-path "$CIKTI/build" --show-bin-path)/ShortsStudyo"
    [ -x "$BIN" ] || { echo "derleme çıktısı yok: $BIN" >&2; exit 1; }
    OZET_KAYNAK="$(kaynak_ozeti)"
    T="$(mktemp -d "$CIKTI/.kurulum.XXXXXX")"
    trap 'rm -rf "$T"' EXIT
    YENI="$T/Shorts Stüdyo.app"
    mkdir -p "$YENI/Contents/MacOS" "$YENI/Contents/Resources"
    cp "$BIN" "$YENI/Contents/MacOS/ShortsStudyo"
    "$YENI/Contents/MacOS/ShortsStudyo" --simge-iconset "$T/Simge.iconset"
    iconutil -c icns -o "$YENI/Contents/Resources/Simge.icns" "$T/Simge.iconset"
    printf '%s\n' "$OZET_KAYNAK" > "$YENI/Contents/Resources/kaynak-ozeti"
    P="$YENI/Contents/Info.plist"
    plutil -create xml1 "$P"
    plutil -insert CFBundleName -string "Shorts Stüdyo" "$P"
    plutil -insert CFBundleDisplayName -string "Shorts Stüdyo" "$P"
    plutil -insert CFBundleIdentifier -string "local.shorts-studyo.ShortsStudyo" "$P"
    plutil -insert CFBundleExecutable -string "ShortsStudyo" "$P"
    plutil -insert CFBundlePackageType -string "APPL" "$P"
    plutil -insert CFBundleIconFile -string "Simge" "$P"
    plutil -insert CFBundleShortVersionString -string "1.0" "$P"
    plutil -insert CFBundleVersion -string "1" "$P"
    plutil -insert LSMinimumSystemVersion -string "14.0" "$P"
    plutil -insert NSHighResolutionCapable -bool true "$P"
    plutil -insert NSAppTransportSecurity -dictionary "$P"
    plutil -insert NSAppTransportSecurity.NSAllowsLocalNetworking -bool true "$P"
    plutil -insert StudyoDepo -string "$DEPO" "$P"
    plutil -lint "$P" >/dev/null
    rm -rf "$UYGULAMA.eski"
    [ ! -e "$UYGULAMA" ] || mv "$UYGULAMA" "$UYGULAMA.eski"
    mv "$YENI" "$UYGULAMA"
    rm -rf "$UYGULAMA.eski"
    echo "kuruldu: $UYGULAMA"
    ;;
  *)
    echo "kullanım: masaustu/paketle.sh [--guncel-mi | --derleme-yolu | --uygulama-yolu | --test [swift test argümanları…]]" >&2
    exit 2
    ;;
esac
