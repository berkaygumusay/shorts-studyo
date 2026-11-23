#!/bin/bash
# Shorts Stüdyo sunucu bekçisi (bash 3.2 uyumlu; `wait -n` yok).
#   sunucu-bekcisi.sh <komut> [arg…]
# Uygulama bekçiyi kendi süreç grubunun lideri olarak başlatır ve bekçinin stdin'ine bağlı boruyu tutar.
# - Komut arka planda, stdin'i /dev/null olarak çalışır (ve bu borunun tanımlayıcısını miras almaz).
# - Bir izleyici bekçinin stdin'ini okur; EOF (uygulama öldü ya da boruyu kapattı) → gruba SIGTERM.
# - Komut kendiliğinden biterse izleyici temizlenir ve bekçi komutun çıkış koduyla çıkar.
# Arka plan işlerinde SIGINT kalıtımla yok sayılır; sözleşme ve sahte betikler SIGTERM'e dayanır
# (gerçek Node açılışta sinyal düzenlerini sıfırlar ve SIGINT'i de işler).
[ "$#" -ge 1 ] || { echo "kullanım: sunucu-bekcisi.sh <komut> [arg…]" >&2; exit 2; }

exec 3<&0
"$@" </dev/null 3<&- &
cocuk=$!

# Bekçi ölmez: sinyal gelince çocuk bitene dek beklemeyi sürdürür. Sinyal çocuğa İLETİLMEZ: grup sinyali ona zaten
# ulaşır; ikinci bir TERM gerçek sunucuyu (npm/tsx zinciri dahil) kapanışın ortasında öldürürdü.
trap ':' TERM
trap ':' INT

(
  # Engelleyen okuma (bash 3.2'de `read -t` zaman aşımı ile EOF'u ayırt edemez): veri gelirse yut, EOF'ta çık.
  while read -r _ <&3; do :; done
  kill -TERM -- "-$$" 2>/dev/null
) &
izleyici=$!

while :; do
  wait "$cocuk"
  kod=$?
  # Sinyalle kesilen `wait` (>128) ve çocuk hâlâ canlıysa beklemeye devam.
  if [ "$kod" -gt 128 ] && kill -0 "$cocuk" 2>/dev/null; then continue; fi
  break
done

kill "$izleyici" 2>/dev/null
wait "$izleyici" 2>/dev/null
exit "$kod"
