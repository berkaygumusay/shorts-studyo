# v4 → v5 iyileştirme planı (2026-11-16, kullanıcı onayladı: 5 zayıf yan doğru)

## 1. Bant görüntüyü daraltıyor
- **Zaman paylaşımı:** aynı anda en fazla 2 şerit. Ana cümle kalır; detay ile bağlayıcı aynı şeridi paylaşır (bağlayıcı detayın yerine basılır). Yükseklik ~370 px → ~250 px.
- **Saydam baskı:** şeritler opak lacivert değil, %85 "üst baskı" (overprint/multiply) mürekkebi; altındaki resim seçilir. Silkscreen'in kendi dili.
- **Kompozisyon kuralı:** her sahnenin ana nesnesi y ≤ 1100'de durur (bant 1130–1400). Kamera kareleri buna göre yeniden kurulur.
- **Açılış ekranı istisnası:** başlık ekranında cümleler aşağıda değil, gökyüzünde başlığın hemen altında (EAGLES · 1976 satırının yerinde) basılır; afişin kapısı ve güneşi açık kalır.

## 2. Ayna sahnesi okunmuyor
- Tek, sabit kompozisyon: altta masa (buz kovası + kadeh, kırpılmadan, tam görünür), üstte tavan aynası **çerçeveli bir yatay şerit** olarak aynı masayı ters gösterir; aradaki kalın ayna çerçevesi "bu bir yansıma" der.
- Önce masa basılır, sonra ayna şeridi (yansıma bir vuruş geç gelir) → izleyici önce gerçeği, sonra yansımayı görür.
- Telefon testi: 375 px'te kadeh ve şişe ilk bakışta tanınmalı.

## 3. Ekran başları seyrek
- Yeni dağılım (3 ölçülük ekran): ana cümle 1. ölçü 1. vuruş · detay 1. ölçü 3. vuruş · bağlayıcı 2. ölçü 3. vuruş · 3. ölçü başında görüntüde bir olay (kamera adımı, vurgu kelimesinin yeniden basılması, ışık atımı).
- readcheck yine geçmeli; geçmezse bağlayıcı kısaltılır.

## 4. Seri başlığı boyutu
- Tek kaynak: `brand/kimlik/seri.json` → `{"header":{"y":290,"size":30,"band":true}}`. Bütün giriş sayfaları ve bölümler buradan okur. Öneri: 30 px + koyu şerit (telefonda 27 px ≈ 9 px, okunmuyor); Bohemian Rhapsody ve Yesterday girişleri de 30'a çekilir.

## 5. Ritim doğrulanmadı / anlatım vokale taşıyor
- `workflow/sarki-bolumu.md` adım 2 (şarkı senkronu): gerçek vuruş haritası + `vocal_in` + LRCLIB söz zamanları.
- Anlatım ekranları `vocal_in`'den önce bitecek şekilde ölçeklenir: giriş gerçekten ~52 sn ise 7 ekran sığmaz → ekranlar 2,5 ölçüye iner ya da tarihçenin bağlayıcısı kalkar. Vokal başladıktan sonra yalnız döngü ekranı kalır ve görüntü `lyric_marks`'a bağlanır.
