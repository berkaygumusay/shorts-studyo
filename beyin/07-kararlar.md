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

## Animasyon OCR'ı (3 Ara)

- Şablonlu veya ajan kodlu bölümde **fark OCR'ı** geçit olur. Yerleşim ve zaman, kanonik şablonun nötr referansındaki `TEXTS(t)` kutuları ve video kare sırasından gelir. Her örnek karede referansta okunan anlatım sözcükleri tam, stilize yazı karakterleri en az %80 oranında aynı kare ve kutuda bulunmalıdır. Rakam ve olumsuzluk birebir okunur. Eksiği olan her örnek kare `eksik_cumle` bulgusu üretir. Referansın görünür bir anlatım kutusunda pencere boyunca hiç okuma vermemesi veya tüm koşunun satırsız kalması çıkış 2'dir. Referansın onaylı metne göre kısmi okuma eksiği `sablon_ocr` uyarısıdır.
- **A5.** Elle hazırlanmış eski PA s002–s004, kendi `TEXTS(t)` kutularıyla bilgi raporu üretir. Bulgular geçit sonucunu etkilemez. Gerçek fark kabulü BID denemesi ve yerel saldırı render'larıyla ölçülür.

## Teknik

- 3 Ara — Video sahnesi derin dondurulmuş girdi kopyalarıyla ekran dışı tuvalde çalışır. Şablon ana tuvali sıfırladıktan sonra sahneyi aktarır ve bindirmeyi kendi verileriyle çizer. Künye zamanlaması ve sönme zemini çizimi hazırlayan çağrıya aittir. Fark OCR'ı ana kabul geçididir.

- 2 Ara: Kanala özgü değerler `kanal.json`'da tutulur. `ayar.json` ortak motor ayarını taşır.

- Ajan dosya yazmaz; yapılandırılmış çıktı döner, sunucu yazar. Ajan kum havuzunda (sandbox-exec).
- Bütünlük kapısı: ajan çalışırken korunan yollarda değişiklik → kalıcı kilit; kilitliyken hiçbir motor süreci başlamaz.
- Kontrol kuralını erken uygulayan "ön kapılar" ücretli sesten önce; kontrol turu bütçesini yemez.
- Render önbelleği + taslak önizleme (VideoToolbox yalnız taslak; teslim libx264).
- Bakım temizliği yalnız seçilen bitmiş işlerin `kaynak/` ve `ara/` klasörleri; `inceleme/` paketleri asla.
- Kanca varyantı: her biri ayrı ücretli tıklama, tek çağrı; ana video değişince "eski".

## Kod üretimi

- 22–25 Kas: Sonnet kodlar, Opus denetler. 26 Kas'tan beri: **Codex (gpt-6.2-sol, high, hızlı kip) kodlar**, Opus denetler.

## Sırlar ve tehdit modeli

- 2 Ara, kullanıcı kararı: YouTube istemci sırrı ve yenileme jetonu şimdilik `/usr/bin/security` ile Anahtar Zinciri'ne yazılır. Değer argv'de değil, stdin'den (`security -i`) verilir.
- Kabul edilen sınır, "aynı kullanıcı tehdit modeli": kaydın erişim listesinde `security` aracı bulunduğu için aynı macOS kullanıcısıyla çalışan bir süreç sırrı soru penceresi olmadan okuyabilir. Böyle bir süreç zaten sunucunun belleğini ve oturum dosyalarını da okuyabilir; jetonun kapsamı yalnız yükleme ve okuma.
- Ayrı iş (listede): bütün sırlar yalnız imzalı uygulamanın erişim listesine sahip yerel Keychain kaydında tutulur, sunucu sırra uygulama üzerinden erişir. Kapsam: YouTube sırları, Cartesia anahtarı ve Claude jetonu.

## Animasyon hattında sahne kodu (2 Ara, kullanıcı kararı)

