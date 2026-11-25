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
