# 01 — Proje

## Ne

**Easter Egg Lab**, oyunlardaki easter egg'leri, gizli ayrıntıları ve çözülmemiş gizemleri anlatan dikey İngilizce
YouTube Shorts üreten yerel bir sistem ve aynı adlı YouTube kanalıdır.

Sistem iki parçadan oluşur:
1. **Motor** (`motor.sh` + Python + ffmpeg): kaynak klipleri indirir, döker, seslendirir, kurgular, render eder,
   kural denetiminden geçirir ve bir **inceleme paketi** çıkarır. Hiçbir şeyi yüklemez.
2. **Shorts Stüdyo** (macOS uygulaması + yerel sunucu + Claude ajanı): kullanıcı bir oyun adı yazar, tür ve konu
   seçer, metni onaylar; gerisini sistem yapar.

Proje MIT lisanslı bir "GTA 6 easter egg Shorts motoru" tabanından başladı (2026-11-21) ve her oyuna genelleşti.

## Kimin için

Tek kullanıcı: kanal sahibi. Türkçe konuşur, arayüz Türkçe; videolar İngilizce. Tek Mac (Apple M4, 16 GB).
Claude aboneliği (Pro) ve ChatGPT/Codex girişi var. Seslendirme Cartesia (ücretli).

## Hedefler

- Yazmadan, tıklayarak video: oyun adı → tür → konu → metin onayı → video.
- Her bilgi en az iki bağımsız kaynakla doğrulanmış olsun; uydurma yok.
- Videolar özgün olsun (YouTube "inauthentic / reused content" ilkeleri): kendi anlatım, analiz katmanı, çeşitli kurgu.
- Hızlı, güvenilir, kesintiden kurtulabilen bir hat.

## Hedef dışı (şimdilik)

- Film ve dizi (arayüzde kilitli). İngilizce dışı video.
- Otomatik yükleme, otomatik mesaj, otomatik zamanlayıcı. Telefon/ağ erişimi, çok kullanıcı.

## Kesin kurallar (çiğnenmez; ayrıntı: `AGENTS.md`)

1. **YouTube yükleme:** Üretim inceleme paketiyle biter. Kullanıcı hazır videonun yüklenmesini açıkça isterse Chrome üzerinden **Gizli** kaydedilir. Mesaj gönderilmez, zamanlayıcı kullanıcı onaysız açılmaz.
2. **İki insan kapısı:** konu onayı ve metin onayı yalnız kullanıcının açık tıklamasıyla. Klavye, ⌘K, otomatik akış
   bu kapıları geçemez. `./motor.sh onayla` kullanıcı söylemeden çalıştırılmaz.
3. **`bin/kontrol.py` gevşetilmez.** Kural düşürürse metin/kurgu düzeltilir. (İki istisna kullanıcı/ana oturum
   kararıyla yapıldı: rapor hücre biçimi ve kanca kuralında oyunun resmi tam adı — bkz. 07-kararlar.)
4. **Yalnız doğrulanmış bilgi.** Bilinmeyen "bilinmiyor" diye kalır.
5. **Ücretli çağrılar** (Cartesia sesi, gerçek ajan) yalnız açık kullanıcı onayıyla; testler asla ücretli/ağ çağrısı yapmaz.
6. **Sırlar** (Cartesia anahtarı, Claude jetonu) Anahtar Zinciri'nde; dosyaya, günlüğe, ekrana yazılmaz.
7. **Görünüm tek yerden:** video görünümü `ayar.json > stil`.
8. Paketler (`kanallar/easter-egg-lab/inceleme/`) otomatik silinmez.
