#!/usr/bin/env bash
# iptal testi için: SIGTERM'i yok sayar (yalnız SIGKILL öldürür); pid'ini $1 dosyasına yazar.
# Sızıntı güvencesi: üst süreç ölürse (ppid 1) ya da ~30 sn sonra kendiliğinden çıkar (TERM'i yine yok sayar).
trap '' TERM
[ -z "${1:-}" ] || echo $$ > "$1"
for _ in $(seq 30); do
  sleep 1
  [ "$(ps -o ppid= -p $$ | tr -d ' ')" != 1 ] || exit 0
done
