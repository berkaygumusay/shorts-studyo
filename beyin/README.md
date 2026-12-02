# beyin/ — Easter Egg Lab projesinin hafızası

Bu klasör projenin **tek giriş noktasıdır**. Claude Code, Codex ya da bir insan projeyi ilk kez açtığında önce burayı okur.
Kod değil, bilgi tutar: ne yapıyoruz, nasıl çalışıyor, nerede kaldık, neden böyle karar verdik.

Son güncelleme: 2026-12-02 (ilk YouTube Shorts ve TikTok denetimlerinin kapanışı).

## Okuma sırası

| Dosya | Ne anlatır | Ne zaman oku |
|---|---|---|
| [01-proje.md](01-proje.md) | Proje nedir, kimin için, hedefler ve kesin kurallar | Her zaman, önce |
| [02-sistem.md](02-sistem.md) | Mimari, video üretim akışı, komutlar, klasörler | Kod ya da hat üzerinde çalışmadan önce |
| [03-durum.md](03-durum.md) | Şu an ne çalışıyor, ne denenmedi, açık işler | Her oturum başında |
| [04-kanal.md](04-kanal.md) | YouTube ve TikTok profilleri, yayın akışı ve performans takibi | Kanal, yayın, metin işlerinde |
| [05-tasarim-dili.md](05-tasarim-dili.md) | Video görünümü, uygulama teması, logo ve kapak | Görsel/arayüz işlerinde |
| [06-calisma-bicimi.md](06-calisma-bicimi.md) | Kim kod yazar, kim denetler, kullanım sınırları, oturum düzeni | Bir işi başlatmadan önce |
| [07-kararlar.md](07-kararlar.md) | Önemli kararların özeti ve ayrıntılı belgelere bağlantılar | "Bu neden böyle?" sorusunda |
| [gunluk.md](gunluk.md) | Tarihli günlük: ne oldu, ne değişti | Geçmişi anlamak ve **her önemli işten sonra yazmak** için |

## Bu klasörü güncel tutmak (her ajan için kural)

- Önemli bir iş bittiğinde (birleştirme, sürüm, karar, kanal değişikliği) `gunluk.md`'nin **en üstüne** tarihli bir giriş ekle.
- Durum değiştiyse `03-durum.md`'yi düzelt. Eskiyen bilgiyi silmek yerine düzelt; geçmiş günlükte kalır.
- Yalnız doğrulanmış bilgi yaz. Bilinmeyeni "bilinmiyor" diye yaz.
- Sır (API anahtarı, jeton) bu klasöre asla yazılmaz.

## Proje klasörünün haritası

```
Easter Egg Lab/                ← depo kökü (git: github.com/berkaygumusay/shorts-studyo, özel)
├── beyin/                     ← BURASI: projenin hafızası (bu belge)
├── marka/                     ← logo ve kanal kapağı (son dosyalar + üretim istemleri)
├── AGENTS.md / CLAUDE.md      ← ajan kuralları (beyin/'e yönlendirir)
├── motor.sh, bin/, montaj/    ← video motoru (Python + ffmpeg)
├── arayuz/                    ← yerel sunucu (Node/TypeScript, Hono) + gerçek Claude ajanı
├── masaustu/                  ← macOS uygulaması "Shorts Stüdyo" (SwiftUI)
├── istemler/                  ← ajan talimatları (aşama aşama)
├── ayar.json                  ← motorun ve görünümün tek ayar dosyası
├── docs/                      ← API sözleşmesi (api-v3.md), başvuru, plan ve kararlar
├── tests/                     ← Python testleri ve duman testi
├── isler/ kesif/ kuyruk/ inceleme/  ← ÇALIŞMA VERİSİ (git dışı): işler, keşifler, onay kuyruğu, bitmiş paketler
└── arsiv/                     ← yerel çalışma arşivi (git dışı): Plan 3 ekran görüntüleri, Codex brifleri
```

Eski yol `~/Developer/gta6-easteregg-shorts` artık yalnız bu klasörü gösteren bir kısayoldur (eski oturumlar bozulmasın diye).
