# Shorts Stüdyo (yerli macOS uygulaması)

`arayuz/` sunucusunun yerli kabuğu ve tek arayüz (web istemcisi yoktur; sunucu sayfa sunmaz). Sunucuyu kendisi başlatır ve izler; yükleme ya da mesaj göndermez.

- **Çalıştır:** `./motor.sh masaustu` (gerekirse derler, sonra açar). Sunucu kilidi canlıysa derlemez, var olan `.app`'i açar.
- **Derle:** `masaustu/paketle.sh` uygulamayı imzalar ve imzayı doğrular. Tek geçerli Apple Development sertifikasını seçer. İmzayı `STUDYO_IMZA` ile belirleyebilirsin. `--guncel-mi` kaynak özetini karşılaştırır, `--test` imzasız Swift testlerini çalıştırır.
- **Ajan:** uygulama sunucuyu hep gerçek ajanla (kum havuzu) açar; sahte ajan kipi, Ajan kipi seçicisi ve Senaryo dizini alanı kaldırıldı, eski `studyo.ajanKipi` / `studyo.senaryoDizini` kayıtları yok sayılır, `ARAYUZ_AJAN` / `ARAYUZ_SENARYO` sunucuya geçmez. Jeton kurulumu ve ön koşullar: `arayuz/README.md > Gerçek ajan`. Sunucu ön koşul eksikliğiyle açılmazsa ileti "Sunucu açılamadı" ekranında görünür. Kapanış: uygulama sunucuya SIGINT'ten sonra 12 sn, SIGTERM'den sonra 3 sn tanır; sunucunun kendi kapanışı en çok 10 sn sürer.
- **Duman:** `npm --prefix arayuz run duman -- --dene` (uygulama + duman sunucusu; ajan test sahtesidir ve yalnız duman sunucusuna enjekte edilir; `ARAYUZ_PORT` ile port, varsayılan 4390). `npm --prefix arayuz run duman:sunucu` yalnız sahte sunucuyu açar.
- **Sırlar:** Eski kayıtları **Ayarlar → Sırlar → Sırları taşı** ile kopyala. macOS kayıt başına izin isteyebilir. Geçiş mevcut yeni kayıtların üzerine yazmaz. Güvensiz yeni kayıt bildirilirse yalnız o yeni kaydı Anahtar Zinciri Erişimi’nde elle silip taşımayı yeniden dene. Claude jetonu eksik olduğu için sunucu açılamadıysa taşıma sonrasında **Yeniden dene**’yi kullan. Gerçek sunucu sırlara uygulama üzerinden erişir. Duman kipi Anahtar Zinciri’ni açmaz.
- **Yollar:** çıktı `${STUDYO_CIKTI:-~/Library/Caches/shorts-studyo/<depo yolu sha1'i ilk 12>}` altında `build/` ve `Shorts Stüdyo.app`; `masaustu/.build` oluşmaz. Depo yolu `Info.plist > StudyoDepo`'dadır.
- **Ortam:** `ARAYUZ_*`, `MOTOR_*`, `UV_OFFLINE`, `STUDYO_SUNUCU` değişkenleri `open --env` ile uygulamaya geçer. Ayrıntı: `docs/REFERANS.md`.
- **Açıkken:** uygulama zaten çalışıyorsa `open` onu yalnız öne getirir; yeni ortam değişkenleri ya da yeni derleme etkili olmaz. Önce uygulamayı kapat (⌘Q), sonra `./motor.sh masaustu`.
- **Dikkat:** sunucu bir ajan çalıştırırken depoyu Xcode'da ya da Swift dizinleyen bir düzenleyicide açma; `masaustu/.build` oluşabilir ve sunucunun bütünlük kapısı kalıcı kilit koyar.
- **Eşzamanlılık:** `paketle.sh` çıktı dizininde `.paketle.kilit` alır; derleme sırasında eski uygulama korunur, kurulum düşerse geri konur.

## Kanallar ve animasyon arayüzü (§4.21, §4.23, §4.24)

Hesap değiştirici kenar çubuğunun ilk satırındadır. Sabit kenar ve geçici katman aynı satırı kullanır. ⌃⌘1–9 uygulama menüsünden kanal seçer. Ağsız önizlemeler `ana-kanallar`, `ana-animasyon`, `kenar-kanal-sabit`, `kenar-kanal-gizli`, `kenar-kanal-ustte`, `kenar-kanal-menu` ve `kanal-menu`.

- Animasyon kanallarında ekranı açmak için `animasyon_hatti` bildirimi veya sınıf listesinin başarıyla okunması yeterlidir. Seri durumu `GET /api/animasyon/seri` ile okunur. İlk POST boş kapsam, ikinci POST soru metinlerini anahtar olarak kullanan yanıt sözlüğü gönderir. Seri kanalın dilini kullanır.
- Bölümler `GET /api/bolumler` üzerinden kenar ve ana sayfada görünür. 404 bölüm listesini gizler. Bölüm iskeletindeki boş `adimlar` dizisi boş adım listesi olarak gösterilir.
- Ücret kutusu karakter sayılarını ve sunucu tahmini tutar döndürdüğünde tutarı gösterir. Metin onayı için ücretli karakter tahmini gerekir.
- Biten YouTube tesliminde yükleme durumu başarıyla okunursa ortak Gizli yükleme onayı açılabilir. Uç hazır olana kadar paket “YouTube'a Gizli yükleme: yakında” notunu gösterir.
- YouTube ayarlarında **Vazgeç**, yerel yoklamayı durdurur ve sunucuda bekleyen bağlamayı iptal eder. Eski sunucunun 404 yanıtı sessizce karşılanır.

`--onizleme` ile animasyon sahneleri `anim-ana`, `anim-kapsam`, `anim-seri`, `anim-seri-onay`, `anim-stil`, `anim-metin`, `anim-metin-ucretsiz` ve `anim-paket`.
