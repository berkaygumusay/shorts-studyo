# 07 — Önemli kararlar

Ayrıntılı ve tarihli kayıtlar `docs/superpowers/` altındadır: `specs/` (tasarımlar), `plans/*-kararlar.md` (her planın kararları).

## Ürün

| Tarih | Karar | Neden |
|---|---|---|
| 22 Kas | Yalnız oyun (film/dizi kilitli), yalnız İngilizce video, yalnız Mac, Claude aboneliği | Kullanıcı kapsamı |
| 22 Kas | İki insan kapısı: konu ve metin onayı; metin görülmeden üretim yok | Doğruluk ve ücret kontrolü |
| 22 Kas | Konu en az iki farklı kanaldan video ister; haber/wiki ikinci kaynak sayılmaz | `kontrol.py` iki video kaynağı ister |
| 23 Kas | Web arayüzü yerine **tamamen native SwiftUI** uygulama; siyah + gümüş, kırmızı yalnız hata | Kullanıcı "web hissi istemiyorum" |
| 25 Kas | Sahte ajan kipi üründen tamamen kaldırıldı | Yanlış oyunla arama yapıyordu; gereksiz |
| 25 Kas | Plan 3 "superapp": frontend + backend iki paralel oturum | Kullanıcı isteği |
| 26 Kas | Kanca kuralı oyunun **resmi tam adını** da kabul eder (ör. "Grand Theft Auto VI"); kısaltma/başka ad genişlemesi yok | Kullanıcı kararı ana oturuma bıraktı |
| 26 Kas | Cartesia kelime zamanı bayrağı **kapalı** kalır (tek ücretli deneme iyi çıktı) | Kullanıcı kararı; tek örnek |
| 26 Kas | Bigfoot'un kırık kaynak bağları onarılmaz | Kullanıcı: "gerek yok şimdilik" |
| 27 Kas | Kanal adı "Easter Egg Lab"; proje klasörü `~/Developer/Easter Egg Lab`; marka + beyin tek klasörde | Kullanıcı isteği |

## Animasyon ekran metnini yayın öncesi kullanıcı izler (4 Ara 2026)

Animasyon hattında (BID ve PA) OCR kaldırıldı. Tek güvence yayın öncesi insan izlemesi. **Kapsam ayrımı (kullanıcı kararı: "EEL'de kalsın"):** Easter Egg Lab kesit hattının kaba söz denetimi (`bin/kontrol.py`, `bin/ocr.py`, `bin/ocr.swift`) aynen sürer ve gevşetilmez; kaldırılan yalnız animasyonun ekran metni OCR'ıdır. YouTube yüklemesi Gizli yapılır. İki katmanlı render, render kafesi ve sahne kodu kuralları sürer. Kararın gerekçesi aşırı mühendislik, Vision için en az 18 GB boş disk alanı, süre ve yanlış alarmlardı.

## Plak Arkası Stüdyo akışı (4 Ara 2026, kullanıcı onayı: "Hepsini onayla")

Sözleşme: `docs/api-v3.md` §4.24 Plak Arkası (B12, `plak_arkasi`).
- **Katman ayrımı.** Bu karar kılavuzdan bilinçli bir sapmadır.
  - Güvenilir bindirme şunları çizer: yazı bloğu, cümleler, künye, sade ortak basım silmesi, sönme ile seri logosu ve kapak başlığı. Renk ve yazı tipi onaylı stil paletinden ve izinli yazı tipi listesinden gelir.
  - Ajan yalnız sahneyi ve kapak sahnesini çizer. Şarkıdaki adlar sahnede yazılabilir; bunlar denetlenmez (OCR yok, insan izler).
  - Kaybedilen: künye ve blok, stile özgü malzemeyle (ör. s004 kurşun çerçeve) çizilemez.
- **Yayın no** yapımdan önce zorunludur. Kullanıcı atar, sunucu sıradakini önerir. Klasör kimliği `sNNN` üretim kimliğidir.
- **Geçici BPM** ile taslak işler ilerleyebilir. Kapı 3 ve yapım için gerçek vuruş haritası gerekir.
- **Web izni.** PA araştırma ajanı ve bağımsız doğrulama ajanı salt okuma web izni alır (2 Ara kararının genişletilmesi). Yazma, form doldurma ve oturum açma yoktur.
- **Şarkılı önizleme** ve tık sesi yalnız yerel medya olarak kalır. Paket ve yükleme yollarına girmez.
- **YouTube yok.** PA'da yükleme ucu 409 `platform_yok` döner.
- **Yetenek ve akış.** Ayrı yetenek anahtarı `plak_arkasi` kullanılır. BID ile PA ayrımı `kanal.json > animasyon.akis` alanıyla yapılır. İki kanalın geçersiz logo alanı düzeltilir (onaylı ek veri).
- **Eski s002–s004** salt okunur `eski: true` olarak listelenir.
- **Ön koşullar:** `songsync` librosa'yı `uv run --with` ile kullanır ve `install.sh` bu bağımlılığı ısıtır. `.gitignore` m4a, flac ve aac şarkıları da yok sayar.

