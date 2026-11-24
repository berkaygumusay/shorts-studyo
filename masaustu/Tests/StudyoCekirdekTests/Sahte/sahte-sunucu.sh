#!/bin/bash
# Sahte sunucu (testler için; gerçek Node yok). Kullanım: sahte-sunucu.sh <kip> [işaret-dosyası]
# kip: hazir | temiz | inatci | erken | sessiz | gec
ISARET="${2:-}"
BELIRTEC=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
baslik() {
  echo "> arayuz@0.0.0 basla"
  echo "> sahte"
  echo "açılış: 0 iş, 0 keşif yarıda işaretlendi; okunamayan kayıt: 0"
}
bekle() { while :; do sleep 60 & wait $!; done; }
case "${1:-hazir}" in
  hazir)  baslik; echo "http://127.0.0.1:4317/?b=$BELIRTEC"; echo "stderr satiri" >&2; bekle ;;
  temiz)  trap 'echo kapandi > "$ISARET"; exit 0' TERM; baslik; echo "http://127.0.0.1:4317/?b=$BELIRTEC"; bekle ;;
  inatci) trap '' INT TERM; baslik; echo "http://127.0.0.1:4317/?b=$BELIRTEC"; bekle ;;
  erken)  i=1; while [ "$i" -le 60 ]; do echo "hata satiri $i" >&2; i=$((i+1)); done; exit 1 ;;
  sessiz) baslik; bekle ;;
  # INT/TERM'i yok sayar ve belirteci GEÇ yazar (açılış sınırından sonra).
  gec)    trap '' INT TERM; sleep 2; echo "http://127.0.0.1:4317/?b=$BELIRTEC"; sleep 30 ;;
  *) exit 64 ;;
esac
