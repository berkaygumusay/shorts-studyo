# Günlük

En yeni en üstte. Her önemli işten sonra bir giriş ekle: tarih, ne yapıldı, nerede (commit), ne kaldı.

## 2026-11-30 — [PA] Plak Arkası SliverStudio'dan taşındı (dal `claude/plak-arkasi-tasima`)
- `kanallar/plak-arkasi/`: `kanal.json`, `marka/` (= SliverStudio `brand/`), `bolumler/` (s002, s003, s003-hizli, s004). Kaynak, script, research, publish metinleri ve CREDITS git'te; out/preview/review, mp4/wav/mp3 diskte (APFS klonu), git dışı. SliverStudio salt okunur yedek olarak kaldı (yalnız kopyalandı).
- Araçlar `animasyon/araclar/pa/` (SliverStudio `tools/` birebir, yalnız yol düzeltmeleri); profil `animasyon/profiller/reels-tr.json` (azami süre 90 sn, araçlar pa). Türkçe TTS ortak `tts_cartesia.py --lang tr` (onay kapısı).
- Bölüm `build.sh` yolları yeni yerlere; boşluklu klasör adı ("Easter Egg Lab") için temas sayfası kare listesi düzeltildi.
- s004 yeni yerden ücretsiz yeniden üretildi (Cartesia çağrısı yok): exit 0, 75,136 sn, 2253 kare, voicecheck/motioncheck/textcheck ok; görüntü özgünle PSNR 46 dB.
- Kanal beyni: `beyin/kanallar/plak-arkasi/` (kanal, durum, kararlar, üretim kılavuzu G1–G15); hat: `beyin/hatlar/animasyon.md` PA bölümü.

## 2026-11-30 — [ortak] Haftalık kullanım %95: duruş (main `7ffd0e3`, GitHub'da)
- main'de: B5 silme/adlandırma + kenar menüsü, K1–K3, `.claude/worktrees` bütünlük dışı, Python 3.12, aşama 2a (veryfast, nice, sessiz kip), Before It Drops 1. aşama (animasyon hattı, marka: logo tur3-I, kapak K3).
- Bekleyen dallar:
  - `arka/is-sil`: H1 YouTube altyazısı; Opus denetimi yapılmadı, birleştirilmedi.
  - `arayuz-ui-duzeltme`: Ayarlar 13 pt, açılır kenar, ana sayfa, yeni video, tarama, tür seçimi ve hata ekranları onaylı, birleştirilmedi; C12 konu seçimi sürüyor.
- Backend devam sırası: H1 denetimi → H2 → aşama 3, 4, 5 (canlı tarama verisi dahil) → 6 (çok kanal, motor `.venv`/`node_modules` kurulumu).
- Kullanıcıda bekleyen: Before It Drops müzik parçaları (en sona), Doomsday seri planı v2 (taslak).

## 2026-11-30 — [EEL] Vice City Portal'daki gömülü küfür: kullanıcı kararı "böyle kalsın"
- Yeni K3 kontrolü (`bin/kontrol.py`, OCR) yayımlanmış Vice City Portal videosunda kaynak klibin gömülü altyazısında iki kaba söz buldu (~38,5–40 sn). Kullanıcıya soruldu; video Herkese Açık olarak kalacak. Yeni videolarda bu durum kesin ret.

