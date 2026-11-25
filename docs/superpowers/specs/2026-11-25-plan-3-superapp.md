# Plan 3: video üretim superapp'i — araştırma, iş paylaşımı, sözleşme

Tarih: 2026-11-25 · Yedek: `yedek/plan-3-oncesi-2026-11-25` (= `17b2f75`) · Birleştirme dalı: `plan-3`

## Kullanıcının isteği

1. **Frontend oturumu:** bir video üretim superapp'i için gereken her şey + güzel arayüz ("arama çubuğu, butonlar
   hoş görünmüyor"). Hem tasarım hem işlev.
2. **Backend oturumu:** üretimi uçtan uca mükemmelleştirmek; yeni özellikler ekleyebilir. Var olan hat (ana iskelet)
   **bozulmadan kalır ve iyileştirilir**; hızlandıran, sonucu güzelleştiren, fark yaratan şeyler.
3. Side session'lar Opus 5.5; **kodu Sonnet alt ajanları yazar**, denetimi Opus alt ajanları yapar. Ana oturum denetler
   ve birleştirir.

## Değişmezler (ikisi için)

- AGENTS.md aynen: yükleme yok, mesaj yok, zamanlayıcı yok; konu ve metin onayı yalnız insanın tıklamasıyla (klavye,
  ⌘K, toplu işlem, "otomatik" kip bu kapıları geçemez). `bin/kontrol.py` gevşemez; yeni kural eklenirse yalnız sıkılaştırır.
- Doğrulanmamış bilgi yazılmaz. Sır dosyaya/günlüğe yazılmaz. Ücretli/ağ çağrısı (Cartesia, gerçek ajan, yt-dlp) geliştirme
  ve testte yapılmaz; gerçek deneme gerekiyorsa ana oturuma yaz, kullanıcıya sorulur.
- Kum havuzu, bütünlük kapısı, tek yazma sırası ve 127.0.0.1/oturum denetimleri zayıflatılmaz.
- Testler gerçek `isler/ kesif/ kuyruk/ inceleme/` köklerine dokunmaz. Bigfoot: `./motor.sh kontrol bigfoot` 0 kalır.
- Oyun dışı (film/dizi) kilitli; video İngilizce; arayüz Türkçe; yalnız Mac. Paketler otomatik silinmez.
- `main`'e ve uzak depoya dokunulmaz (push yok). Ana çalışma klasörüne yazılmaz; her oturum kendi worktree'sinde.
- Disk 7,5 GB boş: büyük model/bağımlılık indirme yok (tek indirme > 200 MB ise ana oturuma sor); worktree artıkları silinir.

## Araştırma bulguları

### Ölçüm (bu Mac: M4, 10 çekirdek, 16 GB; bigfoot işinin kopyası, tek koşu)

| Adım | Süre | Not |
|---|---|---|
| `kur` (31,4 sn video) | 31,6 sn duvar, 204 sn CPU | zaten ~1x gerçek zaman; libx264 `medium` crf 17; sonuç 10,6 Mbps / 41,6 MB |
| `zaman` (110 kelime) | 18,8 sn | içinde bağımlılık kurulumu ve model yüklemesi var; CPU. CTranslate2 "deneysel MPS" uyarısı veriyor |
| `kontrol` | 7,9 sn | |
| `topla` | ölçülmedi (ağ) | koddan: indirme, meta, kare, sahne ve whisper **sırayla**; whisper her videonun **tamamı** (B: 730 sn) ve her çağrıda model yeniden yüklenir |
| ajan aşamaları | ölçülmedi | tur ~30 sn, konu ~16 sn, metin ~26 sn (önceki denemeler, tek koşu) |

Sonuç: hız kazancı render kodlayıcısından önce `topla`'da (paralellik, yalnız gereken dilim, önbellek), kurgu turlarında
(ucuz taslak render, yalnız değişen çekim) ve paralel beklemelerde (onay beklerken hazır iş) aranmalı. Önce ölç, sonra değiştir.

Bulunan hatalar:
- **`topla.py` mutlak symlink yazıyor** (`kaynak/A.mp4 -> /Users/…/isler/…`). Depo Desktop'tan taşınınca bigfoot'un üç bağı
  kırıldı; `kur` ve `kare` "not enough values to unpack" ile düşüyor. Göreli bağ + anlaşılır hata gerek. (Gerçek
  `isler/bigfoot` bağlarını ajan düzeltmez; ana oturum/kullanıcı.)
