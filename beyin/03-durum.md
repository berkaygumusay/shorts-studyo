# 03 — Güncel durum

Son güncelleme: **2026-12-06**. `main` = GitHub `berkaygumusay/shorts-studyo` (özel). Plan 3 birleştirmesi `6ae3753`.

## Kanal ve yayın durumu

- Easter Egg Lab’ın Karkinos videosu 5 Aralık’ta [YouTube Shorts](https://www.youtube.com/shorts/JdODgelhZYU) ve [TikTok](https://www.tiktok.com/@easter_egg_lab/video/7715632996417621256) üzerinde herkese açıldı. Her iki video oturum açmadan oynatıldı.
- Easter Egg Lab’ın beşinci videosu Dört Atlı (7304) 6 Aralık’ta iki platformda herkese açık yayımlandı. Oynatma oturum açmadan doğrulandı. [YouTube Shorts](https://www.youtube.com/shorts/cYh1fnEvHdU) · [TikTok](https://www.tiktok.com/@easter_egg_lab/video/7715961604470279432)
- [Before It Drops](https://www.youtube.com/@beforeitdrops) kanalının marka kurulumu 5 Aralık’ta yayınlandı ve ziyaretçi görünümünde doğrulandı. Kanal kimliği `UCchMxF2ORudnXH7yboWWIlQ`. [Doctor Doom Short](https://www.youtube.com/shorts/cIFDJr67nUk) 5 Aralık’ta **Herkese Açık** oldu ve oturum açmadan oynatılarak doğrulandı.
- [Thor Short](https://www.youtube.com/shorts/yqrjEK7IhZQ) 5 Aralık’ta **Herkese açık** olarak YouTube Studio’da doğrulandı. Doctor Doom ve Thor açıklamalarından `Sources:` listeleri çıkarıldı.
- Before It Drops TikTok hesabında [Doctor Doom](https://www.tiktok.com/@before_it_drops_/video/7715790529295863048) ve [Thor](https://www.tiktok.com/@before_it_drops_/video/7715790673420504338) 5 Aralık’ta **Herkes** görünürlüğünde yayımlandı. İki gönderi oturum açmadan oynatılarak doğrulandı.
- Before It Drops’un TikTok logosu ve İngilizce bio’su 5 Aralık’ta kaydedildi. İlk ölçümde YouTube Shorts listesi Doctor Doom için 238, Thor için 16 görüntüleme gösterdi. TikTok Studio’da iki gönderi de 0 görüntülemedeydi. [TikTok profili](https://www.tiktok.com/@before_it_drops_) · [İlk performans karşılaştırması](gunluk.md#2026-12-05--bid-tiktok-profili-ve-ilk-video-performansı)
- Mister Fantastic 6 Aralık’ta YouTube ve TikTok’ta herkese açık yayımlandı. Doctor Doom ile Thor’un TikTok sayaçları yaklaşık 10,5 saat sonra 0 gösteriyordu. Her iki gönderi de ziyaretçilere oynuyordu ve web Studio kesin neden göstermedi. [YouTube](https://www.youtube.com/shorts/x_UxRzCZhFE) · [TikTok](https://www.tiktok.com/@before_it_drops_/video/7715951535871593735) · [İnceleme](gunluk.md#2026-12-06--bid-mister-fantastic-yayını-ve-tiktok-görüntüleme-incelemesi)
- Sam Wilson 6 Aralık’ta Before It Drops’ta herkese açık yayımlandı. TikTok yayını, giriş ve Studio sayfalarındaki `Access Denied` hatası nedeniyle bekliyor. [YouTube Shorts](https://www.youtube.com/shorts/G7IWQTP_1Fw)
- [Vice City Portal](https://youtube.com/shorts/bVzoNQMsoYc), [Saw / Hyde Island](https://youtube.com/shorts/r4V-ZUpcfKY) ve [Capri / Pentagram](https://youtube.com/shorts/lw1VsgfmHY8) 30 Kasım’dan beri YouTube’da **Herkese Açık**. Üçünün görünürlüğü 1 Aralık’ta Studio’da doğrulandı.
- Aynı üç video 1 Aralık’ta TikTok’ta **Herkes** görünürlüğüyle yayımlandı. [Kanal notunda](04-kanal.md#tiktok-studio) gönderi bağlantıları, müzikler ve doğrulanan web yayın akışı yer alıyor.
- 5 Aralık ölçümünde Easter Egg Lab’ın dört herkese açık videosu YouTube Shorts listesinde 2.269, TikTok Studio’da 388 görüntülemeye ulaştı. Karkinos YouTube’da 1.098 görüntüleme ve +1 aboneyle, Capri TikTok’ta 140 görüntüleme ve %7,7 tamamlanmayla öne çıktı. Toplam YouTube abonesi 2, TikTok takipçisi 0. [Performans analizi](gunluk.md#2026-12-05--eel-youtube-shorts-ve-tiktok-performans-analizi)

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

- BID bölümlerinde onaylı ses, zamanlama, müzik, yapım, karışım, paket ve Gizli YouTube yüklemesi sunucu testlerinde sahte bağımlılıklarla doğrulanıyor. 4 Aralık kullanıcı kararıyla animasyon OCR’ı kaldırıldı. Yayın öncesi ekran metnini kullanıcı videoyu izleyerek denetliyor. EEL kesit hattının kaba söz OCR'ı sürüyor.
- PA-4 çalışma ağacında Kapı 3’ten Instagram paketine kadar akış sunucu testlerinde sahte bağımlılıklarla doğrulandı. Gerçek FFmpeg araçları sentetik sesle denendi. PA bayrağı varsayılan olarak kapalı, gerçek Stüdyo render doğrulaması bekliyor. [PA-4 raporu](../.superpowers/codex/pa4-rapor.md)
- Sunucu tarafında YouTube, Claude ve Cartesia sır aracısı v1 kullanır. İmzalı uygulamayla geçiş ve gerçek Anahtar Zinciri denemesi henüz yapılmadı. [SIR-S raporu](../.superpowers/codex/sir-sunucu-rapor.md)

## Henüz denenmedi (önce bunlar)

1. **Gerçek uçtan uca video:** tamam. 27 Kasım'da üç video bitti ve paketlendi (Vice City portalı, Saw/Hyde Island, Capri/Pentagram); ses (`f25bdf2`) ve geçen sürüm (`9149619`) düzeltmeleri gerçek işlerde çalıştı.
2. **Kenar "X" düzeltmesi** (`e8b33d9`) canlıda henüz görülmedi: bir sonraki hata → Sürdür → bitti işinde kontrol et.
3. **Arayüz gözle:** yeni arayüz kullanıcı tarafından tam gezilmedi; ajan ekran görüntüsü alamıyor (izin yok).
4. B4 özellikleri (müzik değiştir, varyant, tek çekim) gerçek işte denenmedi.
5. Cartesia kelime zamanı: tek ücretli denemede iyi çıktı ama **kapalı** (kullanıcı kararı).

## Açık öneriler / küçük işler

- EEL veri yolları kanal altına alındı. Ana deponun verisi için taşıma öncesi `python3 bin/eel_tasi.py --kuru` incelemesi bekliyor. [EEL-T raporu](../.superpowers/codex/eel-tasi-rapor.md)
- Eskiyen kanca varyantını kayıtlı sesle ücretsiz yenileme ucu (`POST /api/is/:ad/varyant/:kimlik/yenile`) — onay bekliyor.
- Bigfoot işinin kaynak bağlantıları eski Desktop yolunu gösteriyor. Yeniden render gerekmedikçe dokunma (kullanıcı kararı).

## Bilinen ortam durumu

- Disk sık doluyor (~12 GB boş). `~/.cache/uv` 27 Kasım'da kendiliğinden boşaldı ve yeniden indirildi.
- Masaüstü başlatıcısı yeni yolu (`~/Developer/Easter Egg Lab`) kullanıyor.
- Eski yol `~/Developer/gta6-easteregg-shorts` bir kısayol. `~/Developer/gta6-easteregg-shorts-yedek-2026-11-25` kimin
  oluşturduğu bilinmeyen bir yedek; dokunulmadı.
