# 03 — Güncel durum

Son güncelleme: **2026-12-03**. `main` = GitHub `berkaygumusay/shorts-studyo` (özel). Plan 3 birleştirmesi `6ae3753`.

## Kanal ve yayın durumu

- [Vice City Portal](https://youtube.com/shorts/bVzoNQMsoYc), [Saw / Hyde Island](https://youtube.com/shorts/r4V-ZUpcfKY) ve [Capri / Pentagram](https://youtube.com/shorts/lw1VsgfmHY8) 30 Kasım’dan beri YouTube’da **Herkese Açık**. Üçünün görünürlüğü 1 Aralık’ta Studio’da doğrulandı.
- Aynı üç video 1 Aralık’ta TikTok’ta **Herkes** görünürlüğüyle yayımlandı. [Kanal notunda](04-kanal.md#tiktok-studio) gönderi bağlantıları, müzikler ve doğrulanan web yayın akışı yer alıyor.
- Beş tek seferlik Codex denetimi tamamlandı. [2 Aralık son ölçümünde](gunluk.md#2026-12-02--eel-son-youtube-shorts-ve-tiktok-denetimi) YouTube Shorts içerik listesinde 970, TikTok Studio’da 250 görüntüleme vardı. Capri iki platformda da erişimde önde. YouTube toplam abone ve üç TikTok gönderisinden gelen takipçi sayısı 0.

## Çalışıyor (testlerle doğrulandı)

- Tüm akış: oyun → tür → konu → metin onayı → üretim → paket. Gerçek Claude ajanı (sahte kip kaldırıldı).
- Shorts Stüdyo arayüzü (Plan 3): ana sayfa, oyun/tür/konu, metin stüdyosu, üretim, bitmiş video (oynatıcı,
  yayın paketi, kontrol, çekimler, kareler), galeri + karşılaştırma, kitaplık (stil, marka seti, müzik),
  yapılacaklar, kuyruk, ayarlar + bakım, ⌘K.
- Hız: render çekim önbelleği (değişmeyen yeniden render ~4 sn), taslak önizleme, hızlı `topla`.
- Kalite: altyazı stil hazır ayarları, kelime vurgusu, döngü kapanışı, kare analizi (siyah/donuk/bulanık/HUD),
  kurgu kalıpları (27 birleşim, tekrarı azaltır), yerel müzik/SFX kitaplığı (lisans kaydı), özgünlük ölçümü.
- Özellikler: yayın paketi (başlık, kapak adayları, SRT), müzik değiştirme, tek çekim yeniden üretme,
  kanca varyantları (ücretli, ayrı onaylı), otomatik SFX, kaynak saklama + bakım temizliği.
- Testler (2026-11-27, yeni klasörde): TS 1042, Python 444, Swift 747; GitHub Actions başarılı.

- BID bölümlerinde onaylı ses, zamanlama, müzik, OCR, paket ve Gizli YouTube yüklemesi sunucu testlerinde sahte bağımlılıklarla doğrulandı. Katman OCR'ı, ret karesi ve mevcut sesle tek düzeltme odaklı testlerden geçti. Gerçek BID/PA kabulü yerel Chromium sunucusunun `listen EPERM` hatası nedeniyle doğrulanmayı bekliyor.

## Henüz denenmedi (önce bunlar)

1. **Gerçek uçtan uca video:** tamam. 27 Kasım'da üç video bitti ve paketlendi (Vice City portalı, Saw/Hyde Island, Capri/Pentagram); ses (`f25bdf2`) ve geçen sürüm (`9149619`) düzeltmeleri gerçek işlerde çalıştı.
2. **Kenar "X" düzeltmesi** (`e8b33d9`) canlıda henüz görülmedi: bir sonraki hata → Sürdür → bitti işinde kontrol et.
3. **Arayüz gözle:** yeni arayüz kullanıcı tarafından tam gezilmedi; ajan ekran görüntüsü alamıyor (izin yok).
4. B4 özellikleri (müzik değiştir, varyant, tek çekim) gerçek işte denenmedi.
5. Cartesia kelime zamanı: tek ücretli denemede iyi çıktı ama **kapalı** (kullanıcı kararı).

## Açık öneriler / küçük işler

- Eskiyen kanca varyantını kayıtlı sesle ücretsiz yenileme ucu (`POST /api/is/:ad/varyant/:kimlik/yenile`) — onay bekliyor.
- `isler/bigfoot` kaynak bağlantıları kırık (eski Desktop yolu); yeniden render gerekmedikçe dokunma (kullanıcı kararı).

## Bilinen ortam durumu

- Disk sık doluyor (~12 GB boş). `~/.cache/uv` 27 Kasım'da kendiliğinden boşaldı ve yeniden indirildi.
- Masaüstü başlatıcısı yeni yolu (`~/Developer/Easter Egg Lab`) kullanıyor.
- Eski yol `~/Developer/gta6-easteregg-shorts` bir kısayol. `~/Developer/gta6-easteregg-shorts-yedek-2026-11-25` kimin
  oluşturduğu bilinmeyen bir yedek; dokunulmadı.