- `kur`: kesit bitince ffmpeg "Broken pipe" gürültüsü; kodlayıcının dönüş kodu denetlenmiyor (`enc.wait()` sonucu yok sayılıyor).
- `KesitOkur._boyut` tek hata yolunda açıklayıcı ileti yok.

### Bugünkü kalite açıkları (kod ve çıktıdan)
- Müzik: iki sinüslük drone (`gecici_muzik.py`); gerçek müzik/SFX/ducking katmanı sınırlı. Her video aynı görünümde.
- Kadraj ve `ok/isaret` konumu ajanın kare sayfasından tahmini; otomatik özne/HUD/filigran algılama yok.
- Kelime zamanı TTS'ten sonra whisper'la geri çıkarılıyor; Cartesia SSE kelime zamanını doğrudan verebiliyor.
- Gerçek ajanla hiç koşmamış aşamalar: `metin_duzelt, metin_denetle, kurgu, kurgu_duzelt, kurgu_bak`.
- Konu kalitesi: 38 satırdan 6 konu, 4'ü tek kaynak; ajan arama bütçesini az kullanıyor; şemsiye konu riski.

### Dış araştırma (güven düzeyiyle)
- **YouTube ilkeleri (resmi, okundu):** "Generic or Repetitive Content", "Reused content", "Unsatisfying" bölümleri. İzin
  almak reused sorununu çözmez; gereken: özgün anlatı, anlamlı kurgu. Şablon/kitle üretimi hissi risk; aynı müzik ve görseli
  çok videoda kullanmak spam örneği. Realist olmayan düzenleme, altyazı, senaryo yardımı ve oyun görüntüsü "yapay içerik"
  beyanı gerektirmez; sentetik (klon olmayan) anlatıcı sesi sayfada geçmiyor = **bilinmiyor**. → **Özgünlük ve çeşitlilik
  (kurgu kalıbı, stil, açılış, müzik) birinci sınıf özellik olmalı.**
  [1311392](https://support.google.com/youtube/answer/1311392?hl=en) · [14328491](https://support.google.com/youtube/answer/14328491?hl=en)
- **Tutma (ikincil, çelişkili bloglar):** ilk 3 saniye ve 20–45 sn süre öneriliyor; kesin eşikler kaynaksız. Kod kuralı
  yapma; ölçüp kullanıcıya göster. Uydurma "viral skor" gösterme.
- **Shorts A/B:** YouTube'un 3 kurgu karşılaştırması 2027'de bekleniyor (haber); başlık/kapak testi Shorts'u kapsamıyor (resmi
  yardım). → 2–3 kanca varyantı üretmek ileride doğrudan işe yarar.
  [TechCrunch](https://techcrunch.com/2026/09/23/youtube-adds-new-creator-tools-like-video-a-b-testing-dynamic-thumbnails-and-live-dubbing/) · [A/B yardım](https://support.google.com/youtube/answer/16391400?hl=en)
- **Rakipler (çoğu satıcı blogu):** ortak çekirdek = proje kitaplığı, altyazı stili hazır ayarları (Descript Eylül 2026: 18 hazır ayar +
  aranabilir özellik paneli), marka şablonu, video üstünde doğrudan düzenlenen altyazı + zaman çizelgesi, metinden düzenleme,
  otomatik kadraj, sahne/kesit yeniden üretme. Sahne yeniden üretme ve varyant için doğrulanmış karşılaştırma bulunamadı.
  [Descript değişiklikler](https://feedback.descript.com/changelog) · [Choppity karşılaştırma](https://www.choppity.com/blog/best-ai-clip-generators/) · [Revid](https://www.revid.ai/blog/ai-video-maker-app)
- **Cartesia SSE (resmi, okundu):** `POST /tts/sse`, `add_timestamps: true` → `word_timestamps {words,start,end}`; çıktı raw PCM
  (≤48 kHz); `generation_config` speed 0,6–1,5, volume 0,5–2, emotion (beta/ipucu). Ayrı bir whisper turunu kaldırabilir.
  `sesi_sik` zaman eksenini değiştirdiği için zamanlar da eşlenmeli. [belge](https://docs.cartesia.ai/api-reference/tts/sse.md)
- **Transkripsiyon:** mlx-whisper Apple GPU + kelime zamanı (MIT, son sürüm Ağu 2025); tek kısa testte faster-whisper CPU'dan
  ~7x hızlı (genelleme yok), zaman doğruluğu kıyası yok → isteğe bağlı arka uç, kendi sesimizde ölç.
  [mlx-whisper](https://pypi.org/project/mlx-whisper/) · [hız testi](https://github.com/anvanvan/mac-whisper-speedtest)
- **Kadraj/sahne:** PySceneDetect 0.7.3 (BSD, hafif). PyAutoFlip ağır (InsightFace, MediaPipe) → önerilmez; Apple Vision
  saliency (sistemde, indirme yok; Swift CLI) ya da OpenCV ile öneri üretmek denenmeli. [scenedetect](https://pypi.org/p/scenedetect)
- **VideoToolbox:** hızlı, aynı boyutta kalite düşük (anekdot) → yalnız **taslak önizleme**; teslim libx264 kalır.
- **Apple tasarım (resmi, okundu):** standart `NavigationSplitView`, `.toolbar`, `.searchable`, `.inspector`; toolbar/kenar çubuğuna
  özel zemin verme; cam efektini yalnız en önemli gezinme/kontrol katmanında kullan; tümü büyük harf bölüm başlığı kullanma;
  `reduce transparency/motion` sına. Cam API'leri macOS 26+ → `if #available(macOS 26, *)` + geri dönüş (hedef macOS 14).
  [Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass.md)
- **Oyun kapakları (IGDB vb.):** lisans belirsiz → uygulamada kapak indirme yok; kendi paket kareleri kullanılır.

### Arayüz tespiti (22 ekran çizdirildi)
Ekranın ~%70'i boş; içerik sola yapışık 520 pt; her şey 11–13 pt; arama iki tane (⌘K sahte alanı + oyun alanı) ve ikisi de
sönük; düğmeler küçük, tür/hiyerarşi ayrımı zayıf, hover/geçiş yok; kartlarda görsel yok; konu kartında boş gri kutu; metin
onayında aynı metin iki kez; üretim ekranı günlük yığını; görsel üretim aracında neredeyse hiç görüntü yok; tümü büyük harf
bölüm başlıkları; "Galeri · Plan 3" ölü satır. Açılışta ana ekran yok.

## Kullanıcının önceki tasarım kararları (geçerli)
Tamamen native SwiftUI; siyah + açık/koyu gümüş, kırmızı yalnız hata/kilit (tek istisna); Linear + Raycast; web yok.
Yeni tasarım bu palette kalır ama çok daha zengin olur: derinlik, tipografi ölçeği, görüntü (video kareleri renk verir), hareket.

## Frontend kapsamı (`masaustu/` — sahibi yalnız frontend oturumu)
Önce tasarım sistemi (belirteçler, tipografi, boşluk, yükseklik, hareket; arama alanı, düğme aileleri, kart, rozet, segment,
toast, boş/yükleniyor/hata durumları), sonra ekranlar:
1. **Ana sayfa:** büyük oyun arama alanı (son oyunlar, öneri), süren işler (canlı ilerleme), senden bekleyenler (onay kapıları),
   son videolar; ilk açılış/boş hâl.
2. **Oluştur akışı** (oyun → tür → konu): görselli kartlar, kanıt/kaynak güveni, sıralama/süzme, seçimde yan ayrıntı.
3. **Metin stüdyosu:** tek editör; cümle ↔ iddia/kanıt vurgusu, kanca seçimi, süre/tempo ölçümü, sürüm farkı, sabit onay çubuğu.
4. **Üretim:** aşama zaman çizgisi, geçen/tahmini süre, canlı önizleme karesi, günlük çekmecesi, durdur/sürdür/hata çözümü.
5. **Stüdyo/Bitti:** 9:16 oynatıcı (güvenli alan bindirmesi, kare kare), çekim şeridi, kaynaklar, kontrol raporu okunur hâlde,
   yayın metni kopyala, izin durumu, varyantlar, müzik değiştir, altyazı/stil hazır ayarı, yeniden kurgula.
6. **Galeri:** ızgara, arama, süzme, sıralama, 2–3 video yan yana karşılaştırma.
7. **Yapılacaklar**, **Stil/Marka seti**, **Ses/Müzik kitaplığı**, **Kuyruk**, **Ayarlar** (ajan, ses, disk, bakım), bildirimler (yerel), ⌘K.
Erişilebilirlik (VoiceOver, klavye, reduce motion/transparency), 1000–1800 pt genişlik, koyu tema.
Sunucu ucu henüz yoksa ekran örnek verili `--onizleme` ile kurulur; gerçek uygulamada `yetenekler` yoksa özellik **gizlenir**;
sahte/ölü düğme bırakılmaz.

## Backend kapsamı (`bin/ montaj/ arayuz/ istemler/ tests/ motor.sh ayar.json docs/REFERANS.md` — sahibi yalnız backend oturumu)
Önce altın testler ve ölçüm (aşama süreleri olaylara), sonra öncelik sırasıyla:
- **A. Sağlamlık:** yukarıdaki hatalar; hiç koşmamış aşamaların şema/istem/hata yolu denetimi; yeniden deneme, sürdürme, disk bakımı.
- **B. Hız:** `topla` paralelleşmesi, tek model yüklemesi/toplu döküm, içerik-özetli önbellek, meta tekrarını kaldırma; taslak render (düşük
  çözünürlük/VideoToolbox) ve çekim önbelleği; Cartesia kelime zamanı (bayrak arkasında, eski yol yedek); isteğe bağlı mlx-whisper.
- **C. Kalite:** kurgu kalıpları/çeşitlilik (açılış, kart, ritim; kalıcı geçmişe bakıp tekrarı azaltan seçim), altyazı stilleri, kelime vurgusu,
  sahne sınırı ve kadraj/HUD/filigran önerileri, vuruş eşleme, SFX + ducking, yerel lisanslı müzik kitaplığı (dosya + lisans kaydı;
  indirme yok), renk/keskinlik ayarı, döngü kapanışı, siyah/donuk/bulanık kare elemesi. Kalite **ölçümleri** (uydurma skor değil).
- **D. Fark:** kanca varyantları (2–3 açılış, gövde aynı), tek çekimi yeniden üret, müzik değiştir, stil/marka seti, yayın paketi
  (başlık seçenekleri, kapak karesi adayları, altyazı SRT), özgünlük/tekrar raporu, kanıt defteri, galeri arama verisi, todolar, kuyruk.
Yeni ücretli çağrı doğuran her özellik (ör. varyant sesi) ayrı ve açık insan tıklaması ister, öncesinde bunu söyler.

## Ortak sözleşme (önce bu yazılır)
- Backend ilk iş `docs/api-v3.md`'yi yazar (uç, istek, yanıt, hata, SSE olayları; bugünküler dahil) ve commit'ler; frontend yalnız
  bu belgeye göre bağlanır. Değişiklik geriye uyumlu: alan ekle, silme/yeniden adlandırma yok. `GET /api/yetenekler` → `{ surum, ozellikler: string[] }`.
- İlk sözleşmede bulunacaklar: yetenekler; galeri listesi/arama (video + kare + ölçümler); todolar CRUD; kuyruk; müzik kitaplığı ve
  müzik değiştir; stil hazır ayarları/marka seti; varyantlar; çekim listesi (cekimler.json'dan salt okunur) ve tek çekim yeniden üretme;
  taslak önizleme; aşama süreleri; kontrol raporunun yapısal hâli; bakım (disk, önbellek).
- Alan adları bugünkü Türkçe ASCII biçim. Örnek JSON'lar `arayuz/ornekler/v3/*.json` (backend yazar; frontend Ornekler'e kopyalar).
- Biri diğerinin dosyasına dokunmaz; ihtiyaç SendMessage ile öbür oturuma, karar gerekirse ana oturuma yazılır.

## Çalışma biçimi
- Her biri kısa tasarım + plan yazar (kullanıcıya soru sormaz; kararları `docs/superpowers/plans/plan-3-<frontend|backend>-kararlar.md`'ye yazar),
  görev görev: Sonnet kodlar → Opus denetler → düzeltme. Aşama sonunda ana oturuma durum (commit, testler, ekran görüntüsü/ölçüm).
- Teslim aşamaları: **F1** tasarım sistemi + ana sayfa + oluştur; **F2** metin, üretim, bitti; **F3** galeri, karşılaştırma, todolar, kitaplıklar.
  **B1** sözleşme + A + ölçüm; **B2** B; **B3** C; **B4** D. Her aşama sonunda **dur ve rapor ver**; ana oturum denetleyip `plan-3`'e birleştirir, sonra devam denir.
- Bitti tanımı (her aşama): ilgili testler tam geçer (TS + denetle + pytest + Swift), Bigfoot kontrol 0, kanıt (önce/sonra görüntü ya da ölçüm).
