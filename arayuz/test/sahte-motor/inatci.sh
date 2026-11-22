#!/usr/bin/env bash
# iptal testi için: SIGTERM'i yok sayar (yalnız SIGKILL öldürür); pid'ini $1 dosyasına yazar
trap '' TERM
[ -z "${1:-}" ] || echo $$ > "$1"
while true; do sleep 1; done