## Plak Arkası yapım ve yayın metni (4 Ara 2026)

- Kullanıcı Kapı 3’te güncel metni ve ücreti onayladığında yapım kendiliğinden sıraya alınır. `surdur` hataya düşen yapımı sürdürür. Tamamlanmış ses yeniden üretilmez. Kaynak ana oturum aracılığıyla kullanıcı, 4 Ara.
- Kullanıcının “Evet, ek bilgi olsun” kararıyla bağımsız doğrulama tüm araştırma olgularını kapsar. Kapı 3 için yalnız cümlelerin ve onlara bağlı olguların geçmesi gerekir. Yayın metnindeki “Biliyor muydunuz?” bölümü, geçen ve en az iki bağımsız kaynağı olan olgulardan en çok altısını seçer. Ekranda yer almayan uygun maddeler önce gelir. Kaynak ana oturum aracılığıyla kullanıcı, 4 Ara.

## Animasyon OCR'ı (3 Ara, karar geçmişi)

- **Kaldırıldı (4 Ara 2026, kullanıcı kararı):** OCR denetimi kaldırıldı. 3 Ara, katman-2 kararı. Şablonlu veya ajan kodlu bölümde **katman OCR'ı** geçit olur. Ayrı sahne videosu ve kapak sahnesi okunur. Onaylı sahne metni dışındaki okumalar ve güvenli alan ihlalleri ret üretir. Ret kanıtı en fazla 20 kırmızı kutulu JPEG içerir.
- **Kaldırıldı (4 Ara 2026, kullanıcı kararı):** OCR denetimi kaldırıldı. 3 Ara, katman-3 kararı. 30 fps'de en çok 0,1 sn arayla, gizli rastgele kaymalı bir ızgara kullanılır. En az 0,2 sn kesintisiz görünen yazının en az bir karesi kesin olarak OCR'a girer. Değişim algılanan aralığın tüm ara kareleri de tam çözünürlükte okunur. Tek karelik parlamanın örneklenmeden kalması kabul edilmiş risktir.
- **Kaldırıldı (4 Ara 2026, kullanıcı kararı):** OCR denetimi kaldırıldı. Katman kipinde eşleşme bütün sözcüklerle yapılır. Parçanın hemen önündeki veya arkasındaki olumsuzluk parçaya dahil olmalıdır. Aynı karenin satırları okuma sırasında birlikte sınanır. Ayrı gruplar, farklı onaylı kayıtları bütünüyle karşılamalıdır. Glif toleransı kapalıdır ve rakamlar birebir eşleşir.
- **Kaldırıldı (4 Ara 2026, kullanıcı kararı):** OCR denetimi kaldırıldı. 3 Ara, katman-3b kararı. Sahne ve kapakta güvenli alan denetimi ile kırmızı ret çerçevesi, Vision'ın ilk harf veya rakamdan sonuncusuna kadar ölçtüğü yazı kutusunu kullanır. t0'da Vision yakındaki eşkenar dörtgenin köşesini satırın sonuna ekleyip alan içinde kalan `IMPOSSIBLE ROUTE` yazısını reddetmişti. Yazı kutusu elde edilemezse satır kutusu kullanılır. Satır kutusu, satır hizasını ve okuma sırasını korumak için sıralamada kalır.
- **Kaldırıldı (4 Ara 2026, kullanıcı kararı):** OCR denetimi kaldırıldı. Stüdyo paketlemeden önce denetlenen sahnenin SHA-256 özetini yeniden doğrular. İlk rette mevcut sesle bir sahne düzeltmesi yapılır. Güvenilir bindirmenin kararlı orta karelerindeki okuma eksikleri uyarı olarak görünür. Eski PA s002–s004, kendi `TEXTS(t)` kutularıyla bilgi raporu üretir.

## Teknik

- 3 Ara — Stüdyo'nun dış zaman sınırı tüm araç çağrısını, `build.sh` içindeki Python bekçisi ise her render çağrısını izler. `done` yazan render kapanmazsa, ara çıktı tamamlanmış olsa bile yapım başarısız sayılır.
- 3 Ara — Video sahnesi derin dondurulmuş girdi kopyalarıyla ekran dışı tuvalde çalışır. Kanonik bindirme ayrı sayfada kendi verileriyle çizilir ve FFmpeg sahnenin üstüne yerleştirir.

