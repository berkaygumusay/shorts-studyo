#!/bin/bash
# Aynı süreç grubunda bir `sleep` torunu bırakan sahte sunucu. Kullanım: torun-tutan-sunucu.sh <torun-pid-dosyası>
sleep 300 &
echo $! > "$1"
echo "http://127.0.0.1:4317/?b=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
while :; do sleep 60 & wait $!; done
