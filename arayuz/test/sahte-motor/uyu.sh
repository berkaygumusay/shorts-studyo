#!/usr/bin/env bash
# iptal testi için: pid'ini $1 dosyasına yazar, en çok 30 sn uyur; üst süreç (vitest) ölürse (ppid 1) kendiliğinden çıkar
[ -z "${1:-}" ] || echo $$ > "$1"
for _ in $(seq 30); do
  sleep 1 &
  wait $! || exit 0
  [ "$(ps -o ppid= -p $$ | tr -d ' ')" != 1 ] || exit 0
done
