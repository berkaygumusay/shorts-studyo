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
ISLER="${MOTOR_ISLER:-$DEPO/kanallar/easter-egg-lab/isler}"

# Çalışan sunucunun bütünlük kapısı altında derleme yapma.
canli_sunucu_kilidini_denetle() {
  local kilit="$1" kp
  if [ -f "$kilit" ]; then
    kp="$(tr -dc '0-9' < "$kilit" 2>/dev/null || true)"
    if [ -n "$kp" ] && kill -0 "$kp" 2>/dev/null; then
      echo "arayuz açık (pid $kp); derleme yapılmadı (kilit: $kilit)" >&2
      exit 1
    fi
  fi
}

# masaustu/ altındaki kaynakların (Package.swift, Sources/**, *.sh, Ornekler/**) sıralı sha256 özeti.
kaynak_ozeti() {
  (
    set -o pipefail
    cd "$DEPO/masaustu"
    # `find` hataları (izin, eksik dizin) boru hattında kaybolmasın: önce ayrı toplanır, hata -> özet yok.
    agac="$(find Sources Ornekler -type f ! -name '.DS_Store')" || exit 1
    kok="$(find . -maxdepth 1 -type f -name '*.sh')" || exit 1
    { printf '%s\n' Package.swift; printf '%s\n' "$agac"; printf '%s\n' "$kok" | sed 's|^\./||'; } | grep -v '^$' \
      | LC_ALL=C sort | while IFS= read -r f; do shasum -a 256 "$f" || exit 1; done | shasum -a 256 | cut -d' ' -f1
  )
}

