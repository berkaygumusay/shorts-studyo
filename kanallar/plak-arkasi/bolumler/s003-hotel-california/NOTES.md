# Kapak ayrı çizildi (2026-11-18, alt agent): yazı bloğu ve künye yok, başlık ×1,10
Kullanıcı: kapaklarda ana tasarım kalsın, metinlerin geldiği boşluk kalksın, başlık bir tık büyüsün. `publish/cover.jpg` artık film karesi değil: `src/cover.js` (`index.html?cover=1`), `sh build.sh cover`. `src/main.js`'e yalnız `?cover=1` dalı eklendi (dönmez); film kodu değişmedi.
Çizim: aynı otel afişi; otel biraz büyük (kamera .94 → 1) ve aşağıda (taban y 1474). Blok yerine dünyanın kendisi devam eder: zemin bantları, yol ve kesik çizgi kâğıt kenarına kadar iner. Yol kapıda çıplak kâğıt, y 1640'tan sonra kalınlaşan mor çizgilerle geceye geçer (G4: altta geniş parlak koni yok). Başlık ×1,10 (ölçülen CALIFORNIA x 106–979, kâğıt kenarından 66/61 px; HOTEL üstü y 334).
Doğrulama: varsayılan URL'de 0,1 / 30,093 / 60,153 sn still'leri eski kodla piksel aynı (fark 0); `final.mp4` sha256 aynı; gen_lines, textcheck, beatcheck, factlint, readcheck exit 0.

# Künye numarası yayın sırasına geçti (2026-11-18, alt agent): No. 003 → No. 001
Kullanıcı kararı: ekrandaki künye yayın sırasını izler (001 Hotel California, 002 Bohemian Rhapsody, 003 Stairway to Heaven); klasör kodu `s003-…` üretim kimliğidir, değişmez. Kaynak: `script/texts.json` (`sig`) → `script/lines.json` (yedekle tek fark künye satırı; `events.json` bayt bayt aynı). Numara ayrıca `index.html` başlığı, `build.sh`, `src/film.js`, `src/hotel.js` yorumları, `CREDITS`, `STYLE_CHECK.md` başlığında güncellendi. Bu dosyadaki eski başlıklar, `INTRO_NOTES.md`, `script/v*/` ve `*.bak*` tarihçe olarak kaldı.
Teslim: `publish/final.mp4` 60,20 sn (1806 kare, `has_b_frames=0`, start 0, ilk pts n/30), `publish/cover.jpg` yenilendi. Ses PCM MD5 eski dosyayla aynı. Eski ve yeni numarayla render edilen 7 still'de künye bölgesi (x 336–746, y 1620–1669) dışında farklı piksel 0; teslim dosyalarında maskeli SSIM en düşük 0,99181 (kodlama farkı).
Kontroller (render sonrası ayrı ayrı): gen_lines 0 · textcheck 0 (ort. %4,8 / en çok %15,2) · beatcheck 0 · factlint 0 · readcheck 0 (27 OK, 0 BAD; 7 pass) · motioncheck 0 (durağan %0, 7 sn farkı en az %34) · voicecheck 0 (−14,0 LUFS, TP −2,2) · A/V koruması 0. Bu bölümün `build.sh`'i ara dosyaları silmez: `out/video.mp4`, `out/final_silent.mp4`, `out/contact`, `out/strips`, `out/cover` duruyor.

