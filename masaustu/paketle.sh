#!/bin/bash
# Shorts Stüdyo derleme/paketleme girişi. Bu sürüm: --derleme-yolu, --uygulama-yolu, --test.
set -eu
DEPO="$(cd "$(dirname "$0")/.." && pwd -P)"
if [ -n "${STUDYO_CIKTI:-}" ]; then
  CIKTI="$STUDYO_CIKTI"
else
  OZET="$(printf '%s' "$DEPO" | shasum -a 1 | cut -c1-12)"
  CIKTI="$HOME/Library/Caches/shorts-studyo/$OZET"
fi

case "${1:-}" in
  --derleme-yolu) printf '%s\n' "$CIKTI/build" ;;
  --uygulama-yolu) printf '%s\n' "$CIKTI/Shorts Stüdyo.app" ;;
  --test)
    shift
    exec swift test --package-path "$DEPO/masaustu" --scratch-path "$CIKTI/build" "$@"
    ;;
  *)
    echo "kullanım: masaustu/paketle.sh --derleme-yolu | --uygulama-yolu | --test [swift test argümanları…]" >&2
    exit 2
    ;;
esac