- Bölüm sahnesi (`src/*.js`, canvas `drawScene`) Stüdyo'da `bid_sahne` ajanınca üretilir. Ajanın yazma aracı yoktur; kodu JSON çıktısında METİN olarak döndürür.
- Sunucu kodu yalnız bölümün `src/` altındaki izinli dosya adlarına yazar: boyut sınırı, yol ve bağ (symlink) denetimi yapılır, korunan bölüm dosyalarına (`onay.json`, `secim.json`, `kanal.json`) yazılmaz.
- Ajan çıktısında `eval`, `Function`, `import`/dinamik içe aktarma ya da dış URL varsa çıktı reddedilir.
- Render kafesi: Playwright `route` ile tüm dış istekler reddedilir; `file://` erişimi yalnız bölüm klasörüdür; `fetch`, WebSocket ve navigasyon dışarı çıkamaz; zaman ve bellek sınırı vardır; render süreci düşük öncelikte (`nice`) koşar.
- Kod `build.sh check`, textcheck ve motioncheck denetimlerinden geçmeden yapım (ve ücretli adım) yapılmaz.
- Bu parça ayrıca güvenlik odaklı denetimden geçer: kafes kaçışı, yol, kaynak tüketimi.
- Güvenlik denetimi bulgusu (2 Ara): `build.sh check` `src/plan.mjs`'i, bölüm testleri `metin.js`/`marka.js`/`zaman.js`'i Node'da kafessiz çalıştırır. Bu yüzden ajan YALNIZ `src/sahne.js` ve `src/kapak.js`'i (yalnız tarayıcı) yazabilir; Stüdyo ajan kodlu bölümde Node testi çalıştırmaz.
- Kafes bayraksız açık kalmaz: ajan kodlu bölümde `.ajan-kodu` işaret dosyası kafesi zorunlu kılar (elle `sh build.sh` dahil). `WebAssembly` ve Worker kafeste kapalı (bellek sınırı yalnız JS yığınını kapsadığından). Stüdyo yapım başına dış zaman sınırı uygular.
- 3 Ara, ana oturum kararı: sayfa içi denetimler (korunan yuvalar, dondurma, textcheck'in `window.TEXTS`'e güvenmesi) GÜVENCE DEĞİLDİR; aynı sayfadaki güvenilmeyen kod onları atlatabilir (yeniden denetim bulguları). ASIL GÜVENCE sayfadan bağımsız OCR denetimidir. Yapımdan sonra render karelerinden okunan metin onaylı metinle karşılaştırılır:
  - onaysız yazı → ret;
  - bir cümle kendi aralığında yoksa → ret;
  - güvenli alan dışında yazı → ret;
  - kanal künyesi (`kanal.json`'dan) yoksa → ret.
  Eşleşme normalize edilir (büyük/küçük harf, noktalama, 0/O ve 1/l karışımı, bulanık sınır). Ret nedeni kullanıcı ekranında okunur yazılır.
- Ayrı iş (BID alanı, listede): tam izolasyon. SES `lockdown` + Compartment ile ajan sahne kodu window'suz ayrı bir bölmede çalışır; şablon `main.js` değişikliği gerektirir.
- 3 Ara, ana oturum kararı (OCR yaklaşımı yenilendi): denetim "beklenen ekran durumu"na göre yapılır. Sunucu her örnek an için onaylı veriden (`lines.json`, `texts.json`, künye ve logo zamanları ve bölgeleri) ekranda olması gereken metinleri kurar.
  - Kararlı karelerde katı kural: beklenen metin okunmalı, beklenmeyen okunur metin olmamalı.
  - Animasyon pencerelerinde okunan parça beklenen öğenin BİTİŞİK alt dizgisi olmalı (harf sırası korunur; sırasız karakter çantası ve aralıklı alt dizi YOK, çünkü anagramla ya da harf atlayarak yeni sözcük kurulabilir).
  - Pencereler sunucunun onaylı zamanlamasından gelir, ajan kodundan değil. Öğe başına en çok 0,8 sn; toplam animasyon süresi videonun en çok %20'si.
  - Rakam ve olumsuzluk kuralları her pencerede geçerli.
  - Kabul ölçütü: dört gerçek video geçer, saldırı testleri (anagram dahil: "HOTEL CALIFORNIA" harfleriyle "FAIL"/"NOT") ret alır.
- 3 Ara, ocr10 kararı: bir öğenin OCR satırları her karede okuma sırasıyla birleşir. Kararlı karelerde ve geçişlerde okunan yazı kendi bölgesindeki öğenin bitişik parçası olmalı.
  - Anlatımın her sözcüğü kararlı penceredeki en az bir karede tam okunmalı. Eksik sözcüğün adı raporda yer alır.
  - Stilize yazılarda kararlı karelerin birleşimi karakterlerin en az %80'ini kapsamalı. Rakam ve olumsuzluk içeren sözcükler tam okunmalı. Kanalın `marka.logo_yazisi` değeri kapanıştaki logo bölgesinde ayrı bir öğe olarak aranır.

## BID sahne ve bindirmeyi ayrı render eder (3 Ara, ana oturum kararı)

- Ajan sahne ve kapak görselini kendi kafesli sayfalarında çizer. Sunucu anlatım, rozet, sönme, künye ve başlığı ayrı, kanonik bir sayfada çizer. Böylece ajanın sayfa içindeki değişiklikleri yalnız sahne katmanını etkiler.
- Şeffaf bindirme ara kaydı MOV içinde kayıpsız RGBA PNG'dir. Güvenilir kare sayısı ve ffprobe doğrulamasından sonra FFmpeg düz alfa ile birleştirir. Sadece sahneyi içeren `review/sahne.mp4` ilerideki OCR işi için kalır.
- Fark OCR'ı bu aşamada final videoyu ve nötr referansı okumaya devam eder. [Hat sözleşmesi](hatlar/animasyon.md#bidin-iki-katmanlı-render-sözleşmesi)
