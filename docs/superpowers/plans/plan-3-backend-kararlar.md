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
- Ruling: kurgu kuralları (çekim ≤ 4, seri, %55, ≥ 2 kaynak, bant genişliği, kaynak sonu, koordinat, müzik ofseti, birleştirme ≤ 3 kelime) cekimleriKur'da ret, kontrol.py aynen kalır — tam render ve ajan turu boşa gitmez; kontrol.py hâlâ son söz.
- Ruling: metin onayında ilk cümle kuralı ve 190 kelime sınırı (422) — ücretli sesten önce; kanca.ts bin/oyun.py ile parite testli.
- Ruling: bin/kontrol.py'de YALNIZ rapor hücresi yazımı değişti (tek satır, `|`→`¦`); ölçüm, karar, çıkış kodu aynı (tests/test_kontrol_oyun.py parite testi; altın beklentiler değişmedi).
- Ruling: hiz<1 çekimin donan sonu düzeltildi (`-t` girdi seçeneği) — bigfoot'ta yalnız son çekimin son 15 karesi değişti (PSNR ile doğrulandı); diğer kareler aynı.
- Ruling: topla ağ/bilinmeyen hatada çıkış 3 (iş `hata`, sürdürülebilir); kalıcı (private/removed…) hata görüntü yetersiz.
- Ruling: öksüz seslendir açılışta öldürülmez, en çok 200 sn beklenir (sıranın ilk işi) — ödenmiş sesi korur.
- Ruling: GTA takma adlarına yalnız 4 sabit yazım eklenir (Grand Theft Auto VI/6, GTA VI/6).
- Bulgu: ilk tam test koşusundaki tek düşüş motor.test iptal testiydi (pid dosyası boş okunup süreç sızdı, pid 26813, 2 sa yaşadı; öldürüldü). afterEach grup öldürme + sahte betiklerin kendiliğinden çıkışı eklendi.
- Ertelenen (B2+): flas `guc` en büyük değerle çarpılıyor; altyazi_parcala son parça bas>son olabiliyor; kontrol.py ayar.json kurgu eşiklerini okumuyor (kural değişikliği gerektirmez, bilgi); `kaynak_pay_azami` vb. ölü ayar; motor.sh paket --tarih geçmiyor.

## B1 düzeltme turu (ana oturum denetimi)
- Geri alındı: GTA takma adlarına ad/kısa ad yazımı eklemek (bin/oyun.py, kanca.ts) — kontrol.py kanca kuralını gevşetiyordu. **Kullanıcıya öneri:** `oyun.ad` "Grand Theft Auto VI" yazılan GTA işinde ilk cümlede tam bu yazım bugün kuralı geçmez; kabul edilsin mi? (Kabul edilirse yalnız sabit 4 yazım: Grand Theft Auto VI/6, GTA VI/6.)
- Ruling: motor komut süre sınırı boşta kalma süresine göre (çıktı geldikçe uzar) + geniş mutlak tavan; topla dökümü/kareleri yeniden kullanır.
- Ruling: ön kapı retleri ayrı bütçe (`on_kapi_turu` ≤ 3), kontrol turu yemez; kontrol.py/kur.py karşılığı olmayan denetimler uyarı; z<1 kırpılır; kelime sınırı = hedef_wps × 59.
- Ruling: kurgu_bak hatası eskisi gibi iş `hata` (sessiz paketleme yok).
- Ruling: motor süreç kaydını süreç başına ayırmak (küçük madde) yapılmadı — kayıtlı motor komutları tek sırada birer birer koşar, kimlik/onayla kayıt dışı; çakışma yolu yok.
- Kod yazımı bu turdan itibaren Codex (gpt-6.2-sol, high); denetim Opus.