## 2026-11-30 — Saw / Hyde Island yayımlandı
- Kanal sahibinin talimatıyla [Saw / Hyde Island](https://youtube.com/shorts/r4V-ZUpcfKY) Herkese Açık yapıldı. Studio’nun Shorts listesinde 30 Kasım 2026 tarihli “Yayınlandı” durumu doğrulandı. Capri / Pentagram Gizli olarak göründü.

## 2026-11-30 — Easter Egg Lab’ın ilk Short’u yayımlandı
- Kanal sahibinin talimatıyla [Vice City Portal](https://youtube.com/shorts/bVzoNQMsoYc) Herkese Açık yapıldı. Studio’nun Shorts listesi 30 Kasım 2026 tarihini ve “Yayınlandı” durumunu gösterdi. Saw / Hyde Island ve Capri / Pentagram Gizli olarak göründü.
- Kanal sahibi kaynak klipler için izin almadığını ve kaynakların video açıklamasında belirtildiğini bildirdi.

## 2026-11-30 — [BID] Animasyon hattı kuruldu (1. aşama, dal `claude/bid-asama1-83180a`)
- `kanallar/before-it-drops/` iskeleti, `animasyon/lemo-opuscar/` (MIT, SliverStudio'dan; `.venv`/`node_modules` git dışı APFS klonu).
- `animasyon/araclar/`: İngilizce Cartesia TTS (ağsız `tahmin`, `script/onay.json` kapısı), stil önerisi/seçimi, müzik seçimi (tekrar yok, katalog sha), karıştırma (YouTube müzikli, Instagram müziksiz), kontroller. Profiller: `animasyon/profiller/` (BID, Plak Arkası). Şablon: `animasyon/sablon/` ("Before the Premiere" girişi, "Before It Drops" künyesi).
- Sözleşme taslağı (backend bağlanacak): `beyin/hatlar/animasyon.md`; sınıflar: `beyin/kanallar/before-it-drops/siniflar.md`.
- Ücretsiz deneme bölümü uçtan uca geçti (sessiz, DENEME). Gerçek ses + müzik yolu yalnız sentetik testte denendi.
- Açık: logo seçimi (`kanallar/before-it-drops/marka/logo/tur1/`), Ses Kitaplığı parça adayları, güvenli alanın telefonda denenmesi, Doomsday seri planı v2 (taslak).

## 2026-11-30 — Haftalık kullanım %91: duruldu
- Sıradaki işler 2 Aralık 13:00 sıfırlanmasından sonra:
  - backend: silme/adlandırma uçlarının kodu, ardından araştırma kararları (`beyin/arastirma/2026-11-29-paralel-hiz-kalite.md` §9);
  - frontend: kenar "…" menüsü (WIP `4871409`, dal `arayuz-kenar-menu`, worktree `~/Developer/eel-kenar-menu`, devam notu `.superpowers/codex/k-devam.md`), sonra UI listesi (`beyin/arastirma/2026-11-29-ui-geri-bildirim.md`).
- Silme/adlandırma sözleşmesi `main`'de (`4a3bd52`).

## 2026-11-27 — Saw ve Capri Shorts Gizli yüklendi
- Her iki videonun fonuna YouTube Ses Kitaplığı’ndan DivKid’in “The Empty Moons of Jupiter” parçası eklendi. `inceleme/muzikli-kopyalar/` altındaki yeni paketler teknik kontrolden geçti. Ana MP4’lerin görüntü akışları orijinallerle birebir eşleşti.
- [Saw / Hyde Island](https://studio.youtube.com/video/r4V-ZUpcfKY/edit) ve [Capri / Pentagram](https://studio.youtube.com/video/lw1VsgfmHY8/edit) İngilizce başlıkları, açıklamaları ve künyeleriyle yüklendi. Studio ikisini de **Gizli** gösterdi ve telif kontrollerinde sorun raporlamadı.

## 2026-11-27 — Shorts Stüdyo kenar işareti ve motor günlüğü (`arayuz-hatalari`)
- Kenar listesi başlık ve kayıtları tek listede çiziyor. Satırın görünüm kimliği bölüm ve işaret değişince yenileniyor. Başarılı durum yanıtı modelde doğrudan uygulanıyor. Eski kırmızı X'in SwiftUI kimlik eşlemesinden kaynaklandığı hipotezi uygulamada henüz doğrulanmadı.
- İş günlüğü aynı model oturumunda en son açılan 8 iş için iş başına son 500 olayı saklıyor. Geri girişte akış son sıradan devam ediyor ve her parça tek gözlemlenebilir değişiklikle ekleniyor.
- Dört regresyon testi eklendi; Swift 751 test geçti, Opus denetimi temiz. Kenar X düzeltmesi canlı uygulamada kullanıcıyla doğrulanacak.

## 2026-11-27 — İlk Gizli Short ve YouTube yükleme becerisi
- Vice City Portal, DivKid’in “The Empty Moons of Jupiter” parçasıyla ayrı bir kopyada hazırlandı ve makine kontrolünden geçti. Kullanıcı son videoyu izledi.
- [İlk Short](https://studio.youtube.com/video/bVzoNQMsoYc/edit) başlığı, İngilizce açıklaması ve kaynak künyeleriyle Easter Egg Lab kanalına **Gizli** olarak yüklendi. Studio telif kontrolü “Sorun bulunmadı” sonucunu verdi.
- Açıkça istenen hazır videoları Chrome’da Gizli yükleme akışı `.agents/skills/youtube-short-yukle/SKILL.md` olarak kaydedildi.

## 2026-11-27 — Geçen sürüm koruması (`9149619`)
- Capri işi: ses düzeldikten sonra 2. tur kontrolden geçti, son bakışın istediği 3. tur karanlık bir sahne seçip "görüntü donması"ndan düştü ve geçen video kayboldu.
- Düzeltme: son bakış düzeltmesinden önce geçen sürüm `ara/gecen/`'e alınır; düzeltme kontrolde düşerse geçen sürüm (sha doğrulanarak) geri konup paketlenir, öneri kare uyarısı olur. Geri koyma sırasında müzik değişikliği 409.
- Saw işi paketlendi (`inceleme/2026-11-27-gta-6-saw-jigsaw-tuzag-hyde-island/`). Capri, Sürdür ile yeniden denenecek.

## 2026-11-27 — Ses yüksekliği düzeltmesi (`f25bdf2`)
- Saw/Jigsaw işi kontrolde "ses yüksekliği" maddesinden düştü (-15,4 LUFS). Sebep: miks -14'e ölçeklenip sonra sınırlayıcı sesi düşürüyordu; kurgu ajanı sesi değiştiremediği için 3 tur boşa gitti.
- Düzeltme: `montaj/kur.py` `hedefe_getir` (sınırlamadan sonra yeniden ölçüp en çok 4 tur), örnek tepe tavanı -2 dBFS; yalnız ses maddesi düşerse ajan çağrılmaz, Sürdür yeniden render eder.
- Gerçek iş kopyasında -14,2 LUFS / -1,8 dBTP, kontrol geçti. Aynı gün 13:30'daki indirme hatası geçici DNS kesintisiydi (kod değişmedi).
- Sabahki Vice City işi gerçek ajanla uçtan uca bitti: `inceleme/2026-11-27-gta-6-2002-vice-city-ye-aclan-gizli-portal/` (ilk tam gerçek video).

## 2026-11-27 — YouTube kanal açıklaması ve yükleme varsayılanları
- `@easteregg_lab` kanal açıklaması YouTube Studio'da güncellendi. Giriş, oyunlardaki gizli ayrıntıları ve gizemleri anlatan kısa videoları tanımlıyor.
- Tarayıcı yükleme varsayılanları Oyun, İngilizce ve Gizli olarak kaydedildi ve yeniden açılarak doğrulandı. Ana Sayfa sekmesi kapalı. Video yüklemesi yapılmadı.

## 2026-11-27 — Proje "Easter Egg Lab" oldu, beyin kuruldu
- Klasör `~/Developer/gta6-easteregg-shorts` → `~/Developer/Easter Egg Lab` (eski yol kısayol olarak kaldı). Masaüstü başlatıcısı yeni yola alındı.
- Marka dosyaları (`~/Developer/easter-egg-lab-marka`) → `marka/`. Plan 3 çalışma notları/ekranları → `arsiv/plan3-calisma/` (git dışı).
- Birleşmiş eski worktree'ler (`shorts-studyo-backend/frontend/plan3-ana`, `.claude/worktrees/*`) ve dalları kaldırıldı.
- Klasör adındaki boşluk bir testi bozdu (`v3-uclar.test.ts` URL yolunu çözmüyordu); düzeltildi. Yeni yolda TS 1042, Python 444, Swift 747, duman açılışı geçti.
- `beyin/` kuruldu; `AGENTS.md` buraya yönlendiriyor.

## 2026-11-27 — Kanal ve marka
- YouTube kanalı açıldı: `@easteregg_lab` (UCosHxddbFF6ubTdq7Wsq8Ew). Profil: logo A1, kapak K3. Henüz video yok.
- Logo ve kapak bir yan oturumda Codex'in görsel üretimiyle yapıldı (4 yön → A1 seçildi; 3 kapak → K3 yayında).

## 2026-11-27 — Plan 3 bitti (`main` 6ae3753, GitHub)
- B4/F4: yayın paketi, yapılacaklar, kuyruk, müzik değiştir, tek çekim yeniden, kanca varyantları, otomatik SFX, bakım temizliği.
- Son denetim düzeltmeleri: kilitliyken motor yok (C1), v3 null uyumu, varyantta ücret öncesi disk denetimi, eskiyecek varyant uyarısı.

## 2026-11-26 — Plan 3 ortası (`main` 04c9cd8)
- B1 sağlamlık + altın testler, B2 hız, B3 kalite; F1–F3 ve F4a ekranları. Kod üretimi Codex'e geçti (hızlı kip).
- Kullanıcı kuralları: %85 kullanımda dur; testler ekrana pencere getirmesin.
- Kanca resmi tam ad kararı; Cartesia tek ücretli deneme (kapalı kalsın).
- `~/.cache/uv` kendiliğinden boşaldı; yeniden indirildi (704 MB).

## 2026-11-25 — Gerçek ajan, sahte kip kaldırıldı, Plan 3 başladı
- Plan 2b (gerçek Agent SDK ajanı, kum havuzu) main'e (`fa5a715`), sahte kip kaldırıldı (`17b2f75`).
- Plan 3 araştırması (YouTube ilkeleri, rakipler, Cartesia, whisper, Apple tasarım) ve iş paylaşımı: `docs/superpowers/specs/2026-11-25-plan-3-superapp.md`.

## 2026-11-23 / 24 — Sunucu, ekranlar, native uygulama
- Plan 2a sunucu (sahte ajanla), 2c web ekranları, sonra kullanıcı kararıyla native SwiftUI uygulamaya geçiş; "önceki videolar".

## 2026-11-22 — Tasarım ve Plan 1
- "Shorts Stüdyo" tasarımı; motor GTA 6'dan her oyuna genelleşti (Plan 1). Çalışma biçimi: Sonnet kodlar, Opus denetler.

## 2026-11-21 — Başlangıç
- MIT lisanslı GTA 6 easter egg Shorts motoru tabanı; ilk video "bigfoot" komut satırından üretildi (`inceleme/2026-11-21-bigfoot/`).
