# Plan 3 backend — kararlar

Sözleşme: `docs/api-v3.md`. Spec: `../specs/2026-11-25-plan-3-superapp.md`. Dal `plan-3-backend`, taban `e0e0d6b`.

## B1
- Ruling: sözleşme ve örnek JSON'ları yönetici yazdı (belge, kod değil); kodu Sonnet yazar, Opus denetler — frontend bekliyordu.
- Ruling: v3'te yalnız GET/POST (silme `…/sil` POST'u) — mevcut X-Arayuz/kilit katmanı aynen geçerli kalır.
- Ruling: bugünkü sıralı kümeler (asama, durum, adım, olay.tur) kapalı — Swift istemcisi bilinmeyen değeri çözemez; yeni bilgi isteğe bağlı alanla gelir.
- Ruling: müzik içe alma yol kabul etmez, yalnız `gelen_dizin` içindeki çıplak dosya adı — sunucuya keyfi yol okutulmaz.
- Ruling: ücretli v3 uçları `ucretli_onay: true` ister; kanca varyantında kullanıcının gönderdiği metnin kendisi onaydır.
- Ruling: `yetenekler.ozellikler` yalnız o commit'te çalışan özellikleri taşır.
- Açık (B4): iş bitince kaynaklar silinir; varyant/tek çekim yeniden üretme için kesit arşivi gerekir. Disk etkisi ölçülüp karar verilecek.
