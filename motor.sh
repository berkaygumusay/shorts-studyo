#!/usr/bin/env bash
# GTA 6 easter egg Shorts motoru — tek giriş noktası. Ayrıntı: README.md
set -euo pipefail
sir_fdsiz() (unset STUDYO_SIR_FD CARTESIA_API_KEY; "$@") 4<&-
M="$(cd "$(sir_fdsiz dirname "${BASH_SOURCE[0]}")" && pwd)"
B="$M/bin"
yol() { sir_fdsiz python3 -B "$B/oyun.py" yol "$@"; }
paketle() { MOTOR_ISLER="$ISLER" "$M/masaustu/paketle.sh" "$@"; }
# Transkript betiği (kelime zamanları): GTA6_TRANSKRIPT ortam değişkeni ya da ayar.json > transkript.betik.
# Arayüz: python <betik> <ses|video> --out <dizin> --dil <kod>  ->  <dizin>/<ad>.json (kelime zamanlı), .srt, .txt
WHISPER="${GTA6_TRANSKRIPT:-$(sir_fdsiz python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("transkript",{}).get("betik",""))' "$M/ayar.json" 2>/dev/null || true)}"
[ -z "$WHISPER" ] || case "$WHISPER" in /*) ;; *) WHISPER="$M/$WHISPER" ;; esac
komut="${1:-yardim}"; shift || true
case "$komut" in
  sik|zaman|kare|kur|taslak|ses-yeniden|kontrol|izin|muzik-gecici|paket|sunucu)
    ISLER="$(yol isler)" ;;
  arayuz|masaustu)
    # Node ve open çalışma dizinini değiştirebilir; verilen kökleri çağıranın dizinine bağla.
    for ad in MOTOR_DEPO MOTOR_ISLER MOTOR_KUYRUK MOTOR_INCELEME MOTOR_KESIF MOTOR_ISLENEN MOTOR_IZIN MOTOR_MARKA; do
      deger="${!ad-}"
      case "$deger" in ""|/*) ;; *) export "$ad=$PWD/$deger" ;; esac
    done
    if [ -n "${MOTOR_DEPO:-}" ]; then ISLER="$(yol isler "--depo=$MOTOR_DEPO")"
    else ISLER="$(yol isler)"; fi ;;
esac

[ -n "$WHISPER" ] || WHISPER="$B/transkript.py"   # paketle gelen varsayılan (faster-whisper)

transkript() {  # <ses/video> <çıkış dizini> <dil>
  local kaynak="$1" cikti="$2" dil="$3"
  shift 3
  [ -f "$WHISPER" ] || { echo "Transkript betiği yok: $WHISPER (GTA6_TRANSKRIPT ya da ayar.json > transkript.betik)" >&2; exit 1; }
  local ek=()
  if command -v nvidia-smi >/dev/null 2>&1 && [ "$(uname -s)" = Linux ]; then
    ek=(--with 'nvidia-cublas-cu12>=12.8' --with 'nvidia-cudnn-cu12>=9')   # GPU varsa CUDA kütüphaneleri
  fi
  uv run --python "${GTA6_WHISPER_PYTHON:-3.12}" --with faster-whisper --with numpy ${ek[@]+"${ek[@]}"} \
    python "$WHISPER" "$kaynak" "$@" --out "$cikti" --dil "$dil"
}

transkript_coklu() {
  local cikti="$1" dil="$2" kaynak durum=0
  shift 2
  if [ "$#" -eq 0 ]; then
    echo "Kullanım: transkript-coklu <çıkış dizini> <dil> <ses|video> ..." >&2
    return 1
  fi
  if [ "$WHISPER" -ef "$B/transkript.py" ]; then
    kaynak="$1"
    shift
    transkript "$kaynak" "$cikti" "$dil" "$@"
  else
    for kaynak in "$@"; do
      transkript "$kaynak" "$cikti" "$dil" || durum=$?
    done
    return "$durum"
  fi
}

zaman() {  # <iş> : anlatım -> zaman/anlatim.json (kelime zamanları)
  local J="$ISLER/$1"
  local kelimeler="$J/ses/anlatim/ham.kelimeler.json" esleme="$J/ses/anlatim.esleme.json"
  mkdir -p "$J/zaman"
  if [ -f "$kelimeler" ] && [ -f "$esleme" ] &&
     { [ "${GTA6_KELIME_ZAMANI:-}" = 1 ] ||
       [ "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("seslendir",{}).get("cartesia",{}).get("kelime_zamani") is True)' "$M/ayar.json" 2>/dev/null || true)" = True ]; } &&
     python3 "$B/kelime_esle.py" "$kelimeler" "$esleme" "$J/ses/anlatim/ham.mp3" "$J/zaman/anlatim.json" "$J/ses/anlatim.wav"; then
    echo "zaman: cartesia kelime zamanları" >&2
    return 0
  fi
  transkript "$J/ses/anlatim.wav" "$J/zaman" en
}

case "$komut" in
  tara)      "$B/tara.py" "$@" ;;                                  # yeni keşifler -> kuyruk/TARAMA-*.md
  dogrula)   "$B/dogrula.py" "$@" ;;                               # 2 bağımsız kaynak kuralı -> kuyruk/ONAY.md
  onayla)    "$B/dogrula.py" --onayla "$1" ;;                      # İNSAN KAPISI 1
  topla)     "$B/topla.py" "$1" --aday "${2:-$1}" ;;               # <iş adı> [aday_id]: indir, künye, döküm, kareler
  seslendir) "$B/tts_cartesia.py" "$@" ;;                          # Cartesia TTS: <iş> [--voice id] | voices | say "<metin>"
  sik)       ek=()
             if [ "${GTA6_KELIME_ZAMANI:-}" = 1 ] ||
                [ "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("seslendir",{}).get("cartesia",{}).get("kelime_zamani") is True)' "$M/ayar.json" 2>/dev/null || true)" = True ]; then
               ek=(--esleme "$ISLER/$1/ses/anlatim.esleme.json")
             fi
             "$B/sesi_sik.py" "$ISLER/$1/ses/anlatim/ham.mp3" "$ISLER/$1/ses/anlatim.wav" \
               --metin "$ISLER/$1/metin.txt" --hedef-wps "${2:-3.5}" ${ek[@]+"${ek[@]}"} ;;   # TTS -> hızlı tempo
  zaman)     zaman "$1" ;;
  transkript) transkript "$1" "$2" "${3:-en}" ;;                    # <ses|video> <çıkış dizini> [dil]
  transkript-coklu) transkript_coklu "$1" "$2" "${@:3}" ;;
  kare)      cd "$ISLER/$1" && "$M/montaj/kur.py" cekimler.json --kare "$2" ;;   # kadraj denemesi PNG
  kur)       cd "$ISLER/$1" && "$M/montaj/kur.py" cekimler.json
             for k in "$ISLER/$1"/kanca/*/; do [ -f "$k/cekimler.json" ] && (cd "$k" && "$M/montaj/kur.py" cekimler.json); done; true ;;
  taslak)    cd "$ISLER/$1" && "$M/montaj/kur.py" cekimler.json --taslak ;;
  ses-yeniden) cd "$ISLER/$1" && "$M/montaj/kur.py" cekimler.json --yalniz-ses ;;
  kontrol)   set +e; "$B/kontrol.py" "$ISLER/$1"; st=$?
             for k in "$ISLER/$1"/kanca/*/; do [ -f "$k/cekimler.json" ] && "$B/kontrol.py" "$k" >/dev/null; done
             exit $st ;;   # ana videoda düşen madde varsa 1 döner; bitir paketi üretmez
  izin)      "$B/izin.py" mesaj "$ISLER/$1" ;;                    # izin isteme metinleri (GÖNDERMEZ)
  muzik)  "$B/muzik.py" "$@" ;;
  muzik-gecici) "$B/gecici_muzik.py" "$ISLER/$1" "${@:2}" ;;                 # geçici müzik (ses/muzik.json gecici:true)
  paket)     is="$1"; shift; "$B/paket.py" "$ISLER/$is" "$@" ;;    # -> inceleme/<tarih>-<iş>/ (YÜKLEMEZ)
  bitir)     "$0" kur "$1" && "$0" kontrol "$1" && "$0" paket "$1" ;;   # kur + kontrol + paket tek seferde
  sunucu)    # Sunucu kipi tek komut: isler/<iş>/sunucu/sunucu.mp4 (Shorts Studio çıktısı) -> kelime zamanları -> kur + kontrol (+ paket)
             J="$ISLER/$1"; dil="${2:-en}"
             [ -f "$J/sunucu/sunucu.mp4" ] || { echo "yok: $J/sunucu/sunucu.mp4"; exit 1; }
             mkdir -p "$J/zaman"
             transkript "$J/sunucu/sunucu.mp4" "$J/zaman" "$dil" >/dev/null
             for e in json srt txt; do   # whisper bağın hedef adını kullanabilir: en yeni çıktıyı al
               f=$(ls -t "$J/zaman"/*."$e" 2>/dev/null | grep -v "/anlatim\.$e$" | head -1)
               [ -n "$f" ] && mv -f "$f" "$J/zaman/anlatim.$e"; done
             "$0" kur "$1"
             if [ -f "$J/paket.json" ]; then "$0" kontrol "$1" && "$0" paket "$1"; else "$0" kontrol "$1"; fi ;;
  arayuz)    [ -e "$ISLER/.arayuz.kilitli" ] && { echo "arayuz kilitli: $ISLER/.arayuz.kilitli dosyasını incele, sil, sonra aç" >&2; exit 1; }
             if [ -f "$ISLER/.arayuz.kilit" ]; then   # çalışan sunucunun bütünlük kapısı altında ikinci sunucu açma
               kp=$(sir_fdsiz tr -dc '0-9' < "$ISLER/.arayuz.kilit" 2>/dev/null)
               [ -n "$kp" ] && kill -0 "$kp" 2>/dev/null && { echo "arayuz zaten açık (pid $kp)" >&2; exit 1; }
             fi
             cd "$M/arayuz"
             exec node src/basla.mjs "$@" ;;   # fd 4, npm'in çocuk sürecinden geçmeden Node'a ulaşır
  masaustu)  [ -e "$ISLER/.arayuz.kilitli" ] && { echo "arayuz kilitli: $ISLER/.arayuz.kilitli dosyasını incele, sil, sonra aç" >&2; exit 1; }
             APP="$(paketle --uygulama-yolu)"
             kp=""; acik=0
             if [ -f "$ISLER/.arayuz.kilit" ]; then   # sunucu açıksa derleme yapma (bütünlük kapısı); var olan uygulama açılır
               kp=$(tr -dc '0-9' < "$ISLER/.arayuz.kilit" 2>/dev/null || true)
               [ -n "$kp" ] && kill -0 "$kp" 2>/dev/null && acik=1
             fi
             if [ "$acik" = 1 ]; then
               [ -d "$APP" ] || { echo "arayuz açık (pid $kp); önce kapat" >&2; exit 1; }
               echo "arayuz açık (pid $kp); derleme atlandı" >&2
             else
               paketle --guncel-mi || paketle || exit 1
             fi
             ek=()
             while IFS= read -r ad; do
               case "$ad" in ARAYUZ_*|MOTOR_*|UV_OFFLINE|STUDYO_SUNUCU) ek+=(--env "$ad=${!ad}") ;; esac
             done < <(compgen -e)
             exec open ${ek[@]+"${ek[@]}"} "$APP" ;;   # yerli macOS uygulaması (Shorts Stüdyo); sunucuyu kendisi başlatır
  kimlik)    "$B/oyun.py" kimlik "$@" ;;                            # oyun slug'ı / kuyruk dizini / aday kimliği (tek JSON satırı)
  oto)       exec "$M/zamanlayici/calistir.sh" "$@" ;;             # tara+dogrula; GTA6_AJAN/GTA6_OTO_KOMUT varsa ajanla üretim (taslak)
  durum)     KUYRUK="$(yol kuyruk)"; INCELEME="$(yol inceleme)"
             echo "== onay kuyruğu"; sed -n '1,40p' "$KUYRUK/ONAY.md" 2>/dev/null || echo "(yok)"
             echo "== inceleme"; ls -1 "$INCELEME" 2>/dev/null ;;
  *) sed -n '/## Komutlar/,/## İnsan kapıları/p' "$M/docs/REFERANS.md" 2>/dev/null || echo "kullanım: motor.sh tara|dogrula|onayla|topla|sik|zaman|kare|kur|kontrol|izin|muzik-gecici|paket|bitir|sunucu|arayuz|masaustu|kimlik|oto|durum" ;;
esac
