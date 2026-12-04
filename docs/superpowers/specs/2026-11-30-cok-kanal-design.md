# Çok kanallı Stüdyo: Before It Drops ve Plak Arkası — tasarım

Tarih: 2026-11-30. Kararlar kullanıcıyla konuşularak alındı; "ana oturum kararı" diye işaretlenenler kullanıcı düzeltebilir.

## Amaç
Shorts Stüdyo tek kanallı (Easter Egg Lab) bir sistemden, birden çok dikey video hesabına üretim yapan bir sisteme geçer. Uygulamanın üst çubuğunda hesaplar arasında geçiş yapılır.

## Kanallar
| Kanal | Konu | Üretim türü | Dil | Yayın yeri |
|---|---|---|---|---|
| Easter Egg Lab (`@easteregg_lab`) | oyunlardaki easter egg'ler | kesit (YouTube klipleri) | İngilizce | YouTube Shorts |
| Before It Drops (yeni) | yaklaşan büyük etkinliklerin yarattığı ilgi | animasyon (lemo-opuscar) | İngilizce; Türkçe isteğe bağlı | YouTube Shorts + Instagram |
| Plak Arkası (`@plak.arkasi`) | şarkıların hikâyesi | animasyon (lemo-opuscar) | Türkçe | Instagram |

## Kanal yapısı
- Her kanalın çalışma klasörü `kanallar/<kanal>/`. İçinde `kanal.json` (ad, @kullanıcı adı, platformlar, dil, üretim türü, marka, stil), işler, paketler ve marka dosyaları var. İşler ve paketler git'e girmez.
- Easter Egg Lab'in `marka/`, `isler/`, `inceleme/` ve diğer kanal verileri `kanallar/easter-egg-lab/` altına taşınır. `ayar.json` kökte kalır ve ayrı bir adımda bölünür. `arsiv/` kökte kalır.
- Sunucu her istekte kanalı bilir. Uygulamanın üst çubuğunda hesap değiştirici olur; kanal adı ve logosu yalnız `kanal.json`'dan okunur.
- İki üretim türü:
  - **Kesit:** bugünkü motor (`motor.sh`, `bin/`, `montaj/`).
  - **Animasyon:** lemo-opuscar (MIT) ve SliverStudio araçlarından kurulan yeni hat. Taşınan araçlar: seslendirme, metin, okuma, kaynak, hareket, vuruş ve ses kontrolleri ile `build.sh`. Motor `.venv` ve `node_modules` olmadan kopyalanır.

## Before It Drops
- **Etkinlik sınıfları:** Film ve Dizi, Oyun, Spor, Müzik ve Konser, Siyaset, Teknoloji. Her sınıfın kendi takvim kaynakları, anlatım kalıbı ve kuralları var. Siyaset ayrıca taraf tutmayan dil ve sıkı kaynak kontrolünden geçer.
- **İlk açılan sınıf:** Film ve Dizi. Diğerleri uygulamada "yakında" diye kilitli görünür (ana oturum kararı).
- **Program adları** (girişte kancanın üstünde yaklaşık 1 sn görünür, sonra küçülüp köşeye çekilir; kancayı geciktirmez):

  | Sınıf | Program adı |
  |---|---|
  | Film ve Dizi | Before the Premiere |
  | Spor | Before Kickoff |
  | Oyun | Before Launch |
  | Müzik ve Konser | Before Showtime |
  | Siyaset | Before the Vote |
  | Teknoloji | Before the Keynote |

- **Akış:**
  1. Sınıfı seç.
  2. "Öner"e tıkla (yaklaşan etkinlikler, tarihleriyle) ya da etkinliğin adını yaz.
  3. Kapsam için 1–2 soruyu yanıtla.
  4. Seri planını onayla: sıra, önerilen yayın tarihleri, iki kaynakla doğrulanamayanların işareti.
  5. Her video için ajan 3 stil önerir, her biri bir örnek kareyle; kullanıcı birini seçer (insan kapısı).
  6. Metni onayla (insan kapısı). Bu onay, o videonun Cartesia seslendirme ücretini de onaylar; tahmini tutar ekranda görünür.
  7. Video üretilir: anlatım ve yerel kitaplıktan lisanslı müzik.
- **Film ve Dizi anlatım kalıbı:** her videoda bir karakter. Videoda karakterin geçmişi ve daha önceki filmlerde başına gelenler anlatılır. Her bilgi en az iki bağımsız kaynakla doğrulanır.
- **Çizim:** karakterler filmdeki görünüme mümkün olduğunca benzer çizilir: kostüm, renkler, semboller, eşyalar ve stilin izin verdiği ölçüde yüz (kullanıcı kararı).
  - Ajan resmî görselleri çizim için inceleyebilir, ama hiçbir görsel kareye konmaz; her kare kodla çizilir (ana oturum kararı).
  - Benzerlik ve telif riski yayın sorumluluğuyla birlikte kullanıcıdadır.