- 2 Ara: Kanala özgü değerler `kanal.json`'da tutulur. `ayar.json` ortak motor ayarını taşır.

- Ajan dosya yazmaz; yapılandırılmış çıktı döner, sunucu yazar. Ajan kum havuzunda (sandbox-exec).
- Bütünlük kapısı: ajan çalışırken korunan yollarda değişiklik → kalıcı kilit; kilitliyken hiçbir motor süreci başlamaz.
- Kontrol kuralını erken uygulayan "ön kapılar" ücretli sesten önce; kontrol turu bütçesini yemez.
- Render önbelleği + taslak önizleme (VideoToolbox yalnız taslak; teslim libx264).
- Bakım temizliği yalnız seçilen bitmiş işlerin `kaynak/` ve `ara/` klasörleri; `kanallar/easter-egg-lab/inceleme/` paketleri asla.
- Kanca varyantı: her biri ayrı ücretli tıklama, tek çağrı; ana video değişince "eski".

## Kod üretimi

- 22–25 Kas: Sonnet kodlar, Opus denetler. 26 Kas'tan beri: **Codex (gpt-6.2-sol, high, hızlı kip) kodlar**, Opus denetler.

## Sırlar ve tehdit modeli

**4 Ara 2026, kullanıcı kararı (2 Aralık geçici sınırının yerine):**

- YouTube istemcisi ve kanal jetonları, Claude jetonu ve Cartesia anahtarı yalnız imzalı Stüdyo'nun erişim listesine sahip yeni yerel Anahtar Zinciri kayıtlarında saklanır. `security` çağrılmaz.
- Sunucu sırları uygulamanın devrettiği UNIX soketinden (fd 4) alır. İşaret ve soket alt süreçlere geçmez; v1 kapalı listesinde Claude/Cartesia salt okunur.
- Sırlar düz UTF-8'dir. Değerler, kanal kimlikleri ve soket ayrıntıları aracı hatalarında veya günlüklerde bulunmaz. Kopmada aracı yeniden açılmaz; 60 saniyelik zaman aşımı yalnız ilgili isteği düşürür.
- Uygulamada kullanıcı **Sırları taşı** işlemini başlatır. YouTube'un eski base64url değerleri çözülür; yeni kayıtlar geri okunarak doğrulanır; eski kayıtlar silinmez.
- Claude jetonu yalnız gerçek ajan açılışında okunur. Cartesia anahtarı yalnız ücretli ses çocuğuna verilir; önbellek anahtar istemez. Aracısız terminal seslendirmesi açıkça verilen `CARTESIA_API_KEY` ile mümkündür.

## Animasyon hattında sahne kodu (2 Ara, kullanıcı kararı)

