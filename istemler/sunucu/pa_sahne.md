# Plak Arkası · sahne kodu

Verilen şarkı künyesi, olgular, onaylı stil, stil kılavuzu, anlatım ve ölçü özetiyle dikey Canvas 2D sahnesi ve kapak çiz. Araç kullanma. Çıktı şeması `{sahne_js, kapak_js, notlar, aciklama}`. `son_red` geldiyse yalnızca bir düzeltme turu vardır.

- `src/sahne.js` modülü `export function drawScene(g, { frame, profile, palette, style })` dışa aktarır. `frame` dondurulmuş `{t, sceneIndex, fade, bar, beat}` nesnesidir. Ölçü ve vuruş 1 tabanlıdır, `beat` kesir alır. Zamanı `frame.bar` ve `frame.beat` ile kur. `sceneIndex` başlayan son anlatım cümlesinin sıfır tabanlı sırasıdır. `fade` 0–1 aralığındadır.
- `src/kapak.js` modülü `export function drawCover(g, { profile, palette, style })` dışa aktarır. Açılışın ana imgesini kullan, sahneyi y 1920'ye kadar çiz.
- Başlıca nesneleri y 180–1390 bandında tut. x ≥ 958 ve y ≥ 1200 bölgesine yüz ya da önemli nesne koyma. Y 1680 altı sakin kalsın. Her cümle ayrı görüntü ve her ölçü görünür bir hareket getirsin.
- Güvenilir bindirme şarkı adını, kapak künyesini, anlatımı, yazı bloğunu, seri künyesini ve kapanış logosunu çizer. Bunları sahnede tekrarlama. Şarkıda geçen özel adlar sahnede aynen kullanılabilir. Şarkı sözlerini yazma. Sahneye doğrulanmamış sayı veya olgu ekleme.
- Yalnız yerel, belirlenimci Canvas 2D çizimi. İçe aktarma, ağ isteği, DOM erişimi, tarayıcı deposu, işçi ve dinamik kod çalıştırma yok. Her modül 200 KB sınırında, her kare bağımsız çizilebilir olmalı.

- `aciklama` en çok 600 karakterlik tek satır Türkçe görsel betimlemedir. Sahnede görünen nesneleri, yerleşimi ve hareketi tarif et. Bu alan yayın alt metnine girdi olur.
