# arayuz — yerel sunucu (native uygulamanın arka ucu)

Motorun (`motor.sh` + `bin/*.py` + `montaj/kur.py`) üstünde çalışan, yalnız bu bilgisayarda dinleyen küçük bir HTTP/JSON sunucusu
(Node 22 + TypeScript + Hono). Tek arayüzü native macOS uygulaması "Shorts Stüdyo"dur (`masaustu/`, `./motor.sh masaustu`); uygulama bu sunucuyu kendisi başlatır ve
izler. Sunucuda web istemcisi ya da statik sunum yoktur. Hattı aşamalı sürer ve iki yerde durup insanı bekler:

1. **Konu seç.** Oyun adı -> tür -> tarama -> konu kartları. Bir kartı tıklamak motorun `onayla` adımıdır (insan kapısı 1).
2. **Metni onayla.** Ajanın yazdığı metin senin görmenle dondurulur; bu onay ücretli sesi ve render'ı başlatır (insan kapısı 2).
   Sonrası: ses, kurgu (ajan), `kur`, `kontrol`, `paket` -> `kanallar/easter-egg-lab/inceleme/<tarih>-<iş>/`. Hiçbir şey yüklenmez ya da gönderilmez.

Ajan bir arayüzün arkasındadır ve **güvenilmezdir**: her çalışmanın öncesi ve sonrası korunan dosyalar karşılaştırılır.
Ajan, Claude Agent SDK ile çalışan **gerçek ajandır** (aşağıda). Sahte ajan kipi kaldırıldı: sahte ajan yalnız test koduna aittir (`test/yardimci/sahte-ajan.ts`), ürün kodu onu içermez ve sunucu hiçbir ortam değişkeniyle ya da seçenekle ona geçmez.

## Başlatma

Uygulama bu komutu kendisi çalıştırır (`./motor.sh masaustu`); elle başlatmak isteyen için (sunucu ve API denemesi):

```sh
./motor.sh arayuz
```

| Değişken | Anlamı |
|---|---|
| `ARAYUZ_AJAN` | kullanma. Boş ya da `gercek` zararsızdır (yok sayılır); başka dolu değer, sahte koşu ücretsiz sanılmasın diye başlatmayı "sahte ajan kipi kaldırıldı" iletisiyle reddeder. `ARAYUZ_SENARYO` da yok sayılır |
| `ARAYUZ_PORT` | varsayılan 4317 |
| `MOTOR_DEPO`, `MOTOR_ISLER`, `MOTOR_KUYRUK`, `MOTOR_INCELEME`, `MOTOR_KESIF`, `MOTOR_ISLENEN`, `MOTOR_IZIN`, `MOTOR_MARKA` | depo ve EEL veri köklerini değiştirir. Varsayılan kökler `kanallar/easter-egg-lab/` altında |

Başlayınca iki satır yazar: yarıda kalan iş/keşif sayıları ve **tek kullanımlık belirteç satırı** (biçim değişmez):

```
açılış: 0 iş, 0 keşif yarıda işaretlendi; okunamayan kayıt: 0
http://127.0.0.1:4317/?b=<belirteç>
```

Native uygulama bu satırı okur ve belirteci `POST /api/oturum` ile çereze çevirir; belirteç bir kez geçerlidir (ikinci kullanım 403).
Satır tarayıcıda açılmak için değildir: `GET /` ve `/?b=` 404 JSON verir ve belirteci harcamaz; statik dosya sunulmaz.
Belirteç yalnız belleğe ve bu satıra yazılır; dosyaya, günlüğe ya da API yanıtına girmez. Sunucuyu `Ctrl+C` ile durdur.
`/api/...` uç noktaları `src/sunucu.ts`'tedir. Her yanıtta `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`.

Önceki videolar (salt okunur): `GET /api/paketler`, `GET /api/paket/:kimlik`, `GET /api/paket/:kimlik/medya/:anahtar`
(`video|paylas|kareler|kanca`, Range destekli). `kanallar/easter-egg-lab/inceleme/<yyyy-aa-gg>-<ad>/` altındaki, uygulamanın bir işine ait olmayan
(`paket` alanı aynı gerçek yolu göstermeyen) paketleri listeler; bağ ve sert bağ reddedilir, hiçbir uç yazmaz. `YAYIN.md`
bölümleri eksik ya da bozuksa `yayin: null` döner (uydurma yok); metinler güvenilmez ajan çıktısıdır.

Eski sahte kipten kalan kayıtlı oturum kimlikleri (`sahte-<aşama>`) gerçek ajanda geçerli bir UUID olmadığından CLI'ya gitmeden "oturum bulunamadı" sayılır (`GercekAjan.calistir`); keşif ve iş akışı bunu oturumsuz bir kez yeniden dener (`AjanOturumYokHatasi`).