- Bölüm sahnesi (`src/*.js`, canvas `drawScene`) Stüdyo'da `bid_sahne` ajanınca üretilir. Ajanın yazma aracı yoktur; kodu JSON çıktısında METİN olarak döndürür.
- Sunucu kodu yalnız bölümün `src/` altındaki izinli dosya adlarına yazar: boyut sınırı, yol ve bağ (symlink) denetimi yapılır, korunan bölüm dosyalarına (`onay.json`, `secim.json`, `kanal.json`) yazılmaz.
- Ajan çıktısında `eval`, `Function`, `import`/dinamik içe aktarma ya da dış URL varsa çıktı reddedilir.
- Render kafesi: Playwright `route` ile tüm dış istekler reddedilir; `file://` erişimi yalnız bölüm klasörüdür; `fetch`, WebSocket ve navigasyon dışarı çıkamaz; zaman ve bellek sınırı vardır; render süreci düşük öncelikte (`nice`) koşar.
- Kod `build.sh check`, textcheck ve motioncheck denetimlerinden geçmeden yapım (ve ücretli adım) yapılmaz.
- Bu parça ayrıca güvenlik odaklı denetimden geçer: kafes kaçışı, yol, kaynak tüketimi.
- Güvenlik denetimi bulgusu (2 Ara): `build.sh check` `src/plan.mjs`'i, bölüm testleri `metin.js`/`marka.js`/`zaman.js`'i Node'da kafessiz çalıştırır. Bu yüzden ajan YALNIZ `src/sahne.js` ve `src/kapak.js`'i (yalnız tarayıcı) yazabilir; Stüdyo ajan kodlu bölümde Node testi çalıştırmaz.
- Kafes bayraksız açık kalmaz: ajan kodlu bölümde `.ajan-kodu` işaret dosyası kafesi zorunlu kılar (elle `sh build.sh` dahil). `WebAssembly` ve Worker kafeste kapalı (bellek sınırı yalnız JS yığınını kapsadığından). Stüdyo yapım başına dış zaman sınırı uygular.
- **Kaldırıldı (4 Ara 2026, kullanıcı kararı):** OCR denetimi kaldırıldı. 3 Ara, ana oturum kararı: sayfa içi denetimler (korunan yuvalar, dondurma, textcheck'in `window.TEXTS`'e güvenmesi) GÜVENCE DEĞİLDİR; aynı sayfadaki güvenilmeyen kod onları atlatabilir (yeniden denetim bulguları). ASIL GÜVENCE sayfadan bağımsız OCR denetimidir. Yapımdan sonra render karelerinden okunan metin onaylı metinle karşılaştırılır:
  - onaysız yazı → ret;
  - bir cümle kendi aralığında yoksa → ret;
  - güvenli alan dışında yazı → ret;
  - kanal künyesi (`kanal.json`'dan) yoksa → ret.
  Eşleşme normalize edilir (büyük/küçük harf, noktalama, 0/O ve 1/l karışımı, bulanık sınır). Ret nedeni kullanıcı ekranında okunur yazılır.
- Ayrı iş (BID alanı, listede): tam izolasyon. SES `lockdown` + Compartment ile ajan sahne kodu window'suz ayrı bir bölmede çalışır; şablon `main.js` değişikliği gerektirir.
- **Kaldırıldı (4 Ara 2026, kullanıcı kararı):** OCR denetimi kaldırıldı. 3 Ara, ana oturum kararı (OCR yaklaşımı yenilendi): denetim "beklenen ekran durumu"na göre yapılır. Sunucu her örnek an için onaylı veriden (`lines.json`, `texts.json`, künye ve logo zamanları ve bölgeleri) ekranda olması gereken metinleri kurar.
  - Kararlı karelerde katı kural: beklenen metin okunmalı, beklenmeyen okunur metin olmamalı.
  - Animasyon pencerelerinde okunan parça beklenen öğenin BİTİŞİK alt dizgisi olmalı (harf sırası korunur; sırasız karakter çantası ve aralıklı alt dizi YOK, çünkü anagramla ya da harf atlayarak yeni sözcük kurulabilir).
  - Pencereler sunucunun onaylı zamanlamasından gelir, ajan kodundan değil. Öğe başına en çok 0,8 sn; toplam animasyon süresi videonun en çok %20'si.
  - Rakam ve olumsuzluk kuralları her pencerede geçerli.
  - Kabul ölçütü: dört gerçek video geçer, saldırı testleri (anagram dahil: "HOTEL CALIFORNIA" harfleriyle "FAIL"/"NOT") ret alır.
- **Kaldırıldı (4 Ara 2026, kullanıcı kararı):** OCR denetimi kaldırıldı. 3 Ara, ocr10 kararı: bir öğenin OCR satırları her karede okuma sırasıyla birleşir. Kararlı karelerde ve geçişlerde okunan yazı kendi bölgesindeki öğenin bitişik parçası olmalı.
  - Anlatımın her sözcüğü kararlı penceredeki en az bir karede tam okunmalı. Eksik sözcüğün adı raporda yer alır.
  - Stilize yazılarda kararlı karelerin birleşimi karakterlerin en az %80'ini kapsamalı. Rakam ve olumsuzluk içeren sözcükler tam okunmalı. Kanalın `marka.logo_yazisi` değeri kapanıştaki logo bölgesinde ayrı bir öğe olarak aranır.

## BID sahne ve bindirmeyi ayrı render eder (3 Ara, ana oturum kararı)

- Ajan sahne ve kapak görselini kendi kafesli sayfalarında çizer. Sunucu anlatım, rozet, sönme, künye ve başlığı ayrı, kanonik bir sayfada çizer. Böylece ajanın sayfa içindeki değişiklikleri yalnız sahne katmanını etkiler.
- Şeffaf bindirme ara kaydı MOV içinde kayıpsız RGBA PNG'dir. Güvenilir kare sayısı ve ffprobe doğrulamasından sonra FFmpeg düz alfa ile birleştirir.
- **Kaldırıldı (4 Ara 2026, kullanıcı kararı):** OCR denetimi kaldırıldı. Sadece sahneyi içeren `review/sahne.mp4` ilerideki OCR işi için kalır.
- **Kaldırıldı (4 Ara 2026, kullanıcı kararı):** OCR denetimi kaldırıldı. Katman-2 OCR'ı ayrı sahne videosunu ve kapak sahnesini okur. [Hat sözleşmesi](hatlar/animasyon.md#bidin-iki-katmanlı-render-sözleşmesi)
