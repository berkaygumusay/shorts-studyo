# 05 — Tasarım dili

Tek fikir: **siyah zemin, beyaz form, tek vurgu rengi.** Laboratuvar / numune etiketi ciddiyeti; gradyan, parlak 3D,
"AI" estetiği ve yaygın web fontları yok.

## Marka (logo ve kanal kapağı) — `kanallar/easter-egg-lab/marka/`

- **Logo A1 "Specimen contour":** siyah zeminde kalın, eşit beyaz konturlu siyah bir yumurta; üzerinde düzensiz,
  asimetrik beyaz lekeler (bilinen oyun yumurtalarına benzemesin diye); altında 45° kesik köşeli ağır "LAB".
  64 px avatarda en net okunan aday.
- **Kapak K3:** siyah zemin, ortada "EASTER EGG LAB", ince yatay çizgi ve köşe kesim işaretleri; yazı 1546×423 güvenli alanda.
- Renkler: siyah `#000000`, beyaz `#FFFFFF`. Sarı yalnız denemelerde.
- **Font yok:** harfler görsel modeli tarafından çizildi; yeni metin gerekirse elle vektörlenmeli ya da lisansı okunmuş açık bir font seçilmeli.
- Üretim: Codex CLI yerleşik görsel üretimi + yerel Python/PIL işleme. İstemler ve tüm adaylar `kanallar/easter-egg-lab/marka/logo/tur*/`, `kanallar/easter-egg-lab/marka/kapak/tur*/`. Ayrıntı: `kanallar/easter-egg-lab/marka/README.md`.

## Video görünümü — tek kaynak `ayar.json > stil`

- Font: **Montserrat** (SIL OFL 1.1, `montaj/font/`), ağırlıklar Black/ExtraBold/Bold/SemiBold.
- Renkler: vurgu sarı `#FFD400` (255,212,0), beyaz, gri (198,204,214), kırmızı yalnız işaret/daire, siyah (12,12,12).
- Altyazı: büyük harf, en çok 3 kelime, konuşulan kelime sarı, pop animasyonu. Hazır ayarlar: Klasik (varsayılan), Temiz, Sinema, Vurgulu (`stil.hazirlar`).
- Üst bant: "<KONU> IN <KISA AD>?" baştan sona; künye kapsülü "clip: @kanal"; adım sayacı "STEP n"; analiz panelleri (konum, kanıt, gönderme kartı, ok, daire).
- Kurgu: kesim 1–4 sn, kaynak sesi kapalı, -14 LUFS, müzik hiç susmaz; kalıplar (açılış × ritim × kart) tekrar azaltılarak seçilir.
- Marka ile video arasındaki köprü: siyah zemin + beyaz form ortak; videoda sarı vurgu, markada saf siyah-beyaz.

## Uygulama (Shorts Stüdyo) — "karanlık kurgu odası"

- Native SwiftUI, yalnız koyu tema. Palet siyah + açık/koyu gümüş; **kırmızı yalnız hata ve kilit** (kullanıcı kararı).
- Linear + Raycast + Final Cut düzeyi: güçlü hiyerarşi, büyük arama alanı, metal görünümlü birincil düğmeler,
  görüntü ağırlıklı kartlar, zaman cetveli, ⌘K komut paleti. macOS 14 hedefi; macOS 26 cam efekti koşullu ve ölçülü.
- Tasarım bileşenleri `masaustu/Sources/ShortsStudyo/Tasarim/`; kararlar `docs/superpowers/plans/plan-3-frontend-kararlar.md`.
- Ekran örnekleri: [gorseller/](gorseller/) (`arayuz-once-sonra-*.png` solda eski, sağda yeni).
