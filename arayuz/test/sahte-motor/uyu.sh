#!/usr/bin/env bash
# iptal testi için: pid'ini $1 dosyasına yazar, 30 sn uyur
[ -z "${1:-}" ] || echo $$ > "$1"
sleep 30
