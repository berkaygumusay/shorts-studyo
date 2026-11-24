# arayuz — yerel sunucu (native uygulamanın arka ucu)

Motorun (`motor.sh` + `bin/*.py` + `montaj/kur.py`) üstünde çalışan, yalnız bu bilgisayarda dinleyen küçük bir HTTP/JSON sunucusu
(Node 22 + TypeScript + Hono). Tek arayüzü native macOS uygulaması "Shorts Stüdyo"dur (`masaustu/`, `./motor.sh masaustu`); uygulama bu sunucuyu kendisi başlatır ve
izler. Sunucuda web istemcisi ya da statik sunum yoktur. Hattı aşamalı sürer ve iki yerde durup insanı bekler:

1. **Konu seç.** Oyun adı -> tür -> tarama -> konu kartları. Bir kartı tıklamak motorun `onayla` adımıdır (insan kapısı 1).
2. **Metni onayla.** Ajanın yazdığı metin senin görmenle dondurulur; bu onay ücretli sesi ve render'ı başlatır (insan kapısı 2).
   Sonrası: ses, kurgu (ajan), `kur`, `kontrol`, `paket` -> `inceleme/<tarih>-<iş>/`. Hiçbir şey yüklenmez ya da gönderilmez.

Ajan bir arayüzün arkasındadır ve **güvenilmezdir**: her çalışmanın öncesi ve sonrası korunan dosyalar karşılaştırılır.
Bu planda yalnız kayıtlı bir **sahte ajan** vardır (gerçek ajan Plan 2b).

## Başlatma

Uygulama bu komutu kendisi çalıştırır (`./motor.sh masaustu`); elle başlatmak isteyen için (sunucu ve API denemesi):

```sh
ARAYUZ_AJAN=sahte ARAYUZ_SENARYO=$PWD/arayuz/test/kayitlar ./motor.sh arayuz
```

| Değişken | Anlamı |
|---|---|
| `ARAYUZ_AJAN` | zorunlu, şimdilik yalnız `sahte` |
| `ARAYUZ_SENARYO` | zorunlu: sahte ajanın kayıtlı çıktıları (`tur.json`, `konu.json`, `metin.json`, `metin_denetle.json`, `kurgu.json`); göreli yol çağırdığın dizine göredir |
| `ARAYUZ_PORT` | varsayılan 4317 |
| `MOTOR_DEPO`, `MOTOR_ISLER`, `MOTOR_KUYRUK`, `MOTOR_INCELEME`, `MOTOR_KESIF`, `MOTOR_ISLENEN` | kökleri değiştirir (varsayılan: depo içinde `isler/`, `kuyruk/`, `inceleme/`, `kesif/`, `islenen.jsonl`) |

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
(`video|paylas|kareler|kanca`, Range destekli). `inceleme/<yyyy-aa-gg>-<ad>/` altındaki, uygulamanın bir işine ait olmayan
(`paket` alanı aynı gerçek yolu göstermeyen) paketleri listeler; bağ ve sert bağ reddedilir, hiçbir uç yazmaz. `YAYIN.md`
bölümleri eksik ya da bozuksa `yayin: null` döner (uydurma yok); metinler güvenilmez ajan çıktısıdır.

Testler: `npm --prefix arayuz test` (sunucu projesi, node); `npm --prefix arayuz run denetle` = `tsc --noEmit`.

## Güvenlik modeli (kısaca)

