# Kapak ayrı çizildi (2026-11-18, alt agent): yazı bloğu ve künye yok, başlık ×1,10
Kullanıcı: kapaklarda ana tasarım kalsın, metinlerin geldiği boşluk kalksın, başlık bir tık büyüsün. `publish/cover.jpg` artık film karesi değil: `src/cover.js` (`index.html?cover=1`), `sh build.sh cover`. `src/main.js`'e yalnız `?cover=1` dalı eklendi (dönmez); film kodu değişmedi.
Çizim: aynı opera cephesi, ev kamerası ×1,10 yakın (başlık, kadran, perde birlikte büyür; ölçülen başlık ×1,10, x 125–969, y 619–816). Blok yerine sahne önü kodla kuruldu: dokuz ayak lambasının altında dokuz altın yelpazeli lake alınlık, pilastr kaideleri, üç basamak, perdenin ve aralığın ışığını alan cilalı zemin.
Doğrulama: varsayılan URL'de 0,1 / 31,504 / 62,974 sn still'leri eski kodla piksel aynı (fark 0); `final.mp4` sha256 aynı; gen_lines, textcheck, beatcheck, factlint, readcheck exit 0. Zayıf nokta: cephenin dış çizgileri kare kenarına ~18 px yaklaşıyor (yazı değil).

