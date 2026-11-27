# Easter Egg Lab — marka dosyaları

## Son dosyalar

### Logo (`logo/son/`)
| Dosya | Kullanım |
|---|---|
| `easter_egg_lab_logo_2048.png` | Ana logo, siyah zemin, 2048×2048 |
| `easter_egg_lab_logo_800_avatar.png` | YouTube profil fotoğrafı (800×800, daire kırpmaya uygun) |
| `easter_egg_lab_logo_2048_seffaf_koyu_zemin_icin.png` | Şeffaf zemin; beyaz kontur ve LAB. Koyu zeminde ve video filigranında kullanılır. Yumurtanın gövdesi opak siyah kalır. |
| `easter_egg_lab_logo_2048_seffaf_acik_zemin_icin.png` | Şeffaf zemin, negatif sürüm (siyah kontur ve LAB). Açık zeminler için. |
| `easter_egg_lab_sembol_*` | Yalnız yumurta, aynı dört biçimde |

### Kanal kapağı (`kapak/son/`), 2560×1440
Hepsi siyah-beyaz. Ortadaki "EASTER EGG LAB" yazısı 1546×423 güvenli alanın içinde.
- `easter_egg_lab_kapak_K1_2560x1440.png`: kenarlardan giren iri organik lekeler
- `easter_egg_lab_kapak_K2_2560x1440.png`: iki yanda yumurta numune dizisi
- `easter_egg_lab_kapak_K3_2560x1440.png`: sade; ince yatay çizgi ve köşe kesim işaretleri

## Seçilen yön
**A1 "Specimen contour":** Siyah zeminde, kalın ve eşit beyaz konturlu siyah bir yumurta. Üzerinde düzensiz, asimetrik beyaz lekeler var. Altında 45° kesik köşeli, ağır "LAB" harfleri duruyor. 64 px avatarda en net okunan aday buydu. Kapaklarda yumurta, kullanıcının isteğiyle kaldırıldı; yalnız yazı kaldı.

## Renkler
- Siyah `#000000`
- Beyaz `#FFFFFF`
- Logo ve son kapaklar yalnız siyah-beyaz.
- Sarı `#FFD400` (videolardaki vurgu) yalnız denenen kapak adaylarında kullanıldı: `kapak/tur2/*_sari_*`.

## Font ve lisans
**Font yok.** "LAB" ve "EASTER EGG LAB" harfleri görsel üretim modeli tarafından özel olarak çizildi. Herhangi bir font dosyasından gelmiyorlar, dolayısıyla bir font adı ya da font lisansı da yok. Aynı harflerle yeni metin yazmak gerekirse:
- harfler elle vektöre çizilmeli, ya da
- benzer bir açık lisanslı font seçilmeli (lisansı font dosyasından okunarak).

## Üretim
Görseller Codex CLI'nin yerleşik görsel üretimiyle üretildi:
`codex exec --skip-git-repo-check -m gpt-6.2-sol -c model_reasoning_effort=high -c 'service_tier="priority"' -c 'notify=[]' -s workspace-write --ephemeral …`
Codex 1254 px (logo) ve 1672×941 (kapak) çıktı veriyor. Ondan sonraki işlem yerelde Python/PIL ile yapıldı:
- **`logo/isle.py`:** iki tona eşikleme, yumurta–LAB aralığını ve kenar boşluğunu (%15) yeniden düzenleme, 4096'da çizip 2048'e indirerek kenar yumuşatma, şeffaf sürümler.
- **`kapak/yumurtasiz.py`:** yan yumurtayı silme, başlığı güvenli alana ortalama, saf palete (siyah/beyaz/sarı) indirgeme, 2560×1440 çıktı.

## İstemler
- Logo tur 1, ortak istem: `logo/tur1/ortak.txt`. Yönler: `A.txt` (seçilen), `B.txt`, `C.txt`, `D.txt`. Çalıştırıcı: `logo/tur1/calistir.sh`.
- Logo tur 2 (A1 referans görselli iyileştirme): `logo/tur2/istem.txt`.
- Kapak, ortak istem: `kapak/tur1/ortak.txt`. Yönler: `K1.txt`, `K2.txt`, `K3.txt`. Çalıştırıcı: `kapak/tur1/calistir.sh`.

Tüm adaylar ve karşılaştırma tabloları `*/tur*/` klasörlerinde duruyor.

## Notlar
- Hiçbir şey yüklenmedi ya da paylaşılmadı.
- Lekeler, bilinen bir oyun yumurtasına (eşit aralıklı yuvarlak benekler) benzemesin diye özellikle düzensiz istendi. Yine de herhangi bir marka benzerliği taraması yapılmadı.
