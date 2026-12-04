#!/bin/bash
# Shorts Stüdyo sunucu bekçisi (bash 3.2 uyumlu; `wait -n` yok).
#   sunucu-bekcisi.sh <komut> [arg…]
# Uygulama bekçiyi kendi süreç grubunun lideri olarak başlatır ve bekçinin stdin'ine bağlı boruyu tutar.
# - Komut arka planda, stdin'i /dev/null olarak çalışır (ve bu borunun tanımlayıcısını miras almaz).
# - Bir izleyici bekçinin stdin'ini okur; EOF (uygulama öldü ya da boruyu kapattı) → gruba SIGTERM; komut (çocuk)
#   hâlâ yaşıyorsa STUDYO_BEKCI_KILL_SN (varsayılan 15) sn sonra gruba SIGKILL (takılan sunucu çöken uygulamadan
#   uzun yaşamaz); çocuk TERM'le gitmişse beklemeden biter.
#   Bu değişken uygulamanın çocuk ortamı izin listesinde YOKTUR; yalnız testler (doğrudan spawn ortamı) kısaltır.
# - Komut kendiliğinden biterse izleyici temizlenir ve bekçi komutun çıkış koduyla çıkar.
# Arka plan işlerinde SIGINT kalıtımla yok sayılır; sözleşme ve sahte betikler SIGTERM'e dayanır
# (gerçek Node açılışta sinyal düzenlerini sıfırlar ve SIGINT'i de işler).
[ "$#" -ge 1 ] || { echo "kullanım: sunucu-bekcisi.sh <komut> [arg…]" >&2; exit 2; }

exec 3<&0
# Sır aracısı varsa fd 4 ve STUDYO_SIR_FD çocuğa aynen geçer. Bekçi bunları kullanmaz.
"$@" </dev/null 3<&- &
cocuk=$!
exec 4>&-

# Bekçi ölmez: sinyal gelince çocuk bitene dek beklemeyi sürdürür. Sinyal çocuğa İLETİLMEZ: grup sinyali ona zaten
# ulaşır; ikinci bir TERM gerçek sunucuyu (node zinciri dahil) kapanışın ortasında öldürürdü.
trap ':' TERM
trap ':' INT

(
  unset STUDYO_SIR_FD
  # Engelleyen okuma (bash 3.2'de `read -t` zaman aşımı ile EOF'u ayırt edemez): veri gelirse yut, EOF'ta çık.
  while read -r _ <&3; do :; done
  # Grup TERM'i bu alt kabuğa da ulaşır: sinyali yakala ki bekleme döngüsü yaşasın.
  trap ':' TERM
  kill -TERM -- "-$$" 2>/dev/null
  # Çocuk gitmişse hemen biter (uzun uyuyan süreç bırakılmaz: 0,2 sn'lik dilimler; TERM'le kesilen dilim döngüyü bozmaz).
  limit="${STUDYO_BEKCI_KILL_SN:-15}"
  case "$limit" in ''|*[!0-9]*) limit=15 ;; esac
  limit=$((10#$limit))   # 08/09 sekizlik sayılmasın
  basla=$SECONDS
  # SECONDS tam saniye sayar (başlangıç saniyenin ortasında olabilir): fark `limit`e ulaştığında gerçek bekleme limit-1 sn kadar
  # olabilirdi; bu yüzden eşik limit+1 (bekleme hiçbir zaman limitten kısa olmaz).
  while kill -0 "$cocuk" 2>/dev/null; do
    if [ $((SECONDS - basla)) -ge $((limit + 1)) ]; then kill -KILL -- "-$$" 2>/dev/null; break; fi
    sleep 0.2
  done
) 4>&- &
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
