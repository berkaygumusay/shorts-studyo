# Marka — Plak Arkası (@plak.arkasi)

- **Hesabın odağı:** bilinen şarkıların hikâyesi ve anlamı; her video bir şarkı. (İleride "Filmlerin / Kitapların Hikâyeleri" serileri açılabilir; şimdilik kapsam yalnız şarkılar.)
- **Vaat:** "Bu şarkıyı bin kez dinledin; aslında neyi anlattığını 50 saniyede gör."
- **Instagram:** görünen ad "Plak Arkası", kullanıcı adı `@plak.arkasi` (kullanıcı kararı 2026-11-17; "Şarkıların Hikâyeleri" adlı hesaplar dolu olduğu için eski çalışma adı bırakıldı). Etiket: `#plakarkasi` · **Dil:** Türkçe. s002–s004 `final.mp4` ve kapakları yeni künyeyle ("PLAK ARKASI · No. 00X", blok içinde) 2026-11-17'de yeniden render edildi.
- **Ton:** sakin, sinema anlatıcısı; abartısız, merak uyandıran; izleyiciye "gelin birlikte bakalım" diyen. Ünlem ve tıklama tuzağı yok.
- **Görsel kimlik:** sabit şablon yok. **Her şarkı kendi çizim stilini ve paletini alır**; stil şarkının türünden ve temasından seçilir (biçim = içerik). Hesabı tanınır kılan şeyler:
  1. Ortak künye: "PLAK ARKASI · No. 00X", yazı bloğunun içinde alt kenarda, küçük ve sönük (yer ve boyut `brand/kimlik/seri.json`; 2026-11-17'ye kadar üstte, y ≈ 290'da şeritti).
  2. Her bölümün afiş gibi bir kapağı (şarkı adı + sanatçı · yıl); profil ızgarası bir afiş duvarı gibi görünür.
  3. Sabit anlatı: başlık → tarihçe → anlam → döngü (`brand/kimlik/ANLATI-SABLONU.md`).
  4. Her şey kodla çizilir; videoda yalnız Türkçe anlatım sesi var, şarkıyı kullanıcı Instagram'da ekler.
  5. **Logo (kullanıcı kararı 2026-11-17):** kırmızı etiketli siyah plak; etikette deliğin üstünde "PLAK", altında "ARKASI" (Cinzel 700, etiket #c4472f, yazı #f3ead8). Kod `brand/logo/` (`logo.js`, `index.html`; `?fmt=avatar` 1080×1080 profil, `?fmt=end&bg=<hex>` 1080×1920 video sonu, 0,35 sn'de belirir, altında "PLAK ARKASI" + @plak.arkasi). Hazır kareler: `brand/logo/plak-arkasi_profil.jpg`, `plak-arkasi_video-sonu.jpg`. GPT ile üretilen iki deneme (`brand/logo/gpt/`) yalnız kıyas içindi, kullanılmaz. s002–s004'ün son vuruşunda logo var (2026-11-17 toplu render): bölümde `src/logo.js` (bu dosyanın kopyası) + `src/endlogo.js` (plak R 300, cy 790 — @handle görüntü alanında, y ≤ 1361; `fade.to` vuruşunda ½ vuruşta belirir). 2026-11-18 (kullanıcı): logo **~2 sn tam görünür kalır** — film son ölçüsünden sonra tam vuruşlarla uzar (`narration.json fade.tail_beats`, s002–s004'te 2 vuruş), plağın parıltısı bu sürede de kayar.
- **Yazı:** stil başına seçilir; diskteki aileler `brand/kimlik/fonts/` (Archivo VF, Cinzel, IM Fell). Türkçe karakterler (İ, ı, ş, ğ, â) her fontta gözle kontrol edilir.
- **Süre:** şarkının sözsüz girişine sığacak kadar (genelde 45–60 sn) · **Format:** 1080×1920, 30 fps.
- **Güvenli alan:** x 60–940, y 180–1700 (yazı x 940'ın sağına geçmez); yazı bloğu y 1400–1680, görüntünün ana öğeleri y ≈ 180–1390; kapak 3:4 bandı y 240–1680 (2026-11-17, Instagram önizlemesine göre).
- **Açıklama (caption):** bir kanca cümlesi + "Biliyor muydunuz?" maddeleri + şarkı künyesi + Kaynaklar + 5–8 etiket.
- **Atıf:** gerekmez. Motor lemo-opuscar (kod MIT, demo filmleri CC BY 4.0); lisansa göre kütüphaneyle yapılan filmler bizimdir, atıf istenmez (`engine/lemo-opuscar/README.md` › Licence). Demo filmlerinden ve karelerinden bir şey kullanılırsa atıf gerekir; kullanmıyoruz.
- **Yapılmayanlar:** şarkı sözü yazmak/çevirmek, müzik üretmek, sanatçı fotoğrafı ya da albüm kapağı kullanmak, kaynaksız bilgi.
