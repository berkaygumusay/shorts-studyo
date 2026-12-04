# Plak Arkası bölüm şablonu

Stüdyo yeni PA bölümünü kurarken `sha256.json` listesindeki dosyaları kopyalar ve özetlerini sınar. Liste, ortak BID sayfalarını ve yardımcılarını doğrudan `animasyon/sablon/` altından, seri ölçülerini ise marka kimliğinden alır. Paylaşılan bir kaynak veya bu şablonun çalışma dosyalarından biri değiştiğinde listedeki ilgili SHA-256 değerini de güncelle. `src/logo.js` marka çiziminin birebir kopyasıdır.

- `sahne.html` ve `kapak-sahne.html` kafeste çalışır. Ajan yalnız `src/sahne.js` ve `src/kapak.js` modüllerini üretir.
- Güvenilir bindirme ayrı bir dizinden açılır. Cümle düzenini, yayın numarasını, basım silmesini, sönmeyi, seri logosunu ve kapak başlığını çizer. Yazı tipleri `fonts/izinli.json` kaydından gelir. OFL lisansları yazı tipleriyle birlikte kurulur.
- Anlatım bloğunda aynı anda tek cümle görünür. Yeni cümle eskisinin yerine basılır (s004, 2026-11-17). Cümleler künyenin üstündeki tam alanda ortalanır ve üç satırı aşmaz. Ekrandaki cümleler 54–64 px aralığında en büyük ortak puntoyu kullanır. Kapanış 80–84 px kullanır. Aynı yarım vuruşluk silme cümle ve ekran değişimlerinde soldan sağa ilerler.
- `tools/gen_lines.mjs`, `script/narration.json` ve `timeline.json` dosyalarından zamanlamayı üretir. `script/series.json` ölçüleri ve `script/kunye.json` yayın numarasını taşır.
- `lines.json` satırlarında `t0` basım başlangıcı, `wipe_t1` basım bitişi, `t1` ise cümle devri veya ekran bitişidir. PA-2 bütçesi `t1 - t0` ile hesaplanır. `readcheck` silme sonundan devre kadar metnin tüm çıktı karelerinde tam göründüğünü doğrular. `textcheck` tam blok sınırlarını ve yarım vuruşluk geçiş dışındaki tek cümle kuralını denetler.

Kurulmuş bir bölümde `sh build.sh check` zamanlama, okuma, olgu ve sahne denetimlerini çalıştırır. `sh build.sh kare 0.8 3.8` örnek kareleri, `stil` üç öneri sayfasını, `cover` kapağı üretir. `temizle` sessiz yapım çıktılarını kaldırır. İç kiplerden `zamanlama` yalnız `lines.json` yazar, `proxy` hareket denetimi için 2 fps geçici render alır.

`sh build.sh` yeni bölümde `publish/final.mp4`, `publish/cover.jpg` ve `review/contact.jpg` üretir. `DENEME=1` onay ve ajan imzası olmadan aynı sessiz çıktıları sınar. Gerçek render testi yerel Chromium, ffmpeg, ffprobe ve Python ortamını kullanır.

```sh
PA_RENDER_TEST=1 node --test animasyon/sablon-pa/tests/render.test.mjs
```
