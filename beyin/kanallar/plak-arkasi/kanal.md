# Plak Arkası

Plak Arkası, [@plak.arkasi](https://www.instagram.com/plak.arkasi/) hesabı için tamamen kodla çizilmiş dikey videolar üretir. Her bölüm bilinen bir şarkının nasıl yazıldığını, hikâyesini ve anlamını Türkçe anlatır. Hedef kitle, zaten dinlediği şarkıların arkasındaki hikâyeyi merak eden Türkçe izleyicilerdir. Yaş ve demografi bilinmiyor. Kanal yalnız Instagram Reels için paket hazırlar. Paylaşımı ve şarkının Instagram kütüphanesinden eklenmesini kullanıcı yapar.

Kaynaklar: SliverStudio `AGENTS.md`, `CLAUDE.md` ve [marka belgesi](../../../kanallar/plak-arkasi/marka/BRAND.md), [kanal tanımı](../../../kanallar/plak-arkasi/kanal.json).

## Marka ve seri künyesi

- Ton, sakin ve merak uyandıran bir sinema anlatıcısıdır. Her şarkı türüne ve temasına uygun kendi çizim stilini ve paletini alır. Ayrı çizilen afiş kapağında şarkı adı ile sanatçı · yıl yer alır. Etiket `#plakarkasi`.
- Logo, kırmızı etiketli siyah plaktır. Cinzel 700 ile deliğin üstünde **PLAK**, altında **ARKASI** yazılıdır. Etiket `#c4472f`, yazı `#f3ead8`. `logo.js` ve `index.html`, `?fmt=avatar` ile 1080×1080 profil çizimini, `?fmt=end&bg=<hex>` ile 1080×1920 video sonunu verir. Kapanışta logo yaklaşık iki saniye tam görünür kalır. [Logo kodu ve kareleri](../../../kanallar/plak-arkasi/marka/logo/)
- Cinzel (The Cinzel Project Authors, 2020), IM FELL English Roman (Igino Marini, 2010) ve Archivo Variable (The Archivo Project Authors, 2020), **SIL Open Font License 1.1** lisanslıdır. Türkçe karakterler her fontta gözle kontrol edilir. [Fontlar](../../../kanallar/plak-arkasi/marka/kimlik/fonts/) · [s002 CREDITS](../../../kanallar/plak-arkasi/bolumler/s002-bohemian-rhapsody/CREDITS) · [s004 CREDITS](../../../kanallar/plak-arkasi/bolumler/s004-stairway-to-heaven/CREDITS)
- `PLAK ARKASI · No. 00X` künyesi bloğun alt kenarında ortalı, küçük, harf aralıklı ve stilin sönük mürekkebiyle basılır. `header.place` değeri `block-bottom`, `block` değeri `[40, 1400, 1000, 280]`, punto `24 px`, alt kenardan taban çizgisine uzaklık `26 px`, metinle arasındaki asgari boşluk `14 px`'dir. Taban çizgisi y 1654'tür. Bölümün `tools/gen_lines.mjs` betiği ölçüleri `script/series.json` olarak kopyalar. Ekrandaki numara yayın sırasını izler. [Seri künyesi](../../../kanallar/plak-arkasi/marka/kimlik/seri.json) · [Kararlar](kararlar.md)

## Kesin kurallar

- Görüntü tamamen kodla çizilir. Kaynaklı iddialar `research/facts.json` içinde tutulur ve ayrı bir ajan bağımsız doğrulama yapar.
- Bölüm şarkının gerçek vuruş haritasıyla zamanlanır. `timeline.json` tek zaman kaynağıdır. Format 1080×1920, 30 fps. Metin güvenli alanı x 60–940 ve y 180–1700, ana nesne bandı y 180–1390, sabit anlatım bloğu y 1400–1680, kapak kırpımı y 240–1680.
- Teslim videosunun tek sesi onaylı Türkçe anlatımdır. Müzik, şarkı ve efekt sesi yoktur. Şarkı sözü ekrana veya dosyaya yazılmaz, çevrilmez. Kullanıcı şarkı dosyasını yalnız yerel analiz ve önizleme için verir. Şarkılı önizleme `preview/` altında kalır.
- G1–G15 her bölümde uygulanır. Üretim ayrı bir ajanla yüksek eforla yürür. Bir denetim başarısız olduğunda video düzeltilir. Instagram paylaşımını kullanıcı yapar. [Üretim kılavuzu](uretim-kilavuzu.md)
