# Bölüm şablonu

`yeni_bolum.py` bu ağacı kanalın `bolumler/` dizinine kopyalar ve `bolum.json`, sayfanın yerel `script/kanal.json` kopyası ve Montserrat dosyalarını ekler.

| Yol | Görev |
|---|---|
| `research/facts.json` | Araştırma ajanı doğrulanmış iddiaları ve kaynakları ekler |
| `script/narration.json` | Metin ajanı örnek cümleleri ve `baslik` alanını değiştirir |
| `stil/oneriler.json` | Stil önerilerini hazırlayan ajan üç yer tutucuyu değiştirir. İnsan `stil_sec.py` ile seçim yapar |
| `index.html`, `src/main.js`, `src/zaman.js` | Bölüm sayfası, kare sözleşmesi ve zamanlama |
| `src/sahne.js` | Üretim ajanı geometrik örneğin yerine kodla çizilmiş bölüm sahnesini koyar. Gerekirse `src/` altına modül ekler. Sahne kancası `frame`, `profile`, `palette` ve seçilen stil kaydını alır |
| `src/metin.js`, `src/yazi.js` | Anlatım bloğu, satır kırma ve metin ölçümü |
| `src/marka.js` | Açılış rozeti ve kapanış künyesi. Üretim sırasında korunur |
| `src/kapak.js` | Aynı sahneden karakter başlıklı ayrı kapak |
| `tools/gen_lines.mjs`, `src/plan.mjs` | Okuma ve ses zamanlaması, kare ızgarası, süre ve onay denetimi |
| `build.sh` | `check`, `kare <t…>`, `stil`, `proxy`, `cover` veya tam yapım |

İlk cümle üçüncü karede görünür. Rozet ilk kareden itibaren görünür ve 1,0–1,4 sn arasında sol üste küçülür. Kapanış künyesi sönmenin ardından belirir. İleride yerel bir SVG yolu veya SVG metni `script/kanal.json > logo_svg` ile eklenebilir.

`DENEME=1 sh build.sh` ücretli ses olmadan şablonun sessiz ana kopyasını, kapağını ve temas sayfasını üretir. Gerçek bölüm için stil ve metin onayı aranır. Çıkış dosyaları ve kodları [hat sözleşmesinde](../../beyin/hatlar/animasyon.md) yer alır.