Testler: `npm --prefix arayuz test` (sunucu projesi, node); `npm --prefix arayuz run denetle` = `tsc --noEmit`.

## Gerçek ajan

Başlatma (yalnız macOS; `sandbox-exec` gerekir):

```sh
./motor.sh arayuz
```

Uygulama sunucuyu hep bu yolla açar (Ayarlar'da ajan seçimi yoktur). Ön koşul eksikse sunucu
açılmaz ve uygulama aynı Türkçe iletiyi "Sunucu açılamadı" ekranında gösterir; jetonu kurup "Yeniden dene" yeter. Uygulamanın çocuk ortamına
`HOME`/`USER`/`PATH` geçer; jeton ve `ANTHROPIC_*`/Cartesia anahtarları geçmez (jetonu sunucu Anahtar Zinciri'nden kendisi okur).

Sunucu başlamadan önce şunları denetler (eksikse tek satırlık Türkçe hata verip çıkar, kilit almaz):
test kipi kapalı, macOS, `sandbox-exec`, Claude Code ikilisi (`npm --prefix arayuz ci` kurar), Anahtar Zinciri'nde jeton,
`ayar.json > ajan`.

### Jeton kurulumu (kendi Terminal'inde)

Jetonu sunucu ya da bir ajan değil, sen kurarsın. Jeton bir yıllıktır; yenilemek için aynı komutlar (`-U` günceller):

```sh
claude setup-token
security add-generic-password -U -s shorts-studyo-claude -a "$USER" -w
clear && printf '\e[3J'
security find-generic-password -s shorts-studyo-claude >/dev/null && echo var
```

`-w` değersiz verilince `security` jetonu komut satırı yerine istemden okur; böylece jeton komut satırına ve kabuk geçmişine
girmez. `clear && printf '\e[3J'` ekranı ve kaydırma belleğini temizler; `setup-token` jetonu terminale bastığı için aksi halde jeton kaydırma belleğinde kalır. Son komut yalnız varlığı denetler, jetonu **basmaz**.

**Uyarı:** `setup-token` çıktısı terminalde satır kayarak görünür. Jetonun **tamamını** kopyala; kesik kopya
`401 OAuth access token is invalid` verir. Jetonu basmadan uzunluk denetimi:

```sh
security find-generic-password -s shorts-studyo-claude -w | awk '{ print length($0) }'
```

(Çalışan jeton 108 karakterdi; 80 civarı kesik demektir.)

### Jeton nerede durur

Anahtar Zinciri'nde (servis `shorts-studyo-claude`), sunucu belleğinde ve ajan sürecinin ortamında (`CLAUDE_CODE_OAUTH_TOKEN`).
Hiçbir dosyaya, günlüğe, olay akışına, HTTP yanıtına ya da tarayıcıya yazılmaz.

### Ajan evi

Ajan `~/Library/Application Support/shorts-studyo` altında çalışır (`HOME`); yapılandırma `<ajan evi>/claude`
(`CLAUDE_CONFIG_DIR`). Oturum dökümleri orada kalır; dizini silmek güvenlidir.

Çalışan ajan kaydı (kapanışta silinir) ajan evinde değil, `~/Library/Application Support/shorts-studyo-kayit/<isler kökü özeti>.json`
altındadır (0700/0600; kum havuzu bu dizini okuyup yazamaz). Sunucu çökerse bir sonraki başlangıç artık grubu
yalnız komut satırı kendi Claude ikilisi ve kayıtlı başlangıç zamanı eşleşiyorsa öldürür.

Motor komutlarının (`motor.sh`; kimlik ve onayla hariç) süreç grubu için aynı dizinde ayrı bir kayıt (`<özet>.motor.json`) tutulur ve
açılışta aynı kuralla (grup yaşıyor, başlangıç zamanı eşleşiyor, komut satırı `motor.sh`) temizlenir. Her komutun süre sınırı vardır
(topla 60 dk, kur 30 dk, zaman 15 dk, diğerleri 10 dk); aşılırsa süreç grubu öldürülür ve iş `süre sınırı` hatasıyla `hata` olur.
İptal sinyali onayla dışındaki bütün uzun komutlara ulaşır.

### İş akışı hata yolları

- `goruntu_yetersiz` (yetersiz kaynak ya da ajanın görüntüyü yetersiz bulması) iş `surdur` ile `topla`'dan yeniden başlar; onay yinelenmez.
- Anlatım `sik` sonrası 59 sn'yi aşarsa ya da kontrol yalnız metin kaynaklı maddelerden (süre, kanca) düşerse kurgu turu harcanmadan iş metin
  onayına döner; insanın onayladığı metin taslağa geri yazılır.
- Düzeltme turundan dönen taslak diske yazıldıysa sürdürme ajanı yeniden koşturmadan taslaktan kurar; son bakışın nedeni (`bakis`) kalıcıdır.
- Son bakış ajanı sınır/çıktı hatasıyla düşerse video atılmaz; `kare_uyarilari`'na "son bakış yapılamadı: insan baksın" eklenir.
- Kontrol rapor üretmeden çökerse `kur` sıfırlanır; yalnız `surdur` yeniden render eder. Üretim girişinde ve `surdur`'da disk < 2 GB ise reddedilir.
- Temizlikte `kaynak/` ve `ara/` silinir; `bitti` yazıldıktan sonra olay günlüğü yazılamasa da iş `hata` olmaz.

### Kum havuzu

Ajan `sandbox-exec` profili içinde çalışır: **ağ** yalnız dış adresler (yerel adres yok: `127.0.0.1`/`::1`'e bağlanamaz),
**çalıştırma** yalnız Claude Code ikilisi, **okuma** yalnız aşama kökleri, **yazma** depo içinde hiçbir yerde yok (yalnız koşu
dizini ve ajan evi). Kurgu taslağını ajan değil sunucu yazar.

### Sınırlar ve modeller

Aşama başına tur, süre ve bütçe sınırları `ayar.json > ajan > sinirlar` içindedir. Model seçimi `GET/POST /api/ajan/modeller`
ile yapılır (genel model ve aşama başına). Bütçe, liste fiyatlarından yapılan bir **tahmindir**: abonelik kullanıyorsun, fatura
değildir.

Anthropic, üçüncü taraf ürünlerin claude.ai girişi sunmasını yasaklar; bu sunucu bunu bir hizmet olarak sunmaz, yalnız senin
kendi bilgisayarında, kişisel ve yerel kullanım içindir.

**Bilinen sınır:** kum havuzunun kapsamı dışında kalanlar var: Mach servisleri ve Apple Events profille kapatılamaz; `setsid` ile
süreç grubundan kaçan bir torun süreç, kapanış dizisi tarafından görülmez.

## Güvenlik modeli (kısaca)

- **Yalnız `127.0.0.1`.** Başka bir adresten (ör. yerel ağ IP'si) bağlantı kurulamaz. `Host`, `Origin` ve `Sec-Fetch-Site`
  her istekte denetlenir; DNS rebinding ve başka sitelerden gelen istekler 403 alır.
- **Tek kullanımlık belirteç -> HttpOnly çerez.** `/api/*` çerezsiz (GET dahil) 403. Çerez `SameSite=Strict`.
  Belirteç `POST /api/oturum` (`{"belirtec": ...}`) ile değiştirilir; bu tek uç çerez ve kilit aramaz
  (yalnız `POST` + tam yol), Host/Origin/`Sec-Fetch-Site`, `X-Arayuz`, JSON ve 64 KB kurallarını aynen uygular.
- **`X-Arayuz: 1` başlığı + JSON.** Her POST bu başlığı ve `Content-Type: application/json` ister; basit form gönderimi geçmez.
- **Tek örnek kilidi.** `kanallar/easter-egg-lab/isler/.arayuz.kilit` (pid içerir). Aynı köklerde ikinci sunucu başlamaz ve hiçbir işin durumunu
  değiştirmez; ölü pid'li bayat kilit güvenle yenilenir. Kilit kapanışta silinir.
- **Bütünlük kapısı ve kilit.** Ajan çalışırken motorun kendisi (`bin/`, `montaj/`, `istemler/`, `ayar.json`, `motor.sh`, `kanallar/easter-egg-lab/izin/`,
  `arayuz/` …), depo kökünün girdi listesi ve kökteki düzey dosyalar (yeni `pyproject.toml` gibi), motorun PATH'inde
  çalıştırdığı araçlar (`bash`, `python3`, `uv`, `ffmpeg`, `ffprobe`, `yt-dlp`, `node`, `npm`, `npx`) ve PATH dizinlerinin girdi
  listesi (öne yeni bir ikili konması) ile işin onaylı metni / çekim tablosu korunur. Biri değişirse iş `hata` olur ve sunucu
  **kilitlenir**: durum `kilitli: true`, `POST /api/oturum` dışındaki tüm POST'lar 423. Keşif ajanının izinli tek yolu kendi olay günlüğüdür: onun her
  ihlali de kilitler. Ajan başka bir işin dosyasına dokunduysa o iş de `kurcalandi` + `hata` olur.
  Kilit **kalıcıdır**: `kanallar/easter-egg-lab/isler/.arayuz.kilitli` (`{neden, zaman}`) yazılır ve sunucu, korunan dosyaları denetleyip bu dosyayı
  elle silene kadar yeniden **açılmaz**.
- **Kapanış.** SIGINT/SIGTERM'de çalışan iş iptal edilir (motor süreç grupları öldürülür; çöküşten kalan artık gruplar açılışta, yalnız kimliği doğrulanırsa öldürülür), bekleyen işler düşürülür, kuyruğun
  boşalması en çok 10 sn beklenir. Kuyrukta (`sirada`) ya da çalışırken kalan işler yeniden açılışta `yarida` olur ve sürdürülebilir.
- **Tıklanan kart = onaylanan = indirilen.** İş kaydı kartın video kimliklerini tutar; motorun kaydı `onayla`'dan önce ve
  `onaylanan.jsonl` `topla`'dan önce aynı kümeyi taşımıyorsa adım "konu değişti; keşfi yenile" ile hata olur.
- **İki insan kapısı yalnız kimliği doğrulanmış HTTP isteğiyle açılır.** `onayla` yalnız "konu seç" isteğinde; ses/render
  yalnız "metni onayla" isteğinde (`taslak_sha` ile: gördüğün taslak değiştiyse onay reddedilir). Hiçbir ajan çıktısı bunları tetikleyemez.
  `POST /api/is/:ad/metin-onayla` isteği kabul edilince **202** ve kabul anındaki kayıtla (`durum: "sirada"`) hemen döner;
  doğrulama, rezervasyon ve taslak sha denetimi bundan önce yapılır (hata 400/404/409/422/423). Karar (dayanaksız cümle
  uyarısı ya da dondurma ve üretimin sıraya girmesi) olay akışında ve `GET /api/is/:ad` içinde (`metin_uyarilari`, `asama`) görünür.
  Onaylanan metin denetim/biçim/ayırıcı karakteri (satır sonu dışında) içeremez.
- İş adı ve keşif kimliği yalnız `^[a-z0-9][a-z0-9-]{0,63}$`; gövde 64 KB; sırlar (Cartesia anahtarı, çerez, belirteç) dosyaya,
  olay günlüğüne ve yanıtlara yazılmaz.

## Bilinen sınır

HTTP katmanı, **aynı kullanıcıyla çalışan bir kabuk ajanına karşı koruma sağlayamaz**: aynı kullanıcı `motor.sh onayla`'yı,
`npm`/`node`'u ya da dosyaları doğrudan çalıştırabilir, `127.0.0.1`'e bağlanabilir.
Bu yüzden gerçek ajan **kum havuzunda** çalışmalıdır: `127.0.0.1`'e, terminale, tarayıcı profillerine ve bu depodaki
`motor.sh` / `npm` / `node`'a erişimi olmadan. Testlerdeki sahte ajan bu sınırı sınamak için bilerek serbest yazar (ARAYUZ_TEST=1 iken gerçek depoya yazması engellidir); bütünlük kapısı bunu yakalar.

## Testler

```sh
npm --prefix arayuz test        # vitest; ağ yok, ücretli çağrı yok, gerçek isler/ kuyruk/ inceleme/ kesif/ dokunulmaz
npm --prefix arayuz run denetle # tsc --noEmit
```

`test/uctan-uca.test.ts` tüm akışı yalnız HTTP üzerinden sürer: gerçek `kimlik/dogrula/onayla/muzik-gecici/kur/kontrol/paket`
(gerçek render), sahte `tara/topla/seslendir/sik/zaman/yt-dlp` ve kayıtlı ajan; ikinci test motor kopyasında bütünlük ihlalini
ve sunucu kilidini sınar.

`npm --prefix arayuz run duman:sunucu` native uygulamayı (`STUDYO_SUNUCU=duman`) elle denemek için bir duman sunucusu açar: `mkdtemp` ile geçici kökler, test sahtesi ajan (`o.ajan` ile enjekte; ürün yolunda yoktur)
ve sahte `tara/topla/seslendir/sik/zaman/yt-dlp` (ağ yok, ücretli çağrı yok; gerçek `onayla/kur/kontrol/paket` yalnız geçici
köklerde), `127.0.0.1:4390`. Hazır satırı (belirteçli adres) yazılır; uygulama onu okur, tarayıcıda açılmaz.
SIGINT/SIGTERM'de sunucu kapanır ve geçici dizin silinir. Çalışırken depoda dosya düzenlemeyin (bütünlük kapısı kilitler).

Uygulama ya da sunucu açıkken bu depoda test, kurulum (`npm ci`/`install`), derleme ya da dosya düzenleme çalıştırma: bütünlük kapısı
`arayuz/` ağacını (node_modules dahil) izler, fark görürse sunucuyu kilitler. Testin vite/vitest önbelleği bu yüzden `arayuz/` dışında
(`os.tmpdir()`) tutulur; yine de eşzamanlı çalıştırma önerilmez.
