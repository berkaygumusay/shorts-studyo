# Shorts Stüdyo (yerli macOS uygulaması)

`arayuz/` sunucusunun yerli kabuğu ve tek arayüz (web istemcisi yoktur; sunucu sayfa sunmaz). Sunucuyu kendisi başlatır ve izler; yükleme ya da mesaj göndermez.

- **Çalıştır:** `./motor.sh masaustu` (gerekirse derler, sonra açar). Sunucu kilidi canlıysa derlemez, var olan `.app`'i açar.
- **Derle:** `masaustu/paketle.sh` (`--guncel-mi` kaynak özetini karşılaştırır, `--test` Swift testlerini çalıştırır).
- **Ajan:** uygulama sunucuyu hep gerçek ajanla (kum havuzu) açar; sahte ajan kipi, Ajan kipi seçicisi ve Senaryo dizini alanı kaldırıldı, eski `studyo.ajanKipi` / `studyo.senaryoDizini` kayıtları yok sayılır, `ARAYUZ_AJAN` / `ARAYUZ_SENARYO` sunucuya geçmez. Jeton kurulumu ve ön koşullar: `arayuz/README.md > Gerçek ajan`. Sunucu ön koşul eksikliğiyle açılmazsa ileti "Sunucu açılamadı" ekranında görünür. Kapanış: uygulama sunucuya SIGINT'ten sonra 12 sn, SIGTERM'den sonra 3 sn tanır; sunucunun kendi kapanışı en çok 10 sn sürer.
- **Duman:** `npm --prefix arayuz run duman -- --dene` (uygulama + duman sunucusu; ajan test sahtesidir ve yalnız duman sunucusuna enjekte edilir; `ARAYUZ_PORT` ile port, varsayılan 4390). `npm --prefix arayuz run duman:sunucu` yalnız sahte sunucuyu açar.
- **Yollar:** çıktı `${STUDYO_CIKTI:-~/Library/Caches/shorts-studyo/<depo yolu sha1'i ilk 12>}` altında `build/` ve `Shorts Stüdyo.app`; `masaustu/.build` oluşmaz. Depo yolu `Info.plist > StudyoDepo`'dadır.
- **Ortam:** `ARAYUZ_*`, `MOTOR_*`, `UV_OFFLINE`, `STUDYO_SUNUCU` değişkenleri `open --env` ile uygulamaya geçer. Ayrıntı: `docs/REFERANS.md`.
- **Açıkken:** uygulama zaten çalışıyorsa `open` onu yalnız öne getirir; yeni ortam değişkenleri ya da yeni derleme etkili olmaz. Önce uygulamayı kapat (⌘Q), sonra `./motor.sh masaustu`.
- **Dikkat:** sunucu bir ajan çalıştırırken depoyu Xcode'da ya da Swift dizinleyen bir düzenleyicide açma; `masaustu/.build` oluşabilir ve sunucunun bütünlük kapısı kalıcı kilit koyar.
- **Eşzamanlılık:** `paketle.sh` çıktı dizininde `.paketle.kilit` alır; derleme sırasında eski uygulama korunur, kurulum düşerse geri konur.

## Animasyon arayüzü (§4.24, taslak)

`animasyon_hatti` yeteneği ve `animasyon` üretim türü birlikte varsa yeni arayüz açılır. Aksi hâlde animasyon kanalı önceki yer tutucuyu kullanır. `--onizleme` ile ağsız sahneler: `anim-ana`, `anim-kapsam`, `anim-seri`, `anim-seri-onay`, `anim-stil`, `anim-metin`, `anim-metin-ucretsiz`, `anim-paket`.

- Seri okuması ve kapsam sorularının tel biçimi `Istemci.animasyonSeriIstegi` içinde izole. Taslak, POST'un `seri` kimliğini vermesini, ardından `GET /api/animasyon/seri/:seri` yanıtında `sorular: [String]` veya `bolumler` bulunmasını bekler. İlk POST boş `kapsam`, ikinci POST soru–yanıt sözlüğü gönderir.
- Bölüm listesi için ayrı uç yok. Yalnız `/api/durum` içindeki isteğe bağlı `bolumler: [{bolum, karakter, asama}]` kenara yansır. `adimlar` taslakta adım–durum sözlüğü; paket metaverisi `paket` veya `medya.paket` içinden okunur. Tel biçimleri ilk sunucu entegrasyonunda doğrulanmalı.
- Bölüm yükleme ucu ve dil alanı tanımlanmadığı için yükleme/dil seçimi yok. Instagram paylaşımı uygulama dışında kalır.