imza_kimligi() {
  local cikti kimlikler
  if [ "${STUDYO_IMZA+x}" = x ]; then
    if [ -z "$STUDYO_IMZA" ] || [ "$STUDYO_IMZA" = "-" ]; then
      echo "STUDYO_IMZA geçerli bir kod imzalama kimliği olmalı." >&2
      return 1
    fi
    printf '%s\n' "$STUDYO_IMZA"
    return
  fi
  cikti="$(security find-identity -v -p codesigning)" || {
    echo "Kod imzalama kimlikleri okunamadı. STUDYO_IMZA ile bir kimlik seç." >&2
    return 1
  }
  kimlikler="$(printf '%s\n' "$cikti" | LC_ALL=C awk '
    $1 ~ /^[0-9]+\)$/ && $2 ~ /^[[:xdigit:]]+$/ && length($2) == 40 && $0 ~ / "Apple Development:/ { print $2 }
  ')"
  case "$kimlikler" in
    "") echo "Geçerli Apple Development imza kimliği bulunamadı. STUDYO_IMZA ile bir kimlik seç." >&2; return 1 ;;
    *$'\n'*) echo "Birden çok Apple Development imza kimliği var. STUDYO_IMZA ile bir kimlik seç." >&2; return 1 ;;
    *) printf '%s\n' "$kimlikler" ;;
  esac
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
    [ "$(plutil -extract StudyoDepo raw "$UYGULAMA/Contents/Info.plist" 2>/dev/null)" = "$DEPO" ] || exit 1   # depo yolu değiştiyse bayat
    guncel_ozet="$(kaynak_ozeti)" || exit 1
    [ -n "$guncel_ozet" ] && [ "$(cat "$UYGULAMA/Contents/Resources/kaynak-ozeti")" = "$guncel_ozet" ] || exit 1
    ;;
  "")
    canli_sunucu_kilidini_denetle "$ISLER/.arayuz.kilit"
    if [ -z "${MOTOR_ISLER:-}" ]; then
      canli_sunucu_kilidini_denetle "$DEPO/isler/.arayuz.kilit"  # geçiş sırasında eski kökü kullanan sunucu
    fi
    mkdir -p "$CIKTI"
    # Aynı çıktı dizinini iki paketle.sh birlikte kullanmaz: mkdir kilidi; ölü pid'li kilit devralınmaz (yarışsız tek yol: elle silmek).
    KILIT="$CIKTI/.paketle.kilit"
    kilitle() {
      local kp
      if mkdir "$KILIT" 2>/dev/null; then
        # pid yazılamazsa (disk dolu vb.) kilidi sahipsiz bırakma: kendi dizinini kaldırıp vazgeç.
        if ! printf '%s\n' "$$" > "$KILIT/pid" 2>/dev/null; then rm -rf "$KILIT"; echo "paketle kilidine pid yazılamadı: $KILIT" >&2; return 1; fi
        return 0
      fi
      sleep 0.2
      kp="$(tr -dc '0-9' < "$KILIT/pid" 2>/dev/null || true)"
      if [ -z "$kp" ]; then
        # Sahip pid'i henüz yazmamış olabilir (ya da yazmadan düşmüş): canlı kilit sanılır, devralınmaz.
        echo "paketle kilidi sahibi belirsiz (pid yok); başka bir paketle.sh başlıyor olabilir. Emin değilsen sil: $KILIT" >&2
        return 1
      fi
      if kill -0 "$kp" 2>/dev/null; then
        echo "başka bir paketle.sh çalışıyor (pid $kp); bitmesini bekle (kilit: $KILIT)" >&2
        return 1
      fi
      # Ölü pid'li kilit: otomatik devralma YARIŞLIDIR (kontrol ile mv arasında başka biri kilidi silip yeniden alabilir),
      # bu yüzden devralınmaz; kullanıcı kilidi elle siler. Yanlışlıkla canlı kilidi çalmaktansa durmak güvenlidir.
      echo "paketle kilidi eski bir sürecten kalmış (pid $kp ölü). Elle sil: $KILIT" >&2
      return 1
    }
    kilitle || exit 1
    T=""
    temizle() {
      # Eski uygulama kenara alındıysa ve yenisi yerine geçmediyse geri koy; sonra geçici dizini ve kilidi bırak.
      if [ -n "$T" ] && [ -e "$T/eski" ] && [ ! -e "$UYGULAMA" ]; then
        # Eskinin tek kopyası burada: geri konamazsa geçici dizin SİLİNMEZ (kullanıcı elle kurtarır).
        if ! mv "$T/eski" "$UYGULAMA"; then echo "eski uygulama geri konamadı; tek kopya: $T/eski" >&2; T=""; fi
      fi
      [ -z "$T" ] || rm -rf "$T"
      [ "$(cat "$KILIT/pid" 2>/dev/null)" != "$$" ] || rm -rf "$KILIT"
    }
    trap temizle EXIT
    trap 'exit 130' INT
    trap 'exit 143' TERM
    OZET_KAYNAK="$(kaynak_ozeti)" || { echo "kaynak özeti hesaplanamadı" >&2; exit 1; }   # derlemeden ÖNCE: derleme sırasında değişen kaynak bayat görünür
    [ -n "$OZET_KAYNAK" ] || { echo "kaynak özeti boş" >&2; exit 1; }
    swift build -c release --package-path "$DEPO/masaustu" --scratch-path "$CIKTI/build"
    BIN="$(swift build -c release --package-path "$DEPO/masaustu" --scratch-path "$CIKTI/build" --show-bin-path)/ShortsStudyo"
    [ -x "$BIN" ] || { echo "derleme çıktısı yok: $BIN" >&2; exit 1; }
    T="$(mktemp -d "$CIKTI/.kurulum.XXXXXX")"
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
    KIMLIK="$(imza_kimligi)" || exit 1
    codesign --force --options runtime --timestamp=none --sign "$KIMLIK" "$YENI"
    codesign --verify --strict "$YENI"
    [ ! -e "$UYGULAMA" ] || mv "$UYGULAMA" "$T/eski"
    mv "$YENI" "$UYGULAMA"   # düşerse EXIT tuzağı eskiyi geri koyar
    echo "kuruldu: $UYGULAMA"
    ;;
  *)
    echo "kullanım: masaustu/paketle.sh [--guncel-mi | --derleme-yolu | --uygulama-yolu | --test [swift test argümanları…]]" >&2
    exit 2
    ;;
esac
