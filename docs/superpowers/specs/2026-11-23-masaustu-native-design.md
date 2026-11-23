# Shorts Stüdyo: native macOS uygulaması — tasarım

Tarih: 2026-11-23 · Durum: kullanıcı onayı bekliyor (yapıcı denetiminden geçti)
Üst belgeler: `2026-11-22-shorts-studyo-arayuz-design.md` (akış, kapılar, güvenlik), `2026-11-22-plan-2c-ekranlar-design.md`
(ekranların içeriği ve durum tablosu; bu not onların **görünümünü ve kabuğunu** değiştirir, davranışını değil).
Taslaklar (yerel, git dışı): `.superpowers/brainstorm/55449-1795415771/content/` — `tema-yonleri.html`, `tema-gumus.html`
(seçilen: 2), `ekranlar-native.html` (dört ekran "uygun").

## Amaç ve neden

Kullanıcı Plan 2c'nin tarayıcıda açılan web arayüzünü beğenmedi ve web uygulaması istemiyor. İstediği: Mac'e özgü,
gerçek bir masaüstü uygulaması; görünüm baştan, Linear + Raycast karışımı, yalnız siyah ve gümüş tonları.

## Kullanıcının verdiği kararlar

1. **Tema yönü C:** Linear'ın sade düzeni ve ince çizgileri + Raycast'ten ortada komut çubuğu (⌘K).
2. **Renkler:** siyah, açık gümüş, koyu gümüş. **Tek istisna kırmızı**, yalnız hata ve kilit için (taslak "2").
3. **Kabuk D: tamamen native SwiftUI.** Bütün ekranlar Swift'te yeniden yazılır; sunucu kalır.
4. **React istemcisi silinir** (`arayuz/istemci/`), native ekranlar aynı işi tam yaptığı anda.
5. Dört ekranın taslağı (yeni keşif + tür, metin onayı, üretim, bitmiş video) ve konu kartları "uygun".

## Hedefler

1. `Shorts Stüdyo.app` macOS'ta açılır; Node sunucusunu (`arayuz/src`, Hono) kendi alt süreci olarak başlatır, kapanınca durdurur.
2. Sahte ajanla tam akış uygulamada yürür: oyun adı → tür → konu (insan kapısı 1) → metin onayı (insan kapısı 2) → üretim → bitmiş video.
3. 2c'nin her keşif/iş durumu için bir görünüm vardır (2c durum tablosu aynen geçerli).
4. Kullanıcı hiçbir belirteç ya da adres kopyalamaz.

## Hedef olmayanlar

Gerçek ajan (Plan 2b, ayrı oturumda sürüyor). Galeri, karşılaştırma, todolar, müzik değiştirme (Plan 3; kenarda soluk
"Galeri · Plan 3" satırı kalır). Açık tema. App Store, imzalama/notarization, otomatik güncelleme. Başka bilgisayara dağıtım.
Windows/Linux.

## Olmaması gerekenler (anti-hedef)

- Tek tıkla ya da yanlışlıkla konu onayı veya üretim başlaması (2c kuralları aynen; ⌘K ve klavye kısayolları da bu iki
  kapıyı **tetikleyemez** — yalnız odak/gezinme yapar, kapı düğmesine basılması gerekir).
- Belirtecin ya da oturum çerezinin diske, günlüğe, `UserDefaults`'a, Anahtarlık'a ya da sunucu dışında bir yere yazılması.
- Sunucunun reddettiği bir durumun ekranda "başarılı" görünmesi.
- Ajanın yazdığı metnin biçimlendirilmiş içerik olarak işlenmesi (yalnız düz `Text`; Markdown/AttributedString yorumu yok).
- Kilitli sunucuda "yeniden başlat" denmesi (doğru ileti: "`isler/.arayuz.kilitli` dosyasını incele, sil, sonra aç").
- Uygulama kapandığında arkada sahipsiz bir Node süreci kalması.
- Herhangi bir yükleme / gönderme düğmesi.

## Kısıtlar