- **Türkçe:** uygulamada dil seçeneği olur. Türkçe videolar ileride açılacak ayrı bir Türkçe kanala gider; o kanal açılana kadar yalnız paket olarak çıkar.
- **Yayın:**
  - YouTube'a yalnız açık istek üzerine, **Gizli** olarak yüklenir (mevcut beceri).
  - Instagram için paket hazırlanır: video, kapak, açıklama, hashtag. Paylaşma tuşuna kullanıcı basar.
- **Süre:** ≤ 60 sn, 1080×1920 (5 Ara 2026 kullanıcı kararı; önce 59 sn).
- **Marka:** logo ve kapak Easter Egg Lab'deki gibi Codex görsel üretimiyle yapılır, kullanıcı seçer (ana oturum kararı).

## Plak Arkası
- Birebir taşınır; kuralları değişmez:
  - Türkçe anlatım, Instagram;
  - şarkının gerçek vuruş haritasına göre zamanlama;
  - videoda müzik yok, şarkı sözü yazılmaz;
  - G1–G15 kuralları.
- Hazır bölümler (Hotel California, Bohemian Rhapsody, Stairway to Heaven), yarım işler ve marka dosyaları taşınır.
- `~/Desktop/SliverStudio` salt okunur yedek olarak kalır. Yeni bölümler yalnız Stüdyo'dan üretilir.

## Beyin
- Ortak beyin sistemi anlatır, kanal beyni kanalı anlatır. Her bilgi tek bir yerde durur.
- Ortak dosyalar: `beyin/README.md`, `01-proje`, `02-sistem`, `03-durum`, `05-tasarim-dili`, `06-calisma-bicimi`, `07-kararlar`.
- Günlük tek dosyadır (`gunluk.md`); her giriş `[ortak]`, `[EEL]`, `[BID]` ya da `[PA]` etiketi taşır.
- Üretim hatları: `beyin/hatlar/kesit.md` ve `beyin/hatlar/animasyon.md`.
- Kanal beyinleri:
  - Her kanal: `beyin/kanallar/<kanal>/kanal.md`, `durum.md`, `kararlar.md`.
  - Ek dosyalar: Before It Drops'ta `siniflar.md`, Plak Arkası'nda `uretim-kilavuzu.md` (SliverStudio kılavuzu ve öğrenilenler).
  - Bugünkü `04-kanal.md`, `kanallar/easter-egg-lab/kanal.md` olur.
- `AGENTS.md`: "Önce `beyin/README.md`, sonra çalıştığın kanalın `beyin/kanallar/<kanal>/` klasörü."

## Sıra
1. **1. aşama: ilk Doomsday videoları.** Yan oturumda, Stüdyo dışında elle ve hızlı üretilir.
   - Hazırlık hemen başlar: klasör, araçlar, ilk karakter listesi.
   - Video üretimi haftalık kullanım sıfırlandıktan sonra (2 Aralık 13:00) başlar.
   - Doomsday'in çıkışı 18 Aralık 2026 (birden çok kaynakta; değişebilir).
2. **2. aşama: çok kanallı Stüdyo.** Çalışan backend ve frontend oturumlarının ilk aşamaları birleştikten sonra:
   - klasör taşıma ve beyin bölünmesi,
   - `kanal.json` ve sunucunun kanal bilmesi,
   - hesap değiştirici,
   - animasyon hattının Stüdyo'ya bağlanması,
   - Before It Drops akış ekranları,
   - Plak Arkası taşıması.

## Hedef dışı
- Instagram'a otomatik paylaşım.
- Film ve Dizi dışındaki sınıfların içeriği (yalnız yapı kurulur).
- Türkçe kanalın açılması.

## Kesin kurallar (değişmez)
- İki insan kapısı korunur; Before It Drops'a stil seçimi eklenir.
- `bin/kontrol.py` gevşetilmez.
- Yalnız doğrulanmış bilgi yazılır.
- Sırlar Anahtar Zinciri'nde tutulur.
- Testler ağa çıkmaz, ücretli çağrı yapmaz ve pencere açmaz.

## Sıralama değişti (2 Ara, ana oturum kararı)
- İlk dilimde Easter Egg Lab verisi eski köklerde kaldı. `kanal.json > kesit.kokler` önce bu kökleri gösterdi ve taşıma ayrı, geri alınabilir bir adım olarak planlandı.
- 4 Ara, EEL-T: kod tamamlandı, veri taşıması bekliyor. Varsayılan kökler artık kanal klasöründedir. Gerçek veri taşıması `bin/eel_tasi.py` ile ayrı bir adımda yapılır.
- Önce Before It Drops akışı; Plak Arkası'nın Stüdyo akışı sonraki adım.
- "Öner" ve araştırma ajanlarına yalnız okuma web izni (kullanıcı kararı); öteki ajan adımları internetsiz.