# Logo daha uzun (2026-11-18, alt agent): film son ölçüden sonra 2 vuruş uzadı, logo ~2 sn tam görünür
Kullanıcı (telefon testi): senkron iyi, logo doğru, ama logo biraz daha uzun kalsın. Ekrandaki metin, `fade.to`'ya kadar bütün zamanlama, logo çizimi ve ½ vuruşluk belirme aynı.
Teslim: `publish/final.mp4` 60,20 sn (görüntü 1806 kare = 60,20 sn; AAC 60,203 sn); h264 1080×1920 30 fps `has_b_frames=0` start 0 + tek AAC 48 kHz stereo (yalnız anlatım, sonu sessizlikle dolduruldu) start 0; 44,7 MB. `publish/cover.jpg` (kare 0,1). Logo: 57,736 → tam 58,143 → son 60,186 sn (son kare 60,167; tam görünür ≈ 2,06 sn, eskiden 0,41). Film sonu = ölçü sonu 58,549 + 2 vuruş (son iki vuruş ≈ 0,82 sn). Şerit: `review/render_v2/logo.jpg` (teslim dosyasından, `fade.to` − 0,2 sn'den son kareye 0,2 sn arayla).
**Ortak (üç film):**
- **Uzunluk (bar/vuruş, saniye yok):** `script/narration.json` `fade.tail_beats: 2` (+ `_tail` açıklaması). `src/timeline.js` yeni `filmEnd(TL, fade)` = `TL.at(1, 1 + TL.pos(TL.dur) + tail_beats)`; film (`src/film.js`) ve `tools/gen_lines.mjs` aynı fonksiyonu kullanır. `timeline.json` dokunulmadı. 2 vuruş üç tempoda da tam görünürlüğü ~2,0–2,1 sn yapıyor (1,5 vuruş ≈ 1,6–1,7 sn, 2,5 vuruş ≈ 2,4–2,5 sn: hedef 1,8–2,2 dışında).
- **film.js:** `END = TL.dur` (son ölçünün sonu) ve `DUR = filmEnd(...)` ayrıldı. Yeni uzunluğu yalnız `window.DUR`, render `clamp` ve `EV` süzgeci kullanır; sönme denetimi (`fade.to ≤ END`), kamera anahtarları (s002 `END + 1`, s004 `after(END, 1)`) ve cam olay süzgeci eski uca bağlı kaldı (s004'te `after(DUR,1)` uzasaydı sönme sırasındaki kamera kayması değişirdi; s004 `schedule.js` sönme ucunu `TL.dur − EMPTY_MIN`'den hesapladığı için `timeline.json dur` da bu yüzden değiştirilmedi). Logo çizimi, ½ vuruşluk belirme ve parıltı aynı: parıltı `pos(t) − pos(logo başı)` ile kaymaya devam ediyor (s003'te kuyruk karelerinde ölçüldü: 1 sn arayla ort. 0,22 gri ton fark, piksellerin ~%2,5'i > 4 ton; `freezedetect` ≥ 2 sn durağanlık bulmadı).
- **gen_lines:** `lines.json dur` = film sonu (ses izi bu uzunluğa sessizlikle doldurulur: `voice_track.py` tamponu + AAC/mux `-t`); sönme satırı artık logo başı → tam → son ve tam görünür süreyi yazar. `lines.json`'un `dur` dışındaki her alanı ve `events.json`'daki bütün olaylar (s002 270, s003 176, s004 306) yedekle birebir aynı (yalnız `dur` değişti).
- **Kontrol / araç değişiklikleri (ana oturum gözden geçirsin; G10):** hiçbir eşik değişmedi. (1) `build.sh`: kontak ve sönme şeridi zamanları `timeline.json dur` yerine `script/lines.json dur`'dan (s002, s003); s004'te `DURS` (proxy aralığı, AAC ve mux `-t`, kontak, şeritler) `gen_lines`'tan sonra `lines.json dur`'dan okunuyor — eskisi filmi son ölçünün sonunda keserdi. (2) `voicecheck` kuyruğu (`fade.t0` → son, < −50 dBFS), `motioncheck` penceresi (`fade.t0`'da biter) ve `blackdetect` sönme penceresi (`fade.t0` → son) zaten `fade.t0`'a bağlı: **değiştirilmedi**, yeni kuyruğu da kapsıyor (çalıştırıldı). `tools/voice_mux.sh`, `voice_track.py`, `voicecheck.py`, `motioncheck.py` dokunulmadı. (3) Logo yazıları TEXTS'te yine `pass:true` (marka kartı). **Ana oturum karar versin (kıl payı):** readcheck kuralıyla (harf/15 + 1,5) "PLAK ARKASI" 2,17 sn, "@plak.arkasi" 2,30 sn ister; tam görünür tutuş 2,02–2,11 sn (wordmark ~0,06–0,15 sn eksik), `fade.to`'dan (ilk görünüş) sona ise 2,46–2,54 sn (ikisi de yeter). (4) `tools/fill_timing.py` (s002, s004; çalıştırılmadı): `fade` bloğunu yeniden yazarken `tail_beats`/`_tail`'i de yazar (yoksa yeniden çalıştırınca uzama kaybolurdu). Eski `timeline.json dur` okuyan yardımcılar (build dışı, yalnız elle gözden geçirme): `s002/tools/review.sh`, `s003/tools/review.sh` — dokunulmadı.
- **`fade.to`'ya kadar görüntü aynı (ölçüldü):** aynı kodla `tail_beats` 0 ve 2 iken render edilen stiller piksel piksel aynı — s002 6,5 / 40,0 / 59,5 / 60,3 sn, s003 9,9 / 40,0 / 56,5 / 57,6 sn, s004 6,5 / 40,0 / 71,5 / 72,3 sn (s004'te son kamera anahtarı ile `fade.to` arası dahil); aynı ayarın iki render'ı da birebir (gürültü 0). Teslim dosyası eski dosyayla (0 → fade.to, 270×480 SSIM) en düşük s002 0,9976 · s003 0,9966 · s004 0,9972; farklı kare dizileri 60 karelik kapalı GOP sınırlarında bitiyor → kodlama farkı (nedeni ayrıca araştırılmadı; render işçi sınırı da kaydı). s002 kare 201 ve 1200: yeni bir still eski ve yeni kareye aynı uzaklıkta (40,7/40,7, 40,0/40,0 dB), bulanık farkta en çok 3,7 ton.
- Eski `final.mp4` + `cover.jpg` üzerine yazıldı (istenildiği gibi saklanmadı). Ara dosyalar silindi (`out/video.mp4`, `out/final_silent.mp4`, `out/contact`, `out/strips`, `out/cover`; s004'te build.sh siler). `build.sh` ayrıca `review/contact.jpg`, `review/strip_*.jpg`, `preview/sync_preview*.mp4`'ü yeniden üretti.
- Tutuş süreleri iki tanımla: vuruştan (tam görünür → film sonu, gen_lines) s002 2,12 · s003 2,04 · s004 2,03 sn (kılavuzdaki satır bunlar); kareye yuvarlanmış (tam görünür → son karenin bitişi) 2,11 · 2,06 · 2,02 sn.
- `review/render_v2/contact.jpg` dünkü (değişmedi, `fade.to`'dan önceki görüntü aynı); yeni kontak `review/contact.jpg` (build.sh).
- Kılavuz G5, §11, karar geçmişi (2026-11-18) ve `brand/BRAND.md` madde 5 güncellendi. Eski "son ~1 sn boş" ifadesi hâlâ şuralarda: kılavuz §2 (satır 51) ve §7 (satır 103), `brand/FORMATS.md`, `brand/kimlik/ANLATI-SABLONU.md` (2 yer), `workflow/sarki-bolumu.md` (adım 9) — brief yalnız G5/§11/BRAND'ı istediği için dokunulmadı.
**Bu bölüm — kontroller (render sonrası her biri ayrı çalıştırıldı):** gen_lines 0 · textcheck 0 (ort. %4,8 / en çok %15,2) · beatcheck 0 · factlint 0 · readcheck 0 (27 OK, 0 BAD; 7 pass) · motioncheck 0 (ölçülen 55,5 sn, durağan %0, 7 sn farkı en az %34) · voicecheck 0 (−14,0 LUFS, TP −2,2; ilk kelimeler ±4 ms; kuyruk 55,70 sn → son −180 dBFS) · A/V koruması 0 · blackdetect 0 (pencerede de yok) · freezedetect yok.

# Toplu yeniden render v2 (2026-11-17, alt agent): yeni blok yerleşimi + logo + A/V + punto + çizgi
Teslim: `publish/final.mp4` (58,56 sn; h264 `has_b_frames=0` start 0 + AAC 48 kHz stereo yalnız anlatım, start 0; 44,6 MB), `publish/cover.jpg` (kare 0,1). Gözden geçirme: `review/render_v2/contact.jpg`, `review/render_v2/logo.jpg`.
**Ortak (üç film):**
- **Logo (BRAND.md madde 5):** `src/logo.js` = `brand/logo/logo.js`'in kopyası (kaynak satırı başta; düzenlenmedi), `src/endlogo.js` yerleşim. `index.html?fmt=end` ile aynı çizim: plak R 300, x 540, **cy 790** (marka sayfasında H·0,43 = 826; 790'da @handle'ın altı y ≈ 1361 → görüntü alanının içinde, y 1390'ın üstünde; plağın üstü y 490), wordmark 74 px (x ≈ 260–814, y ≈ 1230–1285), @plak.arkasi 31 px (y ≈ 1333–1361). Başlangıç = `narration.json fade.to` vuruşu, **½ vuruşta** belirir (ease-out kübik; ≈ 0,41–0,43 sn, marka sayfasındaki 0,35 sn'ye en yakın yarım vuruş ızgarası), sona kadar durur; plağın parıltısı vuruşla kayar. Filmin kendi koyu zemininin üstüne çizilir (zemin yeniden boyanmaz). EV'ye `logo`/`logo_end` (½ vuruş ızgarasında, beatcheck görüyor). TEXTS: wordmark ve @handle **`pass:true`** (marka kapanış kartı; ~0,85 sn'lik boşlukta readcheck'in ~2,2 sn'lik okuma kuralını karşılayamaz — ana oturum gözden geçirsin). Yazı tipleri bölüm klasöründe (Cinzel, Archivo).
- **A/V:** eski final'lerde video `start_time` 0,0667, ilk pts 0,0667 (x264 B-kareleri, `has_b_frames=2`, edit list yok) → görüntü sesten 2 kare gerideydi. (1) Kodlamaya `-bf 0` (B-kare yok → kompozisyon kayması yok; dosyalar büyüdü — ölçülen eski → yeni: s002 42,7 → 57,0 MB, s003 36,7 → 44,6 MB, s004 61,3 → 83,3 MB; görüntü de değiştiği için artışın tamamı -bf 0'a yazılamaz; ort. bit hızı 6,1–9,1 Mb/sn, sınır 16). (2) `tools/voice_mux.sh` (ve s004 build.sh'teki eş adım): AAC önce ayrı ADTS olarak kodlanıp kopyalanarak birleştiriliyor. Ölçüldü: AAC mux içinde kodlanınca paketleri −1024 örnekten başlıyor ve mp4 muxer (edit list yok) izleri +21,3 ms kaydırıyordu (kareler 0, 0,0547, 0,0880 …); ADTS ile 0, 1/30, 2/30 …, tık testinde ses örneği 1,000 sn'de. (3) build.sh yeni denetim: video start_time 0 ve ilk 4 pts = 0, 1/30, 2/30, 3/30 (eski dosyada çalıştırıldı: doğru şekilde başarısız). voice_mux.sh start_time ≠ 0 olan videoyu ve mux sonrası kayan pts'yi reddeder. Not: yerel `preview/sync_preview*.mp4` hâlâ mux içinde AAC kodluyor (yalnız yerel; ~21 ms).
- `lines.json` yedekle bayt bayt aynı; hiçbir kontrol eşiği değişmedi. Eski `publish/final.mp4` + `cover.jpg` oturum scratchpad'ine taşındı (`old_publish/<bölüm>/`).
**Bu bölüm:**
- **İnce çizgiler (rakel bıçakları):** 8,21 sn'deki sol kenar çizgisi, kapı itişi sırasında kemerleri yeniden mürekkepleyen tam sayfa sağa çekişin (`doorDark`, 3.3) rakel bıçağıydı (tam yükseklik, blok dahil). Ana oturumun ikinci isteğiyle **bütün tam sayfa çekişlerde** bıçak çizilmiyor (`blade: false`): doorDark (sağa, ~8,2), road (aşağı, ~9,8), walk (aşağı, ~19,9), stop (sola, ~26,0–26,4), room (yukarı, ~30,1), hall (sağa, ~35,4–35,8), night (aşağı, ~39,5), run (sola, ~46,0–46,4). Yırtık mürekkep cepheleri kalır. Teslim dosyasından çözülen 8,21 / 9,95 / 20,13 / 26,10 / 30,32 / 35,45 / 35,55 / 39,69 / 46,34 sn karelerinde çizgi yok. Dokunulmayan bıçaklar (tam sayfa değil): cümle baskısının blok içindeki dikey rakeli (her cümle değişiminde, blok yüksekliğinde; sahne çekişiyle aynı vuruşta basılan cümlelerde zaten yok) ve koridor sonundaki baskının küçük karanlık çekişi (16.1). İkinci build EXIT 0; bütün kontroller yeniden 0.
- **Punto (cümle başına):** 64 → 54 px arası, satırlar 816 px'e: s1a, s1b, s2a, s2b, s3b, s4a, s4b **64**; s3a **58**; s5b **56**; s5a **54**; kapanış 82. Künyeye en yakın 30,5 px.
- **Yolcu (yürüyüş):** h 330 px (ayaklar y 1372) → 375 px genişlikteki telefonda ≈ 115 px boy; siluet net okunuyor (render stilinde kontrol edildi).
- Yazı tipi: logo için `fonts/Cinzel.ttf` + `OFL-Cinzel.txt` (brand/logo/fonts'tan kopya), `index.html`'e Cinzel ve Archivo yüzleri eklendi; CREDITS güncellendi (eski "ses yok" satırı da düzeltildi).
- Kontroller: gen_lines 0 · textcheck 0 (ort. %4,9 / en çok %15,2) · beatcheck 0 · factlint 0 · readcheck 0 (27 OK) · motioncheck 0 (durağan %0, 7 sn farkı en az %34) · voicecheck 0 (−14,0 LUFS, TP −2,2; ilk kelimeler ±4 ms) · blackdetect 0 · freezedetect yok.

# Blok v2 (2026-11-17, alt agent): yazı bloğu y 1400–1680, görsel alanı y 180–1390
Kullanıcı Instagram Reels önizlemesinde bloğu fazla yukarıda, görüntüyü küçük buldu; blok 164 px indi (onaylı). Ekrandaki metin ve bütün zamanlama aynı.

**Sahneler:**
- Kapak/afiş: CAM0 s .82 → .94, otelin tabanı y 1352 (giriş afişindeki boyuta yakın), önünde yol ve ilk zemin basamağı; başlık aynı yerde (HOTEL y 335'ten). İtiş merkezi DIVE_C güneşe (540, 1236).
- Yol: ufuk y 900 → 980, yaklaşma ölçeği .13 → .15 (son adımda otel ~850 px geniş). Yürüyüş: kendi kamerası (ufuk y 800, ölçek .2 → .34), yolcu büyüdü (h 330, ayaklar y 1372).
- Çan: kadraj 74 px aşağı (çan ve tabela ortada, kemerler bloğa kadar). Kapı/kadın: s 1.34 → 1.5, kapı tabanı y 1250, yolcu h 420 ayakları y 1384.
- Oda: ayna şeridi [130, 236, 820, 304], masa y 1084 → 1262, natürmort ölçeği .9 → 1.12, yan kemerler büyüdü; itiş merkezi y 900.
- Koridor: kaçış noktası ZH y 730 → 830, koşucu y 1290 h 330 (sondaki baskı ve itiş zinciri ZH'den türediği için birlikte kaydı). Gece: s 1.12 → 1.26, otel tabanı ~1300.
- Gece gökyüzünde y 240–330'daki yıldız boşluğu (eski üst şerit) kaldırıldı.

**Kontrol değişiklikleri (ana oturum gözden geçirsin; G10):** yalnız onaylı yeni geometri kodlandı, başka hiçbir eşik değişmedi.
- `tools/textcheck.mjs`: `SAFE` y0 260 → 180, y1 1500 → 1700 (x 60–940 aynı). Künye denetimi bloğu `script/series.json`'dan okur (y 1400–1680).
- `tools/motioncheck.py`: varsayılan bant `--y0` 330 → 180 **ve** `--y1` 1220 → 1390 (y1 de eski bloğu kodluyordu; brief yalnız y0'ı adlandırıyordu, bu yüzden ayrıca bildiriliyor). Eşikler aynı. Video gerektirir; bu turda çalıştırılmadı (render yok).
- `brand/kimlik/seri.json`: `header.block` [40, 1236, 1000, 280] → [40, 1400, 1000, 280]; `gen_lines.mjs` kopyaladı (`script/series.json`), `lines.json` yedekle bayt bayt aynı.
- Film içi koruyucular: `BLOCK` ve `TEXT_Y1` 1500 → 1700 (künye kutusunun güvenli alan sınırı); 1516/1236 sabitleri `BLOCK`'tan türetildi.
**Zaman:** `timeline.json`, `script/*.json` dokunulmadı; sayfadaki `window.EV` yedekle birebir aynı (268/174/304 olay), dolayısıyla `events.json` geçerli. `KUNYE`: y 1490 → 1654, lift/clear aynı.
**Gözden geçirme:** `review/blok_v2/contact.jpg` (ekran başına bir kare), `before_after.jpg` (önce | sonra, aynı anlar), `cover.jpg` (kare 0,1 + 3:4 bant + Instagram örtüsü). Tam video render edilmedi; `publish/` dokunulmadı (toplu render sonra).

# Round 7 (v8, 2026-11-16, üretim agent'ı): G13 tek cümle, G14 cümle başına görüntü, G4/G5 kapandı
v7 yedeği `script/v7/` altında: src/, narration.json, texts.json, scenes.json, build.sh, gen_lines.mjs, final_v7.mp4. Tam render: 1 (`out/build_v8.log`).

## Ne değişti
- **G13:** blokta aynı anda tek cümle durur. İki satır birlikte, yarım vuruşluk tek bir rakel çekişiyle basılır: önünde eski cümle, arkasında yeni. Sahnenin tam sayfa çekişi aynı vuruşta başlıyorsa blok o rakele biner.
  - Metin, id ve facts v7 ile aynı. gen_lines'taki TEXT kontrolü bunu `script/v7/narration.json` ile programla karşılaştırır.
  - Şema: her satır `slot: "s1"`, iki satır aynı bar/beat'te; `fade.from` 18.1,5.
- **Punto:** 54 px (Archivo wdth 75 / 700, kâğıt rengi), kapanış 80 px ("Ya çıkmak?" şeftali). Satırlar x 528'de ortalı, en geniş satır ≤ 816 px (x 120–936); blokta dikey ortalı.
- **G4:** blok y 1236'dan kâğıt kenarına kadar düz koyu mürekkep; bloğun altında hiçbir şekil kalmadı.
- **G5:** v7'deki şerit sönmesinin yerine koyu mürekkebin (PAL.near) saydam bir sırı geldi.
  - Süre 18.1,5 → 18.4 (2,03 sn), ease in-out. Bütün değerler birlikte koyulaşır.
  - Altındaki baskı 16.1'den beri afişin karanlık yüzü. İtiş sönme boyunca kapıya doğru sürdüğü için hareketsiz, başlıksız bir ara kare yok.
  - 18.4'ten sona kadar 0,81 sn düz koyu zemin kalır (logo alanı).
  - STYLE_CHECK'te bilerek esnetilen kural olarak yazıldı; filmdeki tek alpha rampası bu.
- **Kod:**
  - `src/film.js`: sahne tablosu cümle başlangıçlarından türetilir.
  - `hotel.js` drawHotel'e eklenenler: view (ekran uzayında itiş), lit (odalar), ringInk (kemerleri yeniden mürekkepleme), sunDrop (güneşin batışı), typeClip (başlık künyenin altına kayar).
  - `interior.js` drawParty'ye view eklendi.
- **texts.json:**
  - Başlık kapak kadrajında 2.1'e kadar okunur. Sonra itişte yalnız bütünüyle görünürken `pass:true` bildirilir (Bohemian v2 yolu).
  - Künye 18.1,5'te biter. plaque2 5.3,5–7.1,5, plaque3 9.1–10.2; gece sahnesindeki küçük tabela `sign9` pass.

## Cümle / zaman tablosu
Okuma gereği = boşluksuz harf / 15 + 1,5 sn, cümle basıldıktan sonra; basılma = t0 + ½ vuruş.

| cümle | başlangıç | bitiş | basıldı | gereken | ekranda | oran |
|---|---|---|---|---|---|---|
| s1a | 0.41 | 5.69 | 0.81 | 4.70 | 4.88 | ×1.04 |
| s1b | 5.69 | 9.75 | 6.10 | 3.57 | 3.66 | ×1.03 |
| s2a | 9.75 | 14.66 | 10.16 | 4.30 | 4.50 | ×1.05 |
| s2b | 14.66 | 19.93 | 15.06 | 4.50 | 4.87 | ×1.08 |
| s3a | 19.93 | 26.03 | 20.34 | 5.30 | 5.69 | ×1.07 |
| s3b | 26.03 | 30.12 | 26.45 | 3.57 | 3.66 | ×1.03 |
| s4a | 30.12 | 35.41 | 30.52 | 4.77 | 4.89 | ×1.03 |
| s4b | 35.41 | 39.49 | 35.82 | 3.43 | 3.67 | ×1.07 |
| s5a | 39.49 | 45.99 | 39.89 | 5.90 | 6.10 | ×1.03 |
| s5b | 45.99 | 52.06 | 46.39 | 5.30 | 5.67 | ×1.07 |
| s6a | 52.06 | 55.70 | 52.46 | 2.90 | 3.24 | ×1.12 |

Sönme 55,705 → 57,736 sn; boş koyu zemin 57,736 → 58,549 sn (0,81 sn).

## Görüntü listesi
Her satır: cümle → görüntü → olaylar.
1. **s1a:** afiş (kapak karesi 0,1 aynı). 1.1–2.1 yavaş aşağı kayma; 1.2,5 CALIFORNIA kayar; 2.1 ikinci sarsıntı ve güneş parlar; 2.1'den kapıya itiş başlar, başlık künyenin altına kayar.
2. **s1b:** kapı yakın planı (itiş ×2,25'e kadar sürer). 3.1–3.3 güneş batar; 3.3 kemerler sağa çekişle gece mavisine yeniden mürekkeplenir, odalar söner.
3. **s2a:** gece çöl yolu. Aşağı çekiş; her vuruşta bir adım yaklaşma; kâğıt halkalar; 5.1'den odalar yarım vuruşta bir yanar.
4. **s2b:** çan ve tabela. 5.3 kamera çana çıkar; 5.3,5 HOTEL CALIFORNIA basılır; çan her vuruşta sallanır, ses halkaları; 6.1 ve 7.1 kamera adımı.
5. **s3a:** yorgun yolcu (arkadan) uzaktaki ışığa yürür. Her vuruşta bir adım; yol çizgileri akar; kamera yaklaşır; 8.1 halkalar; 8.3 ışık parlar.
6. **s3b:** kapıda mumlu kadın. Yolcu soldan iki adımla gelir, 9.3'te durur; 9.2 kadın basılır; 9.3–10.1 mum parlar.
7. **s4a:** aynalı tavan ve pembe şampanya. Yukarı çekiş; 10.3 yansıma; 10.4, 11.2 ve 11.3,5'te kadeh dolar; yavaş itiş.
8. **s4b:** mumlu sıcak koridorda yolcu koşar. Üç mürekkepli sağa çekiş; yarım vuruşta bir kemer; 12.3 koridor sonundaki güneş parlar.
9. **s5a:** otelin gece ışıkları ve palmiyeler. Aşağı çekiş; odalar yarım vuruşta yanıp söner; yanal kaydırma; 14.1 bütün odalar yanar; 14.3 çan kulesine tilt; 15.1 güneş parlar.
10. **s5b:** koridor sonunda afiş baskısı (gül/mor yeniden mürekkepleme). Yolcu koşup 16.1'de varır; 16.1 baskı rakelle karanlık yüzüne çevrilir; 16.3 geri adım; 17.1 yeniden yaklaşır.
11. **s6a:** kamera karanlık baskıya girer, yolcu afişin yolundan kapıya yürür; itiş sönme içinde sürer.

## Kontrol değişiklikleri (ana oturum gözden geçirsin)
- **`tools/gen_lines.mjs`:** Bohemian v2 düzeni alındı: SHORT, LONGHOLD, END, SLOT/ROLE, ROWS (satırlar birlikte basılır), LONG. Karakter/12 + 1 formülü ve EARLY kaldırıldı; TEXT (metin v7 ile aynı) eklendi.
- **`build.sh`:** render'dan sonra motioncheck çalışıyor (varsayılan eşikler). `strip_block.jpg` artık 11 cümlenin hepsini gösteriyor. Blackdetect penceresi v7'deki gibi.
- **TEXTS:** başlık 2.1'den sonra pass. Bu yalnız güvenli alandan muaf tutar, çakışmadan değil.

## Kontroller (tam `sh build.sh`, exit 0)
```
lines.json: 18 satır · anlatım 11 cümle, 79 kelime, 1.35 kelime/sn
ızgara harita timeline.json (1/2 vuruş, ±0.001) · ızgara dışı: 0
kaynaksız sayı: 0
metin alanı: ortalama %4.8 · en yüksek %12.5 (kare alanına oran)
güvenli alan ihlali: 0 · çakışma: 0
blackdetect (outside the fade window from 55.704671 s): 0  | in the fade window: none
freezedetect: no frozen stretch ≥ 2 s
motioncheck: ölçülen 55.5 sn · durağan pay %2 · en uzun durağan 0.5 sn · 7 sn pencerede en düşük fark %37 · ihlal 0
EXIT 0
```
- readcheck: 27 OK, 0 BAD, 5 pass.
- ffprobe: 1080×1920, yuv420p tv bt709, 1756 kare, 58,53 sn; ses akışı yok.

## G1–G14
| # | Durum |
|---|---|
| G1 | ✓ başlık → tarihçe → hikâye → anlam → kapanış |
| G2 | ✓ metin değişmedi (TEXT kontrolü) |
| G3 | ✓ blok sabit ve opak, 54 px; görüntü y 330–1220 |
| G4 | ✓ bloğun altı düz koyu |
| G5 | ✓ döngü yok; 2,03 sn sır sönmesi, her şey birlikte koyulaşır; itiş sönme içinde sürer; son 0,81 sn boş |
| G6 | — 18 ölçüye sığdı |
| G7 | ✓ cümle tablosu film kodundan önce |
| G8 | — harita ana oturumdan, dokunulmadı |
| G9 | ✓ kodlama denetimleri geçti |
| G10 | ✓ kontrol gevşetilmedi; pass yalnız itişteki başlık ve iki küçük tabela |
| G11 | ✓ söz yok |
| G12 | kısmen: 0,5 sn still dizisi ve şeritler incelendi. Film tam hızda izlenmedi, önizleme dinlenmedi, bu turda fact-check yapılmadı (metin değişmedi). |
| G13 | ✓ tek cümle, oran ×1,03–×1,12, boşluk yok |
| G14 | ✓ 11 görüntü, her ölçüde olay; motioncheck ihlal 0 |

## Bilinen açıklar
- Görüntü 9 (otelin gece ışıkları) cephe olarak kapak ve kapı kadrajlarına benziyor; farkı oda ışıkları, kaydırma ve tilt.
- Görüntü 5'teki yolcu küçük ve koyu.
- İtişin sonunda (≈ 55,2–55,7 sn) baskının üst kenarı birkaç kare ince bir çizgi bırakıyor.
- Sönmede çıplak kâğıt cephe en açık değer olarak kalıyor, ama diğerleriyle aynı hızda koyulaşıyor.
- Kılavuz ve ANLATI-SABLONU bölüm klasörü dışında; dokunulmadı.

---