- Yalnız Mac; Xcode + Swift 6.2 kurulu, Rust yok, Node 22 sistemde.
- AGENTS.md kuralları: yükleme yok, mesaj yok, zamanlayıcı yok, `onayla` yalnız insan; `bin/kontrol.py` gevşetilmez.
- Bütünlük kapısı (2a): ajan çalışırken korunan yollarda değişiklik → kalıcı kilit. Yeni uygulama kodu da korunan yollara eklenir.
- Plan 2b uyumu: gerçek ajan kum havuzunda çalışacak; 127.0.0.1'e ağ erişimi yok, motor.sh/npm/node çalıştıramaz, terminale ve
  tarayıcı profiline erişemez. Native uygulama bu kum havuzunun **dışında**, kullanıcı süreci olarak çalışır.
- 2b oturumu (`claude/plan-2b-9ef509`) aynı anda sunucu tarafında çalışıyor. Bu iş sunucuda **yalnız** aşağıdaki "Sunucu
  değişiklikleri" bölümüne dokunur; birleştirme sırasında çakışma olursa kullanıcıya sorulur.
- Testler gerçek `isler/`, `kuyruk/`, `inceleme/` klasörlerine dokunmaz (geçici kökler).

## Yaklaşımlar

| | Ne | Bedeli | Karar |
|---|---|---|---|
| A | SwiftUI kabuk + WKWebView içinde mevcut React ekranları | az Swift; ama ekranlar web olarak kalır | önerildi, seçilmedi |
| B | Electron | ~200 MB, ikinci bir Node (bütünlük kapısı sistem `node`'u korur) | seçilmedi |
| C | Tauri | Rust kurulu değil, üçüncü dil, A'ya göre artısı yok | seçilmedi |
| **D** | **Tamamen native SwiftUI, sunucuyla HTTP** | 2c ekranları ve istemci testleri yeniden yazılır; Plan 3 ekranları da Swift'te | **kullanıcı seçti** |

Neden D: kullanıcı web hissinden tamamen kurtulmak istiyor. Bedeli (iş büyüklüğü, React testlerinin Swift testleriyle
değişmesi) kullanıcıya söylendi ve kabul edildi.

## Mimari

```
Shorts Stüdyo.app (SwiftUI, kullanıcı süreci)
  ├─ SunucuSureci: motor.sh arayuz'u alt süreç olarak başlatır, stdout'tan belirteç satırını okur, kapanışta durdurur
  ├─ Istemci: URLSession (ephemeral; çerez yalnız bellekte) → http://127.0.0.1:<port>/api/*
  ├─ OlayAkisi: SSE (GET /api/kesif/:kimlik/olaylar, GET /api/is/:ad/olaylar; ?sonra=N / Last-Event-ID ile sürdürme)
  │    → URLSession.bytes satır satır; kenar listesi /api/durum'u 3 sn'de bir yoklar (2c ile aynı; benim kararım)
  └─ Ekranlar (SwiftUI) ← gözlemlenebilir durum modeli
Node sunucusu (değişmeden kalan çekirdek: akış, kapılar, bütünlük, sıra, motor)
  └─ ajan (2a: sahte; 2b: gerçek, kum havuzunda)
```

### Kod yeri ve derleme (benim kararım)

- Yeni dizin `masaustu/`: Swift Package (SwiftPM). Hedefler: `StudyoCekirdek` (API türleri, istemci, SSE ayrıştırıcı, durum
  modeli, metin/etiket eşlemeleri — UI'sız, test edilebilir), `ShortsStudyo` (SwiftUI uygulaması), testler (`swift test`).
  Xcode projesi yok: düz metin dosyaları, ajanların düzenlemesi ve gözden geçirmesi kolay.
- `.app` paketi bir betikle kurulur (`masaustu/paketle.sh`: `swift build -c release` + `Info.plist` + simge → `Shorts Stüdyo.app`).
  Derleme çıktısı depo dışında (`~/Library/Caches/shorts-studyo/` gibi) ya da git dışı, korunan kökler dışında bir yerde.
- `./motor.sh masaustu`: uygulama eskiyse derler, sonra açar. Uygulama Dock'a sürüklenebilir; açılınca depo yolunu
  paketlenirken `Info.plist`'e yazılan değerden alır.
- `masaustu/` korunan köklere eklenir: `arayuz/src/butunluk.ts` içindeki sabit `DEPO_GORELI` dizisine (ajan uygulamanın
  kodunu değiştiremez). SwiftPM'in varsayılan `.build/` dizini `masaustu/` altına düşeceği için derleme **her zaman**
  `--build-path <depo dışı>` ile yapılır; aksi hâlde her ajan çalışmasında içerik özeti alınır. Sunucu çalışırken derleme yapılmaz
  (2c'deki kural aynen; `motor.sh masaustu` çalışan sunucu kilidini görürse derlemez).

### Sunucuyu başlatma ve oturum (benim kararım; güvenlik modelinin bilinçli değişikliği)

Bugün: sunucu tek kullanımlık belirteci stdout'a `http://127.0.0.1:<port>/?b=<belirteç>` satırıyla yazar; tarayıcı `GET /?b=`
ile çereze çevirir. Native uygulamada:

1. Uygulama `motor.sh arayuz`'u alt süreç olarak başlatır (ortam: `ARAYUZ_AJAN`, `ARAYUZ_SENARYO`, `ARAYUZ_PORT`; stdout/stderr
   boruyla uygulamaya gelir, belirteç satırı hiçbir yere yazılmaz).
2. stdout'ta npm başlığı ve "açılış: …" satırı da vardır; uygulama yalnız `http://127.0.0.1:<port>/?b=<belirteç>` biçimine
   uyan satırı seçer (stderr ayrı okunur). Belirteci ayrıştırır, `POST /api/oturum` ile (gövde `{"belirtec": "..."}`, `X-Arayuz: 1`) çereze çevirir. Çerez
   ephemeral `URLSession`'ın bellekteki çerez deposunda kalır.
3. Sonraki her istek bu çerezle gider; POST'lar `X-Arayuz: 1` taşır (değişmez).
4. Uygulama kapanırken sunucuya SIGINT, makul süre sonra SIGTERM; süreç grubu sahipsiz kalmaz. Uygulama çökerse sunucu
   kendi tek örnek kilidiyle (`isler/.arayuz.kilit`, ölü pid) bir sonraki açılışta güvenle yenilenir (2a davranışı).

**Çıkış ve pencere (kullanıcı kararı A):** Sunucunun SIGINT işleyicisi (`ana.ts` > `kapat`) süren işi ve sıradakileri
iptal eder; iş "yarıda" kalır. Bu yüzden ⌘Q (ve Dock'tan Çık) sırasında bir iş ya da keşif sürüyorsa ya da sıradaysa uygulama
önce sorar: "Üretim sürüyor; çıkarsan iş yarıda kalır. Yine de çık?" (varsayılan düğme "Vazgeç"). Hiçbir şey sürmüyorsa
sormadan çıkar. Son pencereyi kapatmak uygulamayı kapatmaz; sunucu ve iş sürer, Dock simgesine tıklayınca pencere yeniden
açılır. Sahipsiz Node kuralı yalnız çıkışa bağlıdır.

Korunanlar: yalnız `127.0.0.1`, Host denetimi, tek kullanımlık belirteç, HttpOnly çerez, `X-Arayuz`, tek örnek kilidi,
bütünlük kapısı ve kalıcı kilit. Değişen: belirteç değişimi tarayıcı yönlendirmesi yerine bir POST ucu; tarayıcı yok, Origin
ve Sec-Fetch-Site başlıkları gelmez (gelirse bugünkü gibi denetlenir). 2b ile ilişkisi: ajan kum havuzunda 127.0.0.1'e
ulaşamaz ve uygulamanın belleğini göremez; tarayıcı profili artık hiç kullanılmadığı için "tarayıcı profiline erişemez"
kuralı kendiliğinden güçlenir.

### Sunucu değişiklikleri (yalnız bunlar)

| Değişiklik | Neden |
|---|---|
| `POST /api/oturum` (belirteç → çerez; kullanılmış/yanlış belirteç 403). `sunucu.ts`'deki `/api/*` ara katmanında açık istisna: çerez istemez ve kilitliyken 423 vermez (kilit perdesini görebilmek için oturum açılabilmeli); `X-Arayuz: 1` ve JSON şartı kalır | native oturum |
| `GET /`, `GET /assets/*` ve istemci dizini (`statik.ts`, `istemciDizini`, CSP'nin istemciye özgü kısmı) kaldırılır | React istemcisi silindi |
| `motor.sh arayuz`'dan istemci derleme adımı (`guncel-mi.mjs`, `istemci:derle`) çıkar; yeni `motor.sh masaustu` | aynı |
| Korunan köklere `masaustu/` eklenir | bütünlük kapısı |
| `package.json`'dan React/Vite/jsdom/testing-library bağımlılıkları ve istemci tsconfig'i çıkar; `denetle` yalnız sunucu | aynı |

Diğer bütün uçlar ve şemalar aynen kalır; native istemci 2c'nin kullandığı uçların tamamını kullanır: `GET /api/durum`,
`GET /api/turler`, `POST /api/kesif`, `GET /api/kesif/:k`, `GET /api/kesif/:k/olaylar`, `POST /api/kesif/:k/{oyun,tur,konu,iptal}`,
`GET /api/is/:ad`, `GET /api/is/:ad/olaylar`, `GET /api/is/:ad/medya/{video,paylas,kareler,kanca}`,
`POST /api/is/:ad/{metin-duzelt,metin-onayla,durdur,surdur}`. Yeni genel olay akışı eklenmez.

### Geçici köklerle çalıştırma (benim kararım)

Uygulama açılışta kendi ortamındaki `MOTOR_DEPO`, `MOTOR_ISLER`, `MOTOR_KUYRUK`, `MOTOR_INCELEME`, `MOTOR_KESIF`,
`MOTOR_ISLENEN`, `ARAYUZ_TEST`, `UV_OFFLINE`, `ARAYUZ_AJAN`, `ARAYUZ_SENARYO`, `ARAYUZ_PORT` değişkenlerini alt sürece
geçirir (ayarlardan önce gelir). `npm --prefix arayuz run duman` (`test/duman/sunucu.ts`) React'le birlikte silinmez,
uyarlanır: geçici kökleri kurar ve tarayıcı yerine uygulamayı bu ortamla açar. Elle doğrulama ve kilit perdesi denemesi
bununla yapılır. Test kipi koruması (`ARAYUZ_TEST` gerçek köklerle reddedilir) sunucuda olduğu gibi kalır.

### Plan 2b ile birleşme (benim kararım)

Bu dal bugünkü tabandan ilerler; "gerçek" ajan ayarı şimdi eklenmez. Hangisinin önce birleşeceğine iş bitince kullanıcı
karar verir; çakışma (`ana.ts`, `motor.sh arayuz`) çıkarsa kullanıcıya sorulur.

## Görünüm

Taslaklarla birebir dil. Değerler başlangıçtır; tek yerde (`Tema.swift`) tanımlanır, ekranlar ham renk yazmaz.

| Belirteç | Değer | Kullanım |
|---|---|---|
| zemin | #0A0A0B | ana içerik |
| kenar | #060607 / yarı saydam koyu (NSVisualEffect, `.sidebar`) | sol liste |
| yuzey | #111113, çizgi #202023 | kartlar, kutular |
| gumusAcik | #F4F4F5 → #C4C4C9 (dikey geçiş) | birincil düğme, seçili metin |
| metin | #E4E4E7 · ikincil #7C7C84 · soluk #5C5C63 | yazı |
| secili | çerçeve #A1A1AA | seçili kart/öğe |
| hata | #E5484D | **yalnız** hata, kilit, uyarı işareti |

- **Durum işaretleri (renk değil şekil):** ● kanıt var / bitti-iyi, ◌ bilinmiyor / bekliyor, ◐ sürüyor, ✓ tamam, ○ henüz
  değil, ✕ hata (kırmızı). Erişilebilirlik etiketi her işarette metin olarak vardır.
- **Birincil düğme** parlak gümüş, siyah yazı. Yalnız ilerleten eylemler: "Taramayı başlat", "Bu konuyla devam",
  "Onayla ve üret", "Finder'da göster". "Durdur" ve diğerleri koyu çerçeveli ikincil düğme.
- **Pencere:** macOS trafik ışıkları kenar çubuğunun üstünde (`.hiddenTitleBar` / birleşik araç çubuğu), ayrı başlık şeridi
  yok. Üstte: konum adı + ortada ⌘K komut çubuğu. Altında adım şeridi: Oyun · Tür · Konu · Metin · Üretim · Video
  (geçilen soluk gümüş "✓", bulunulan çerçeveli, gelecek soluk).
- **Yazı:** SF Pro; metin onayındaki metin gövdesi New York (serif), 15 pt; günlük SF Mono.
- Yalnız koyu görünüm (`.preferredColorScheme(.dark)`).

## Ekranlar (davranış 2c'den aynen; yalnız görünüm ve kabuk yeni)

- **Kenar listesi:** "＋ Yeni keşif ⌘N", Keşifler, İşler (her satırda şekil işareti + kısa durum etiketi), soluk
  "Galeri · Plan 3". Kaynak `GET /api/durum`; SSE ya da periyodik yenileme (kurucunun kararı, 2c'nin yaptığıyla aynı sıklık).
- **Yeni keşif + tür:** tek sütun; oyun adı alanı → "✓ Tanındı: …" ya da "Hangisini kastettin?" seçenekleri; tür düğmeleri
  tek seçim, "Film / dizi · yakında" kilitli; disk alanı az uyarısı; üretim sürüyorsa "sırada — üretim bitince başlar".
- **Konu kartları:** iki sütunlu kartlar (küçük resim `i.ytimg.com`, başlık, video sayısı, kaynak durumu, klip süresi);
  seçili kart gümüş çerçeve; "Bu konuyla devam" ayrı birincil düğme (insan kapısı 1); tıklanamayan kartta neden yazar.
- **Metin onayı (insan kapısı 2):** solda metin belgesi (düzenlenebilir), süre/kelime sayısı, düzeltme notu, iki onay kutusu
  ("Metni okudum…", uyarı varsa "Uyarıyı gördüm…"); "Onayla ve üret" kutular işaretlenene kadar pasif; "Notla yeniden yaz".
  Sağda iddia → kanıt listesi ve kanca seçenekleri. Bayat taslak koruması (2c: metin bu arada değiştiyse uyarı ve iki
  sürümü gösterme) aynen.
- **Üretim:** solda o anki adım adı, "adım n / 12", ilerleme çubuğu, "Şu an:" satırı, motor günlüğü (SF Mono, kaydırmalı);
  sağda 12 adımın listesi şekil işaretleriyle; "Durdur" / "Sürdür" ikincil.
- **Bitmiş video:** solda dikey oynatıcı (AVKit `VideoPlayer`; medya `GET /api/is/:ad/medya/video`, çerez
  `AVURLAssetHTTPCookiesKey` ile ya da kurucunun seçtiği eşdeğer yolla); sağda "Finder'da göster" (paket dizini), "Yolu
  kopyala" (NSPasteboard), "Kontrol raporu" (düz metin sayfa), "Ajanın yazdığı, onaydan geçmeyen metinler" başlığı altında
  başlıklar / açıklama / sabit yorum / ekran yazıları; "Kanca karesi", "Kare sayfası" görselleri.
- **Kilit perdesi:** sunucu `kilitli` olunca bütün pencereyi kaplayan perde, kırmızı ✕, neden ve kilit iletisi; hiçbir
  eylem yok.
- **Sunucu açılamadı ekranı:** alt süreç başlamazsa ya da kilit dosyası yüzünden çıkarsa stderr'in son satırları ve
  ne yapılacağı (ör. kilit iletisi, "arayuz zaten açık"). "Yeniden dene" yalnız kilit dışı hatalarda.
- **⌘K komut paleti:** işlere/keşiflere git, yeni keşif, Finder'da göster gibi **gezinme** komutları. Kapıları tetikleyen
  komut yok.
- **Menü çubuğu:** standart Uygulama/Dosya/Düzen/Pencere menüleri; ⌘N yeni keşif, ⌘K palet, ⌘, ayarlar.
- **Ayarlar (⌘,):** ajan kipi (şimdilik yalnız "sahte"; 2b birleşince "gerçek" eklenir), sahte senaryo dizini, port. Bu
  değerler `UserDefaults`'ta; belirteç/çerez asla.
- **Ayarlar > Ajan modelleri (2b'den gelen istek; sunucu ucu 2b'de):** `GET /api/ajan/modeller` bir genel model ve aşama
  başına isteğe bağlı model döner (`modeller`, `genel`, `asamalar` — null = genel model, `asama_adlari`, `gecerli`); `POST`
  aynı uca `{genel, asamalar}` (kısmi) gönderir, 200'de yeni durumu gösterir, 400/423'ü görünür ileti yapar. Bölüm bir
  "Genel model" seçicisi ve her aşama için "Genel modeli kullan" varsayılanlı seçiciden oluşur; altında "Değişiklik sonraki
  ajan koşularından itibaren geçerli" satırı. Uç yoksa (404, 2b henüz birleşmedi) bölüm gizlenir. Sözleşme 2b oturumunda
  kesinleşir; değişirse plan uyarlanır. Gerçek ajanın "giriş gerekli" ve "bütçe/süre aşıldı" hataları mevcut hata gösterimiyle
  çıkar, ayrı alan yok.

## Test ve bitiş ölçütü

- **Swift:** `swift test` — `StudyoCekirdek` için birim testleri: API türlerinin 2c JSON örnekleriyle çözülmesi, SSE
  ayrıştırıcı, belirteç satırı ayrıştırıcı, durum → etiket/işaret eşlemesi, kapı düğmelerinin etkinlik kuralları (iki kutu,
  bayat taslak), hata yanıtlarının görünür iletiye dönmesi. Gerekirse yakalanmış gerçek sunucu yanıtlarıyla (sahte ajan) bir
  bütünleşme testi: geçici köklerde sunucuyu başlat, oturum aç, akışı API düzeyinde yürüt.
- **Sunucu:** mevcut 2a/2c sunucu testleri geçer; yeni `POST /api/oturum` testleri; kaldırılan statik uçların testleri
  silinir/uyarlanır. React istemci testleri istemciyle birlikte silinir (kullanıcı onayladı).
- **Python:** 129 test ve `./motor.sh kontrol bigfoot` geçer.
- **Elle doğrulama (ana oturum yapar):** uygulama açılır, sahte ajanla tam akış: oyun adı → tür → konu → metin onayı →
  üretim → video; kapanınca Node süreci kalmaz; kilit perdesi bir kez tetiklenip görülür (geçici kökte).
- Push yok. `kuyruk/ONAY.md`, `isler/`, `inceleme/`, `kesif/`, `.superpowers/` commit'e girmez.

## Kurucuya bırakılanlar

SwiftUI bileşen yapısı ve dosya bölümü, durum modelinin biçimi (`@Observable`), SSE yeniden bağlanma politikası, simge
tasarımı (siyah zemin, gümüş işaret; basit), `paketle.sh` ayrıntıları, derleme çıktısının tam yeri, ayar anahtar adları,
kenar listesinin yenileme yöntemi.

## Çalışma kuralı

Geliştirmeyi Sonnet alt ajanlar, denetimi Opus alt ajanlar yapar; ana oturum kod yazmaz, yönetir ve sonucu kendisi doğrular.
