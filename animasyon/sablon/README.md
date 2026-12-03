# Bölüm şablonu

`yeni_bolum.py` bu ağacı kanalın `bolumler/` dizinine kopyalar ve `bolum.json`, sayfanın yerel `script/kanal.json` kopyası ve Montserrat dosyalarını ekler.

| Yol | Görev |
|---|---|
| `research/facts.json` | Araştırma ajanı doğrulanmış iddiaları ve kaynakları ekler |
| `script/narration.json` | Metin ajanı örnek cümleleri ve `baslik` alanını değiştirir |
| `stil/oneriler.json` | Stil önerilerini hazırlayan ajan üç yer tutucuyu değiştirir. İnsan `stil_sec.py` ile seçim yapar |
| `sahne.html`, `src/sahne-ana.js` | Opak sahne tuvali. `drawScene(g, { frame, profile, palette, style })` burada çalışır |
| `kapak-sahne.html`, `src/kapak-sahne-ana.js` | Opak kapak tuvali. `drawCover(g, { profile, palette, style })` yalnız görseli çizer |
| `src/sahne.js`, `src/kapak.js` | Sunucunun ajan çıktısından yazdığı iki modül |
| `bindirme.html`, `bindirme-kapak.html`, `src/bindirme.js` | Ayrı şeffaf katmanda sönme, anlatım, rozet, logo, künye ve kapak başlığı |
| `src/metin.js`, `src/yazi.js`, `src/kontrast.js`, `src/marka.js` | Metin yerleşimi, okunabilirlik ve kanal görünümü |
| `tools/gen_lines.mjs`, `src/plan.mjs` | Okuma ve ses zamanlaması, kare ızgarası, süre ve onay denetimi |
| `build.sh` | `check`, `kare <t…>`, `stil`, `proxy`, `cover`, `temizle` veya tam yapım |

İlk cümle üçüncü karede görünür. Rozet ilk kareden itibaren görünür ve 1,0–1,4 sn arasında sol üste küçülür. Kapanış künyesi sönmenin ardından yarım saniyede belirir. Kanalda `marka_paleti` varsa `yeni_bolum.py` bu alanı `script/kanal.json`'a kopyalar. BID künyesinde `zemin`, `krem` ve `kivilcim` kapanışın renklerini belirler. Kıvılcım 1,2 saniyede fitili yakar ve D'ye yaklaşık 12 piksel kala durup titreşir. `logo_svg` alanındaki yerel SVG yolu veya SVG metni çizilen işaretin yerini alır. Paletsiz bölümler varsayılan künyeyi kullanır.

Sahne girişleri dondurulmuş girdi kopyalarıyla bir `OffscreenCanvas` üzerinde çalışır. Video `frame` nesnesinde yalnız `t`, `sceneIndex` ve `fade` bulunur. `fade >= 1` olduğunda sahne çizilmez. İki giriş de `window.render(t)` ve `window.READY` sağlar. `.ajan-kodu` bulunan bölüm Chromium kafesinde açılır.

`bindirme_kur.py` ayrı bir dizine kanonik kod, Montserrat ve izinli bölüm verisi kopyalar. Şeffaf bindirme `window.TEXTS(t)` kutularını ve `lines.json` kaynaklı `window.DUR` değerini sağlar. Anlatım, rozet ve kapak başlığı kendi zemin panellerinde en az 7:1 kontrastla çizilir. Künye ve logo opak sönme zemini üzerinde belirir.

Yapım güvenilir `lines.json` süresinden `round(dur × fps)` kare hesaplar. FFprobe kare sayısını, boyutu ve fps'i iki ara dosyada da doğrular. FFmpeg düz alfa ile bindirir ve BT.709 H.264 ana kopyayı üretir. Kare, kapak, stil ve 2 fps proxy de iki katmanla hazırlanır. Stil örneği için sunucu özel bir çalışma dizininde `stil/secim.json` yazar. Kapak kipi ayrı sayfa girişleriyle seçilir.

Her `video.mjs` ve `still.mjs` çağrısını Lemo'nun Python ortamıyla çalışan `bekci.py` izler. `LEMO_DONE_SONRASI_SN` (varsayılan 60) ilk `done` satırından veya liderin arkasında canlı süreçler bırakarak çıkmasından sonraki süreyi, `LEMO_TOPLAM_SN` (varsayılan 3600) her render çağrısının toplam süresini belirler. Süre dolunca bekçi render grubuna TERM ve gerekirse 3 sn sonra KILL gönderir. Tamamlanmış bir ara dosya bulunsa bile `build.sh` çıkış 124 ile durur. Stüdyo ayrıca tüm araç çağrısını kendi dış zaman sınırıyla izler.

`DENEME=1 sh build.sh` sessiz ana kopyayı, kapağı, sahne videosunu ve temas sayfasını `review/` altında üretir. Normal yapımda stil ve metin onayı aranır. Sahne OCR'ı `review/sahne.mp4` ve `review/kapak-sahne.png` dosyalarını kullanır. Duman testi için güvenilir örnekler `review/bindirme-texts.json` ve `review/bindirme-ocr/` altında kalır. Çıkış dosyaları ve kodları [hat sözleşmesinde](../../beyin/hatlar/animasyon.md) yer alır.