- **Yalnız `127.0.0.1`.** Başka bir adresten (ör. yerel ağ IP'si) bağlantı kurulamaz. `Host`, `Origin` ve `Sec-Fetch-Site`
  her istekte denetlenir; DNS rebinding ve başka sitelerden gelen istekler 403 alır.
- **Tek kullanımlık belirteç -> HttpOnly çerez.** `/api/*` çerezsiz (GET dahil) 403. Çerez `SameSite=Strict`.
  Belirteç `POST /api/oturum` (`{"belirtec": ...}`) ile değiştirilir; bu tek uç çerez ve kilit aramaz
  (yalnız `POST` + tam yol), Host/Origin/`Sec-Fetch-Site`, `X-Arayuz`, JSON ve 64 KB kurallarını aynen uygular.
- **`X-Arayuz: 1` başlığı + JSON.** Her POST bu başlığı ve `Content-Type: application/json` ister; basit form gönderimi geçmez.
- **Tek örnek kilidi.** `isler/.arayuz.kilit` (pid içerir). Aynı köklerde ikinci sunucu başlamaz ve hiçbir işin durumunu
  değiştirmez; ölü pid'li bayat kilit güvenle yenilenir. Kilit kapanışta silinir.
- **Bütünlük kapısı ve kilit.** Ajan çalışırken motorun kendisi (`bin/`, `montaj/`, `istemler/`, `ayar.json`, `motor.sh`, `izin/`,
  `arayuz/` …), depo kökünün girdi listesi ve kökteki düzey dosyalar (yeni `pyproject.toml` gibi), motorun PATH'inde
  çalıştırdığı araçlar (`bash`, `python3`, `uv`, `ffmpeg`, `ffprobe`, `yt-dlp`, `node`, `npm`, `npx`) ve PATH dizinlerinin girdi
  listesi (öne yeni bir ikili konması) ile işin onaylı metni / çekim tablosu korunur. Biri değişirse iş `hata` olur ve sunucu
  **kilitlenir**: durum `kilitli: true`, `POST /api/oturum` dışındaki tüm POST'lar 423. Keşif ajanının izinli tek yolu kendi olay günlüğüdür: onun her
  ihlali de kilitler. Ajan başka bir işin dosyasına dokunduysa o iş de `kurcalandi` + `hata` olur.
  Kilit **kalıcıdır**: `isler/.arayuz.kilitli` (`{neden, zaman}`) yazılır ve sunucu, korunan dosyaları denetleyip bu dosyayı
  elle silene kadar yeniden **açılmaz**.
- **Kapanış.** SIGINT/SIGTERM'de çalışan iş iptal edilir (motor süreç grupları öldürülür), bekleyen işler düşürülür, kuyruğun
  boşalması en çok 5 sn beklenir. Kuyrukta (`sirada`) ya da çalışırken kalan işler yeniden açılışta `yarida` olur ve sürdürülebilir.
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
Bu yüzden gerçek ajan (Plan 2b) **kum havuzunda** çalışmalıdır: `127.0.0.1`'e, terminale ve bu depodaki
`motor.sh` / `npm` / `node`'a erişimi olmadan. Sahte ajan bu sınırı sınamak için bilerek serbest yazar; bütünlük kapısı bunu yakalar.

## Testler

```sh
npm --prefix arayuz test        # vitest; ağ yok, ücretli çağrı yok, gerçek isler/ kuyruk/ inceleme/ kesif/ dokunulmaz
npm --prefix arayuz run denetle # tsc --noEmit
```

`test/uctan-uca.test.ts` tüm akışı yalnız HTTP üzerinden sürer: gerçek `kimlik/dogrula/onayla/muzik-gecici/kur/kontrol/paket`
(gerçek render), sahte `tara/topla/seslendir/sik/zaman/yt-dlp` ve kayıtlı ajan; ikinci test motor kopyasında bütünlük ihlalini
ve sunucu kilidini sınar.

`npm --prefix arayuz run duman:sunucu` native uygulamayı (`STUDYO_SUNUCU=duman`) elle denemek için bir duman sunucusu açar: `mkdtemp` ile geçici kökler, sahte ajan
ve sahte `tara/topla/seslendir/sik/zaman/yt-dlp` (ağ yok, ücretli çağrı yok; gerçek `onayla/kur/kontrol/paket` yalnız geçici
köklerde), `127.0.0.1:4390`. Hazır satırı (belirteçli adres) yazılır; uygulama onu okur, tarayıcıda açılmaz.
SIGINT/SIGTERM'de sunucu kapanır ve geçici dizin silinir. Çalışırken depoda dosya düzenlemeyin (bütünlük kapısı kilitler).