# Logo daha uzun (2026-11-18, alt agent): film son ölçüden sonra 2 vuruş uzadı, logo ~2 sn tam görünür
Kullanıcı (telefon testi): senkron iyi, logo doğru, ama logo biraz daha uzun kalsın. Ekrandaki metin, `fade.to`'ya kadar bütün zamanlama, logo çizimi ve ½ vuruşluk belirme aynı.
Teslim: `publish/final.mp4` 63,02 sn (görüntü 1890 kare = 63,00 sn; AAC 63,019 sn); h264 1080×1920 30 fps `has_b_frames=0` start 0 + tek AAC 48 kHz stereo (yalnız anlatım, sonu sessizlikle dolduruldu) start 0; 57,2 MB. `publish/cover.jpg` (kare 0,1). Logo: 60,465 → tam 60,889 → son 63,007 sn (son kare 62,967; tam görünür ≈ 2,11 sn, eskiden 0,42). Film sonu = ölçü sonu 61,312 + 2 vuruş (son iki vuruş ≈ 0,85 sn). Şerit: `review/render_v2/logo.jpg` (teslim dosyasından, `fade.to` − 0,2 sn'den son kareye 0,2 sn arayla).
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
**Bu bölüm — kontroller (render sonrası her biri ayrı çalıştırıldı):** gen_lines 0 · textcheck 0 (ihlal 0, çakışma 0, künye 0; ort. %6,1 / en çok %16,7) · beatcheck 0 (ızgara dışı 0) · factlint 0 · readcheck 0 (20 OK, 0 BAD; 6 pass) · motioncheck 0 (ölçülen 58,5 sn, durağan %2, en uzun 1,0 sn, 7 sn farkı en az %29) · voicecheck 0 (1 iz aac 48 kHz 2 kanal; −14,0 LUFS, TP −2,2; ilk kelimeler ±4 ms; kuyruk 58,75 sn → son −180 dBFS) · A/V koruması 0 (video start 0, has_b_frames 0, ilk pts 0/0,0333/0,0667/0,1000, ses start 0, renk etiketi tamam, elst yok) · blackdetect sönme dışı 0 (pencerede 59,63) · freezedetect yok.

# Toplu yeniden render v2 (2026-11-17, alt agent): yeni blok yerleşimi + logo + A/V + punto
Teslim: `publish/final.mp4` (61,33 sn; h264 1080×1920 30 fps `has_b_frames=0` start 0 + AAC 48 kHz stereo yalnız anlatım, start 0; 57,0 MB), `publish/cover.jpg` (kare 0,1). Gözden geçirme: `review/render_v2/contact.jpg` (final.mp4'ten 12 kare), `review/render_v2/logo.jpg` (son 1 sn, 0,1 sn arayla).
**Ortak (üç film):**
- **Logo (BRAND.md madde 5):** `src/logo.js` = `brand/logo/logo.js`'in kopyası (kaynak satırı başta; düzenlenmedi), `src/endlogo.js` yerleşim. `index.html?fmt=end` ile aynı çizim: plak R 300, x 540, **cy 790** (marka sayfasında H·0,43 = 826; 790'da @handle'ın altı y ≈ 1361 → görüntü alanının içinde, y 1390'ın üstünde; plağın üstü y 490), wordmark 74 px (x ≈ 260–814, y ≈ 1230–1285), @plak.arkasi 31 px (y ≈ 1333–1361). Başlangıç = `narration.json fade.to` vuruşu, **½ vuruşta** belirir (ease-out kübik; ≈ 0,41–0,43 sn, marka sayfasındaki 0,35 sn'ye en yakın yarım vuruş ızgarası), sona kadar durur; plağın parıltısı vuruşla kayar. Filmin kendi koyu zemininin üstüne çizilir (zemin yeniden boyanmaz). EV'ye `logo`/`logo_end` (½ vuruş ızgarasında, beatcheck görüyor). TEXTS: wordmark ve @handle **`pass:true`** (marka kapanış kartı; ~0,85 sn'lik boşlukta readcheck'in ~2,2 sn'lik okuma kuralını karşılayamaz — ana oturum gözden geçirsin). Yazı tipleri bölüm klasöründe (Cinzel, Archivo).
- **A/V:** eski final'lerde video `start_time` 0,0667, ilk pts 0,0667 (x264 B-kareleri, `has_b_frames=2`, edit list yok) → görüntü sesten 2 kare gerideydi. (1) Kodlamaya `-bf 0` (B-kare yok → kompozisyon kayması yok; dosyalar büyüdü — ölçülen eski → yeni: s002 42,7 → 57,0 MB, s003 36,7 → 44,6 MB, s004 61,3 → 83,3 MB; görüntü de değiştiği için artışın tamamı -bf 0'a yazılamaz; ort. bit hızı 6,1–9,1 Mb/sn, sınır 16). (2) `tools/voice_mux.sh` (ve s004 build.sh'teki eş adım): AAC önce ayrı ADTS olarak kodlanıp kopyalanarak birleştiriliyor. Ölçüldü: AAC mux içinde kodlanınca paketleri −1024 örnekten başlıyor ve mp4 muxer (edit list yok) izleri +21,3 ms kaydırıyordu (kareler 0, 0,0547, 0,0880 …); ADTS ile 0, 1/30, 2/30 …, tık testinde ses örneği 1,000 sn'de. (3) build.sh yeni denetim: video start_time 0 ve ilk 4 pts = 0, 1/30, 2/30, 3/30 (eski dosyada çalıştırıldı: doğru şekilde başarısız). voice_mux.sh start_time ≠ 0 olan videoyu ve mux sonrası kayan pts'yi reddeder. Not: yerel `preview/sync_preview*.mp4` hâlâ mux içinde AAC kodluyor (yalnız yerel; ~21 ms).
- `lines.json` yedekle bayt bayt aynı; hiçbir kontrol eşiği değişmedi. Eski `publish/final.mp4` + `cover.jpg` oturum scratchpad'ine taşındı (`old_publish/<bölüm>/`).
**Bu bölüm:**
- **Punto (cümle başına):** her cümle 64 → 54 px arasında kendi satırlarının 800 px'e sığdığı en büyük punto (`MIN_SIZE 54`, `MAX_SIZE 64`; künye boşluğu kuralı aynen). Sonuç: s1a, s1b, s2b, s3a, s3b, s4a, s4b, s5a, s5b **64 px**; s2a **54 px** ("Queen bu şarkıyı 1975’te yayımladı; sözünü" 54'te 795 px); kapanış 84. Künyeye en yakın 28,0 px (kural ≥ 14), lift 0.
- Kontroller (render sonrası, tek tek): gen_lines 0 · textcheck 0 (ihlal 0, çakışma 0, künye 0; metin alanı ort. %6,2 / en çok %16,7) · beatcheck 0 (ızgara dışı 0) · factlint 0 · readcheck 0 (20 OK, 0 BAD) · motioncheck 0 (durağan %2, en uzun 1,0 sn, 7 sn farkı en az %29) · voicecheck 0 (−14,0 LUFS, TP −2,2; ilk kelimeler vuruştan −1…+4 ms) · blackdetect sönme dışı 0 · freezedetect yok.

# Blok v2 (2026-11-17, alt agent): yazı bloğu y 1400–1680, görsel alanı y 180–1390
Kullanıcı Instagram Reels önizlemesinde bloğu fazla yukarıda, görüntüyü küçük buldu; blok 164 px indi (onaylı). Ekrandaki metin ve bütün zamanlama aynı.

**Sahneler:**
- Tiyatro cephesi (`theatre.js`): taç HUB y 556 → 470 (taç tepesi 264), oyma ad ENT 626–896 → 540–810, başlık taban çizgileri 728/826 → 642/740, QUEEN · 1975 y 872 → 786; sahne ağzı 904–1196 → 818–1360 (perde 292 → 542 px, giriş afişindeki oran), ön sahne LIP 1222 → 1386. Program şeridi perdenin ortasında.
- Sahne içi: tam itiş S_IN 4.3 → 2.66 (ağız tabanı bloğun altında); sahne ile ekran arasına sabit bir çerçeve adımı (×1.1, figürlerin zemini y 1360) eklendi: insanlar bloğun hemen üstünde durur, sahne yüksek alanı doldurur.
- Ev kamerası anahtarları yeni yerleşime göre: perde yakını wy 1150 → 1190, taç kadrajı s 2.2 → 2.5 (taç ~1030 px, oyma ad bloğun altında kalır, yarım harf görünmez), perde/ön sahne wy 1000 → 980. Perde arkasındaki gölgeler 165 → 220 px.

**Kontrol değişiklikleri (ana oturum gözden geçirsin; G10):** yalnız onaylı yeni geometri kodlandı, başka hiçbir eşik değişmedi.
- `tools/textcheck.mjs`: `SAFE` y0 260 → 180, y1 1500 → 1700 (x 60–940 aynı). Künye denetimi bloğu `script/series.json`'dan okur (y 1400–1680).
- `tools/motioncheck.py`: varsayılan bant `--y0` 330 → 180 **ve** `--y1` 1220 → 1390 (y1 de eski bloğu kodluyordu; brief yalnız y0'ı adlandırıyordu, bu yüzden ayrıca bildiriliyor). Eşikler aynı. Video gerektirir; bu turda çalıştırılmadı (render yok).
- `brand/kimlik/seri.json`: `header.block` [40, 1236, 1000, 280] → [40, 1400, 1000, 280]; `gen_lines.mjs` kopyaladı (`script/series.json`), `lines.json` yedekle bayt bayt aynı.
- Film içi koruyucular: `BLOCK` ve `TEXT_Y1` 1500 → 1700 (künye kutusunun güvenli alan sınırı); 1516/1236 sabitleri `BLOCK`'tan türetildi.
**Zaman:** `timeline.json`, `script/*.json` dokunulmadı; sayfadaki `window.EV` yedekle birebir aynı (268/174/304 olay), dolayısıyla `events.json` geçerli. `KUNYE`: y 1490 → 1654, lift/clear aynı.
**Gözden geçirme:** `review/blok_v2/contact.jpg` (ekran başına bir kare), `before_after.jpg` (önce | sonra, aynı anlar), `cover.jpg` (kare 0,1 + 3:4 bant + Instagram örtüsü). Tam video render edilmedi; `publish/` dokunulmadı (toplu render sonra).

# v2 (2026-11-16, production agent) — G13 one sentence at a time, G14 a picture per sentence
v1 is kept in `script/v1/` (src/, narration.json, texts.json, build.sh, gen_lines.mjs, fill_timing.py, NOTES_v1.md, final_v1.mp4, contact_v1.jpg).

## User feedback → what changed
1. "Texts stay too long" (G13). The block now holds **one sentence at a time**; it prints in a quarter beat (a symmetric split from the axis: inside the opening the fresh card + the new sentence, outside the old one) and is replaced as soon as its reading time is done. Reading time = nonspace/15 + 1.5 s after it has fully printed (the readcheck rule, the only one: gen_lines' chars/12 + 1 formula removed). Hold ≤ 1.3 × need (rounded up to the half beat), no empty card between sentences, changes on beats/half beats (no bar-start rule).
2. "The same picture stays too long" (G14). **11 sentences → 11 pictures**, one house camera that never cuts (pushes, a tilt, the dolly through the seam) and a stage camera inside that cuts twice, each hidden under light (10.4 opera flash, 14.1 light cut), an event in every bar, figures that step, turn, walk, reach, raise fists, bow.

## Data / checks changed (main-session review)
- `script/narration.json`: timing only (text/ids/facts asserted identical to `script/v0/narration.approved.json` by `tools/fill_timing.py`): every line `slot: "s1"`, rows printed together (same bar/beat), new starts (table below). `script/texts.json`: title/artist/year timed 1.1 → 2.2 (cover framing), again 17.3 → 18.2 (`*_b`).
- `tools/gen_lines.mjs` (v2 checks): SHORT, **LONGHOLD**, END (= next start / fade start), SLOT/ROLE, ROWS (spell, ≤ 2, printed together), LONG > 16 words; EARLY and the chars/12 formula removed; prints the sentence table.
- `build.sh`: **`python3 "$ROOT/tools/motioncheck.py" "$HERE"`** after freezedetect (default thresholds, not changed). `strip_block.jpg` now shows all 11 sentences (was only the b sentences).
- beatcheck coverage: v1 emitted each row's print end to EV; v2 emits each sentence's start and end only. The quarter-beat print end (start + 0.25 beat) is therefore off the half-beat grid and NOT seen by beatcheck (it is a 0.2 s opening animation).
- Type: narration Archivo condensed **500**, −0.8 px tracking, **54 px** (the widest row "Queen bu şarkıyı 1975’te yayımladı; sözünü" = 795 px ≤ 800 px centred on the axis; 600 weight did not fit at 54). Closing line 84 px, 700.
- TEXTS: one item per sentence (its whole text, union box of its rows) from its print start to its end; the title is timed only in its spans, otherwise `pass:true` while wholly visible.

## Sentence table (gen_lines, s = seconds)
| # | sentence | bar.beat | start → end | landed | need | on screen | ratio |
|---|---|---|---|---|---|---|---|
| 1 | s1a | 1.1.5 | 0.41 → 6.19 | 0.62 | 5.17 | 5.57 | 1.08 |
| 2 | s1b | 2.4 | 6.19 → 10.08 | 6.42 | 3.30 | 3.66 | 1.11 |
| 3 | s2a | 3.4.5 | 10.08 → 16.78 | 10.29 | 6.17 | 6.49 | 1.05 |
| 4 | s2b | 5.4.5 | 16.78 → 22.52 | 16.99 | 5.30 | 5.53 | 1.04 |
| 5 | s3a | 7.3 | 22.52 → 28.46 | 22.73 | 5.17 | 5.73 | 1.11 |
| 6 | s3b | 9.2 | 28.46 → 33.39 | 28.65 | 4.57 | 4.74 | 1.04 |
| 7 | s4a | 10.4 | 33.39 → 39.23 | 33.59 | 5.17 | 5.64 | 1.09 |
| 8 | s4b | 12.3 | 39.23 → 44.30 | 39.44 | 4.57 | 4.86 | 1.06 |
| 9 | s5a | 14.1 | 44.30 → 50.29 | 44.51 | 5.23 | 5.78 | 1.10 |
| 10 | s5b | 15.4 | 50.29 → 55.38 | 50.51 | 4.70 | 4.87 | 1.04 |
| 11 | s6a | 17.2 | 55.38 → 58.75 | 55.60 | 2.77 | 3.15 | 1.14 |
Fade 58.746 → 60.465 s, empty dark ground 60.465 → 61.312 s (0.85 s). Reading needs total 52.1 s.

## Picture list (sentence → picture → events)
1. s1a — the poster (cover, frame 0.1) with a slow push (title stays inside x 60–940 until 2.2): 1.2 title sheen, beat-pulsed seam, 2.1 a follow spot ignites on the velvet, 2.2 the push speeds toward the curtain.
2. s1b — close on the curtain (s 2.8): 2.4 a shadow appears behind it, 3.1 it splits in two, 3.3 one turns away; slow push.
3. s2a — tilt up, tight on the crown dial alone (s 2.2; the title is under the block / out of frame): 4.3–5.1 the needle runs the six sections (each bulb ignites as it passes = the whole song he wrote), 5.2 snaps back (relay); slow push. (The v2-render-1/2 framing showed the title again; changed for render 3.)
4. s2b — down to curtain + apron: 5.4.5 a programme ribbon unrolls from the axis, wider than the house ("too long"), its pattern keeps running; 6.1 → 7.1 nine footlights ignite one per half beat (nine weeks at no. 1); slow push.
5. s3a — 7.2 the ribbon rolls in, 7.3 the curtain splits on the seam, the camera dollies through (to 8.1): the son and his mother, ballad panel lit; 8.1 he steps to her, 8.2 she recoils (hand to mouth), 8.3 he confesses (arms open, head bowed), 8.4 the light narrows and the crimson of the curtain floods the back wall, 9.1 she reaches for him; stage camera creeps in.
6. s3b — 9.2 the back-wall fan splits in two halves that swing down (the style's symmetric split): a lit stepped doorway, a road, wind; 9.3 he turns his back; 9.4 / 10.1 / 10.2 / 10.3 four steps away into the door (smaller, darker, a silhouette); she reaches after him; the camera pushes toward the door.
7. s4a — 10.4 flash: centre stage, solo/opera panels; 10.4.5 the scales drop from the flies; 11.1 / 11.2 / 11.3 chorus tiers rise (singing mouths); 11.2 … 12.2 the scales tip on every beat and his head follows them.
8. s4b — 12.3 in close (stage camera 1.45): fists up, hard-rock panel, thunderbolts 12.3 / 12.3.5 / 12.4 / 12.4.5; 13.1 the gong — outro panel, he lowers his arms and bows, the chorus sinks, the scales level and lift away, the camera pulls back.
9. s5a — 14.1 light cut; 14.1.5 a spot on a microphone; 14.3 a warm spot finds a closed grand piano; 15.1 the spot flares; **15.2 (the recording's piano + bass enter) the lid opens: gold harp and strings**; slow pull back.
10. s5b — 15.4 close on the microphone: the son's shadow grows on the fan behind it (the author put himself into it); 16.2 it lifts its head; 16.3 it reaches for the microphone, a relay chase runs round the fan; 17.1 the mic spot flares.
11. s6a — 17.2 the camera pulls back out (to 17.3), the curtain closes (17.2.5–17.3.5): the poster again with the closing line; crown bulbs out 17.4 → 18.1.5, footlights out 18.1, the seam dies 18.1.5; 18.2 the house dims ahead of two lacquer leaves (to 18.4); logo space.

## v2 self-critique (still sequences at 0.5 s → motioncheck on a 2 fps video before any render; strips `review/v2r1_*`, `review/v2r2_*`; renders 1–2)
Round 1 (`v2r1_*`, 0.5 s contact sheets `out/mc/sheetA/B.jpg`):
1. The narration at 54 px did not fit in 600 weight (widest row 823 px) → 500 weight, −0.8 px tracking (795 px).
2. The title read only 1.64 s after the final pull-back (readcheck BAD ×4) → the pull-back takes one beat (17.2–17.3), the title is timed from 17.3 (2.5 s).
3. Curtain close-up showed the giant cropped title above the header → reframed twice (final s 2.8, wy 1150: the entablature is above the frame), the curtain shadows sized to stand inside the visible velvet.
4. Crown close-up cut BOHEMIAN at both edges → s 1.3 (the title fits the frame).
5. Apron framing cut the title under the header → lower framing, the drift moves down as it pushes.
6. The piano read as a black table → seen from the house, curved side to us, keys and music stand, a bench, and when the lid opens the gold harp and strings show.
7. The bench overlapped the microphone → the microphone moved to x 680, the shadow to 620.
8. Confession was almost static for 4 s → bigger step toward her, she recoils, deeper bow, 8.4 the curtain's crimson floods the back wall, stronger stage-camera push.
9. The author's shadow did nothing after it appeared → 16.3 it reaches for the microphone; 17.1 the mic spot flares.
Round 2 (render-1 contact sheet, `v2r2_*` strips):
1. The first 3.7 s barely moved → the opening push now 1 → 1.045 by 2.2 (the title stays inside x 60–940), the seam light beats harder.
2. Curtain close-up: shadows now whole and below the header; split (3.1) and the turn (3.3) read.
3. Checked opera/rock strips: chorus rises on 11.1/11.2/11.3, scales tip on the beats, bolts on the half beats, the gong and the pull back at 13.1 — kept.
4. Checked the door strip: fan halves swing down, the doorway lights, four steps into the light — kept.
5. Checked the fade strip: the house dims ahead of the leaves; the last 0.85 s flat — kept.
Round 3 (advisor review before the last render):
1. Measured: the carved title was reported on screen 18.3 s of the first 22.5 s → picture 3 is now tight on the dial alone (title out of frame), measured again 11.6 s (cover framing 0–6, the apron framing of picture 4, the dolly through); the two bar-4 sheens were dropped with it.
2. Faint title letters showed through the foot under the block in that framing → foot fill opaque from y 1516.
3. `strip_block.jpg` covered 6 of 11 sentences → all 11.
4. STYLE_CHECK bent rules 1–2 and rows 9/13/15 rewritten for v2; new bent rule 7 (off-axis piano/microphone on pictures 9–10). CREDITS updated (500 weight, template v3.1).
5. Opened `v2r3_strip_end`, `v2r3_strip_dolly`, `v2r3_strip_hook`, `v2r3_strip_crown`: pull-back + curtain close + bulbs out in pairs read; the dolly through the seam passes the giant title for ~0.5 s.
Seen and left: during the two camera travels (7.3–8.1 in, 17.2–17.3 out) the carved title crosses the top of the frame huge for under a second; on the apron framing (bar 6–7) the title's top runs close under the header band.

## v2 checks (render 3, `out/build_v2_r3.log`, `sh build.sh` EXIT 0)
```
lines.json: 20 satır · anlatım 11 cümle, 93 kelime, 1.52 kelime/sn
ızgara harita timeline.json (1/2 vuruş, ±0.001) · ızgara dışı: 0
kaynaksız sayı: 0
metin alanı: ortalama %5.9 · en yüksek %16.0 (kare alanına oran)
güvenli alan ihlali: 0 · çakışma: 0
readcheck: 20 OK, 0 BAD (11 sentences, header, title/artist/year ×2), 4 passing
blackdetect (outside the fade window from 58.746485 s): 0  | in the fade window: 59.63
freezedetect: no frozen stretch ≥ 2 s
motioncheck: ölçülen 58.5 sn · durağan pay %0 · en uzun durağan 0.0 sn · 7 sn pencerede en düşük fark %35 · ihlal 0
```
ffprobe publish/final.mp4: video only, 1080×1920, 30/1, 1839 frames, 61.30 s, yuv420p tv bt709. Full renders for v2: 3 of 3.

## G1–G14 (v2)
| # | How |
|---|---|
| G1 | title → history → story (confession, escape, opera, rebellion → acceptance) → meaning (silent author, May) → closing; one house, one camera. |
| G2 | approved text unchanged (fill_timing asserts it). |
| G3 | fixed block x 40–1040, y 1236–1516 every frame; one sentence, 54 px (closing 84); key objects 330–1220 (curtain/stage framings keep the picture above the block). |
| G4 | below the block flat lacquer (screen-space fill from 1516). |
| G5 | closing line 17.2 → 18.2 (3.15 s on screen, need 2.77); bulbs out in reverse, footlights out, seam dies; fade 18.2–18.4 (house dims ahead of two leaves); 0.85 s empty. No untitled frame before it. |
| G6 | not needed (fits 18 bars). |
| G7 | gen_lines table run before the film code (and on every build). |
| G8 | all times from timeline.json; 15.2 `ballad_in` = the piano lid opening. |
| G9 | encode as HC v7 (tags, no elst, no audio, CRF 17, 2 s GOP). |
| G10 | no check loosened; one TEXTS item per sentence; passing titles only while wholly visible. |
| G11 | no lyric anywhere (grep of EP text files: none). |
| G12 | 0.5 s still sequences of the whole film (twice, through motioncheck); 0.2 s strips viewed: hook, split, crown, ribbon, dolly, confess, door, opera, rock, piano, ghost, end (not every strip in every round); render contact/strip_block/strip_fade viewed; sync preview built. Not watched in real time with sound. |
| G13 | one sentence at a time; on screen 1.04–1.14 × need (≤ 1.3); no empty card; changes on beats/half beats; gen_lines SHORT/LONGHOLD/END pass; readcheck 0 BAD. |
| G14 | 11 sentences → 11 pictures (list above); an event in every bar; motioncheck 0 violations (still share 0 %, longest still 0.0 s, min 7-s difference 35 %). |


---
# v1 notes (kept below)

# NOTES — Bohemian Rhapsody film (Şarkıların Hikâyeleri No. 002, art-deco) · v1 (2026-11-16, production agent)

## 0. Changes for main-session review (data / checks)
1. **`research/facts.json` reshaped** from `{"_": note, "facts": [...]}` to the bare list `[...]` that the root `tools/factlint.py` iterates (with the dict it crashed: `AttributeError: 'str' object has no attribute 'get'`). Every fact object is byte-for-byte the same (asserted in the conversion); the original file with its `_` note is kept as `research/facts.dict-orig.json`. `grep` found no other consumer of the `facts` key (tools/, workflow/, templates/). `build.sh check` now also fails loudly if facts.json is not a list.
2. **`script/narration.json`**: only timing was added (`bar`, `beat`, `bars_hold`, `rows`, `image`, top-level `fade`; and `key: "Ama kimin?"` on the closing row = the gold words). Done by `tools/fill_timing.py`, which asserts every `text`, `id` and `facts` equals the approved copy `script/v0/narration.approved.json` (identical, including the ’ apostrophes). s2b was moved from 5.3 to 5.3.5 to balance screen 2 (60 % / 62 %).
3. **No check was changed.** `build.sh` is HC v7's with the episode strings and the facts-shape guard; blackdetect/freezedetect/tags/elst/audio logic unchanged. `textcheck`: a title that is passing (camera dolly) is reported `pass: true` and **only while wholly visible** (not under the header band or the block) — G10: a text hidden under the band is not reported.
4. `tools/probe.mjs` (debug: prints row widths/type size), `tools/review.sh` (still-based critique strips), `tools/fill_timing.py` are new and episode-local.

## 1. Style check
`STYLE_CHECK.md` (20 verifiable rules + 6 rules bent on purpose: fonts, the fixed block vs the per-line subtitle card, the amber backdrop vs "one accent", real names, figures on ones, the end).

## 2. Concept — three options
**A. The house and the dial (chosen).** One opera house all film. Screens 1–2: the closed front (the intro poster): the confession is behind the curtain; the crown dial's needle sits on section 1 (a cappella), a follow spot hits the curtain and a shadow appears behind it, then splits in two (2.4 / 3.1 — "or at least so it seems"). Screen 2 is the house's own history: the needle runs the whole song once (Mercury wrote all six sections), QUEEN ◆ 1975 gets a sheen, then **nine footlights light one per half beat = nine weeks at number one** (counted light, no numerals). **7.1: the curtain splits on the seam and the camera dollies through it into the stage, whose back wall is the dial again as a giant six-panel fan** (match-cut on shape); its panels light as the story reaches each section: ballad (confession: the young man, his mother, one spot; he turns and walks out of the light), solo + opera (10.1 flash: chorus tiers rise, the scales of judgement tip on the beats), hard rock (11.3: fists up, thunderbolts), outro (12.1: gong rings, the chorus sinks, he bows: acceptance). Screen 5: light cut, the empty stage, one microphone; on 15.2 — when the real recording's piano and bass enter (`lyric_marks.ballad_in`) — **the young man's shadow appears on the back wall behind the microphone** (the author is absent, his character stands in his place: "he put a lot of himself into it"). 17.1 the camera pulls back out, the curtain closes, the crown bulbs go out one by one in reverse, the seam dies, two lacquer leaves slide shut: dark ground, logo space.
**B. The tribunal.** A deco balance on the axis as the whole film's device: the pans fill with weights as the story moves (confession, judgement, rebellion), ending level and empty. Strong for screen 4, but a scale reads "law firm" at phone size, and it can't carry the house/history screens or the approved intro poster's devices (dial, curtain, seam).
**C. The six-window façade.** The six sections as six lit windows of an opera house façade seen from the street (the architectural cutaway): each window is a scene; the camera climbs window to window. Uses the style's "architectural section", but six small scenes at phone size = six 16-px illustrations, and it abandons the approved poster's curtain/seam.
**Choice: A** — it keeps the approved poster as the cover and makes its three devices (dial, curtain, seam) do the storytelling: the dial is a real progress bar (and then the stage's back wall), the seam is literally where the camera enters the confession, the curtain closing is the end. One location means one consistent world; variety comes from light, camera and the stage's contents.

Signature shot: 7.1–7.3, the curtain parts on the seam and the camera passes through the light of the seam into the stage, where the crown dial reappears as the giant fan of the back wall.

## 3. Layout (re-composed poster, world = screen at the cover)
header band y 261–319 (seri.json: y 290, 30 px, band) · dial hub (540, 556) r 206 → top 350 · entablature 626–896: title Cinzel 108 px, two lines justified to 764 px, QUEEN ◆ 1975 at 872 · pelmet stepping to 944 on the axis · curtain 904–1196 · floor 1196, lip 1222 with nine footlight hoods · block 1236–1516 · below: flat lacquer (G4).
Camera: a zoom about a point on x = 540 only (axis never drifts). Screen 2 push 1.04 (title stays in x 60–940); dolly S_IN = 4.3 about F_IN (opening top lands just above the frame, its floor under the block; the valance hangs into the top of the frame above the header). Stage coordinates = screen pixels at the full push; at the cover they map into the opening, so the stage is the same drawing all the way in.

## 4. Block, reading budget (gen_lines)
Block x 40–1040, y 1236–1516: lacquer card, notched double gold keyline, a small gold diamond on the axis. Narration Archivo condensed 600, **52 px**, −0.6 px tracking (the widest row "Queen bu şarkıyı 1975’te yayımladı; sözünü" = 760 px at 52; without tracking it forced 50 px). Sentence 1 ivory, sentence 2 pale gold, closing line 80 px with "Ama kimin?" in gold. Rows open from the axis over half a beat (gold ticks ride the edges); a screen change is one symmetric split of the whole card (inside: the fresh card + new sentence 1, outside: the old screen).
```
ekran 1: 10.08 sn · 1. cümle 4.88 / 6.33 (%77) · 2. cümle 3.84 / 3.67 (%105)
ekran 2: 10.30 sn · 1. cümle 4.59 / 7.67 (%60) · 2. cümle 4.02 / 6.50 (%62)
ekran 3: 10.12 sn · 1. cümle 4.20 / 6.25 (%67) · 2. cümle 4.18 / 5.42 (%77)
ekran 4: 10.00 sn · 1. cümle 4.12 / 6.33 (%65) · 2. cümle 4.24 / 5.42 (%78)
ekran 5: 13.62 sn · 1. cümle 5.80 / 6.25 (%93) · 2. cümle 5.96 / 5.67 (%105)
ekran 6: 4.21 sn · tek cümle 3.79 / 2.83 (%134)
bütün cümleler arka arkaya: gereken 62.3 sn / film 61.3 sn (bilgi; sert kural satır başına SHORT/EARLY)
sönme 58.746 → 60.465 sn (1.72 sn) · boş koyu zemin 60.465 → 61.312 sn (0.85 sn)
```
Per-row hard rules (SHORT, EARLY, END) pass; whole-sentence budget does not fit on screen 2 (as in HC v7). Text unchanged; 18 bars fixed by the brief.

## 5. Schedule (bars.beats; all on the half-beat grid, beatcheck 0 off)
1.1 cover · 1.2 title sheen · 2.1 follow spot ignites on the curtain · 2.4 shadow behind the curtain · **3.1 it splits in two** · 4.1 push 4 % + 4.1.5/4.2 sheens · 5.1–5.3 needle runs the six sections (bulbs ignite as it passes), 5.3.5 snaps back · 5.3.5 pull back · 5.4.5–6.4.5 nine footlights · **7.1 curtain split + dolly in (to 7.3)**, needle → 2, 7.2 ballad panel · 7.3–9.1 slow creep · 8.1 her hand to her mouth · 8.3 he turns · **9.1/9.2/9.3 three steps out of the light**, she reaches · **10.1 flash**: solo/opera panels, chorus rows 10.1/10.2/10.3, scales drop, tip 10.2…11.2 · 11.3 rock panel, fists, bolts 11.3/11.3.5/11.4/11.4.5 · **12.1 outro panel, gong, chorus sinks, arms down, scales level and lift** · 13.1 light cut → 13.1.5 the mic in the spot, 13.1–14.1 slow pull · **15.1 spot flare · 15.2 the shadow** (piano/bass enter in the recording) · 16.1 the shadow lifts its head · 17.1 pull out (to 17.3), 17.2 curtain closes (to 17.3) · bulbs out 17.3 … 18.1.5 (6 → 1), footlights out 18.1, seam dies 18.1.5 · **18.2 fade: house dims, leaves shut (to 18.4)** · 18.4 → end flat dark ground (0.85 s).

## 6. Self-critique
### Round 1 (stills + 0.2 s strips: review/r1_*.jpg)
1. Full push showed the giant entablature/QUEEN ◆ 1975 above the header → push deepened 3.5 → 4.3 with the opening's top above the frame; screen 5's pull limited to 3.9.
2. Backdrop fan panels were huge amber fields competing with the crimson accent → panel light at 62 %, bulbs at full.
3. The first 3.7 s barely moved → title sheen on 1.2, crown bulb 1 beats with the pulse.
4. The shadow behind the curtain was hidden by the pelmet's drop → drop 44 → 30 px, shadow figure 205 px, standing on the hem.
5. Screen 3 was static for ~4 s → slow 4 % creep 7.3–9.1, released on 10.1.
6. The jump of the figures between screens 3 and 4 → 10.1 stage flash (bulb ignition curve) covers it.
7. The author's shadow on the back wall lost its head above the fan (dark on dark) → 600 → 520 px, head on the lit panels.
8. Bolts were thin and behind the chorus → larger zigzag, nearer the axis, drawn over the chorus.
9. Gold apron lines poked out at the block's margins at the full push → margins painted lacquer.
10. Moving titles overlapped the header band in textcheck → passing titles reported only while wholly visible (G10).
11. "Out of the light" was a visible dark rectangle → the figure's colours sink toward the ground instead (`dark`).
12. Confession pose: arms out like a scarecrow → forearms bend in, hands open in front of him.
13. textcheck safe-area: the title at the 6 % push reached x 943 → push 4 %.

Full render 1 (`out/build_r1.log.keep`): all checks exit 0; `blackdetect (outside the fade window from 58.746485 s): 0 | in the fade window: 59.87`; **`WARN freezedetect: 4 / 8 / 12 / 50 s`** (2–4 s stretches where only the seam/pulse moved).

### Round 2 (render-1 contact sheet, strip_block, strip_fade; new stills at 375 px)
1. freezedetect stretches 4–6.3, 8–10, 12–14, 50–54 s → the house's sunburst rays turn very slowly (0.014 rad/s, also on the stage back wall), the velvet breathes (each fold's highlight drifts), and on screen 5 a slow relay chase runs round the fan (one panel per half beat) once the shadow stands. Verified on a 2.5 s still sequence 4.0–6.5 s encoded with the same x264 settings: freezedetect finds nothing.
2. The fade let the centre strip (title, "Ama kimin?") stay fairly bright until the leaves met → the house dims ahead of the leaves (94 % in the first 60 % of the fade): nothing bright closes last (G5).
3. The chorus read as dark lumps → brighter gold rims on the heads, larger lit singing mouths.
4. The author's shadow on the back wall was a hard cut-out → soft-edged cast shadow (blur 3 px); the shadows on the curtain 1.5 px.
5. Seconds had crept into film.js (ray drift, velvet sway, bulb/footlight decays, flash and bolt decays) → all written in beats now (`pos(t)`, `beatsAfter(t0, n)`); the only seconds left are the style's filament curve `bulbLevel()` (1.6× flash settling ~0.18 s, STYLE §5). Header comment corrected.
6. The footlights' uplight cones switched off in one frame as the dolly crossed s = 2 → they fade with the camera scale (checked 21.2 / 21.3 / 21.4).
7. The back-wall rays turned as a rigid half fan (one side would run out of rays late in the film) → rotation wrapped every two ray steps (seamless: long/short rays alternate, the ends sit below the floor line); checked at 54 s.
8. Caption: the recording-start bullet (f5) dropped — its fact carries a studio-count conflict.
Verified, not fixes: the 29.8 frame has no rectangle; bars 4–6 strip (`review/r2_strip_history.jpg`: sheens, needle run + bulb chase, snap-back, pull-back, nine footlights) and r2 dolly/rock/ghost/cut/end strips viewed; lyric grep over EP text files: nothing.
9. Checked the 3:4 crop of the cover (y 240–1680): header, dial, title, QUEEN ◆ 1975 and curtain inside; the empty card and calm lacquer below.
10. Darkest frames before the fade (0.1, 6.5, 41.2–41.3 light cut, 58.7): fraction of pixels above luma 26 = 0.20 / 0.22 / 0.27–0.24 / 0.15 (blackdetect needs > 0.02).

## 7. G1–G12
| # | How |
|---|---|
| G1 | One line: title/hook (1) → history (2) → the song's story (3: confession; 4: opera, rebellion, acceptance) → its meaning, the author (5) → closing (6). The picture follows the same line through one house. |
| G2 | Approved text, untouched (11 full sentences, two per screen, ≤ 16 words). |
| G3 | Fixed block x 40–1040, y 1236–1516 on every frame (cover: empty card), opaque lacquer, 52 px (not 53: the 42-character row needs −0.6 px tracking to fit 800 px at 52; 53 does not fit centred on the axis inside x 60–940). Key objects y 330–1222 (cover: dial top 350 … lip 1222; stage: figures 636–1196, fan 446–1012). |
| G4 | Below the block: flat lacquer (screen-space fill from 1516, 88 % → 100 %); the footlights and the pit reflection of the intro poster are above the block or removed. |
| G5 | Closing line 17.1 → 18.2 (3.79 s after landing; needs 2.83). Bulbs out 6 → 1 (17.3 … 18.1.5), footlights out 18.1, seam dies 18.1.5–18.2; fade 18.2 → 18.4: the house dims ahead of two lacquer leaves; 60.465 → 61.312 s flat dark ground (0.85 s). No untitled frame before the fade (the title is back on 17.3). |
| G6 | Not needed: everything fits 18 bars per row rule (whole-sentence budget is informational, screen 2 60 %/62 %). |
| G7 | `gen_lines` budget run before any film code (first run, then s2b moved to 5.3.5). |
| G8 | All timing from `timeline.json` (bar, beat); `ballad_in` (15.2) used for the shadow's entrance; no seconds in code. |
| G9 | `build.sh` encode = HC v7 (BT.709 tv, accurate swscale flags, no elst, 2 s GOP, CRF 17, faststart), tags/audio/elst/blackdetect/freezedetect checks. |
| G10 | No check loosened. Passing titles reported only while wholly visible; nothing hidden is reported; TEXTS stops at the fade. |
| G11 | No lyric anywhere (narration, captions, marks). |
| G12 | 0.2 s strips of every key action reviewed (review/r1_strip_*.jpg), contact sheet, strips of the block and the fade; `preview/sync_preview.mp4` built locally with the song. Not done by me: a real-time viewing with sound (I cannot play video); independent fact-check is the main session's step. |

## 8. Delivery (full render 3, `out/build_r3.log`; render 2 log kept as `out/build_r2.log.keep`) — `sh build.sh` EXIT 0
```
ızgara harita timeline.json (1/2 vuruş, ±0.001) · ızgara dışı: 0
kaynaksız sayı: 0
metin alanı: ortalama %7.1 · en yüksek %14.5 (kare alanına oran)
güvenli alan ihlali: 0 · çakışma: 0
readcheck: 29 OK, 0 BAD, 4 passing (title/artist/year while the camera dollies through)
done …/out/video.mp4 1839 frames 37s
blackdetect (outside the fade window from 58.746485 s): 0  | in the fade window: 59.63
freezedetect: no frozen stretch ≥ 2 s
```
ffprobe publish/final.mp4: one video stream only, 1080×1920, 30/1, 1839 frames, 61.30 s, yuv420p tv bt709/bt709/bt709 (build.sh: no audio, no elst).
Files: publish/final.mp4, publish/cover.jpg (frame 0.1), publish/caption.md, publish/alt_text.txt, review/contact.jpg, review/strip_block.jpg, review/strip_fade.jpg, review/r1_* and r2_* (still strips), preview/sync_preview.mp4 (local, with the song), stills/styleframes_375.jpg, CREDITS, STYLE_CHECK.md. Full renders used: 3 of 3.

## 9. Known issues / not solved
- Narration is 52 px, not the 53 px of G3 (see G3 row). 
- Whole-sentence reading budget is below 100 % on screens 1–4 (row rules pass; same as HC v7).
- On a screen change the old sentences stay visible outside the opening split for half a beat; TEXTS drops them at the screen's end (as HC).
- During the two camera travels (7.1–7.3 in, 17.1–17.3 out) the carved title passes huge across the top of the frame for ~1 s (reported as passing).
- The stage's crimson accent is small on screens 3–5 (his cravat); the amber fan dominates there by area (bent rule, STYLE_CHECK).
- The figures are simple polygon rigs (no walk cycle); his "turn" is a 3/4 narrowing.
- Not watched in real time with sound by me; Reels-editor sync not tested.
