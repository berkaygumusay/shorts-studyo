# arayuz — yerel web sunucusu

Motorun (`motor.sh` + `bin/*.py` + `montaj/kur.py`) üstünde çalışan, yalnız bu bilgisayarda dinleyen küçük bir HTTP sunucusu
(Node 22 + TypeScript + Hono). Hattı aşamalı sürer ve iki yerde durup insanı bekler:

1. **Konu seç.** Oyun adı -> tür -> tarama -> konu kartları. Bir kartı tıklamak motorun `onayla` adımıdır (insan kapısı 1).
2. **Metni onayla.** Ajanın yazdığı metin senin görmenle dondurulur; bu onay ücretli sesi ve render'ı başlatır (insan kapısı 2).
   Sonrası: ses, kurgu (ajan), `kur`, `kontrol`, `paket` -> `inceleme/<tarih>-<iş>/`. Hiçbir şey yüklenmez ya da gönderilmez.

Ajan bir arayüzün arkasındadır ve **güvenilmezdir**: her çalışmanın öncesi ve sonrası korunan dosyalar karşılaştırılır.
Bu planda yalnız kayıtlı bir **sahte ajan** vardır (gerçek ajan Plan 2b).

## Başlatma

```sh
ARAYUZ_AJAN=sahte ARAYUZ_SENARYO=$PWD/arayuz/test/kayitlar ./motor.sh arayuz
```

| Değişken | Anlamı |
|---|---|
| `ARAYUZ_AJAN` | zorunlu, şimdilik yalnız `sahte` |
| `ARAYUZ_SENARYO` | zorunlu: sahte ajanın kayıtlı çıktıları (`tur.json`, `konu.json`, `metin.json`, `metin_denetle.json`, `kurgu.json`); göreli yol çağırdığın dizine göredir |
| `ARAYUZ_PORT` | varsayılan 4317 |
| `MOTOR_DEPO`, `MOTOR_ISLER`, `MOTOR_KUYRUK`, `MOTOR_INCELEME`, `MOTOR_KESIF`, `MOTOR_ISLENEN` | kökleri değiştirir (varsayılan: depo içinde `isler/`, `kuyruk/`, `inceleme/`, `kesif/`, `islenen.jsonl`) |

Başlayınca iki satır yazar: yarıda kalan iş/keşif sayıları ve **tek kullanımlık giriş adresi**:

```
açılış: 0 iş, 0 keşif yarıda işaretlendi; okunamayan kayıt: 0
http://127.0.0.1:4317/?b=<belirteç>
```

Adresi tarayıcıda bir kez aç: belirteç çereze çevrilir ve geçersiz olur (aynı adres ikinci kez 403 verir). Belirteç yalnız
belleğe ve bu satıra yazılır; dosyaya, günlüğe ya da API yanıtına girmez. Sunucuyu `Ctrl+C` ile durdur.
Şimdilik arayüz ekranı yok; yer tutucu bir sayfa ve `/api/...` uç noktaları vardır (`src/sunucu.ts`).

## Güvenlik modeli (kısaca)

- **Yalnız `127.0.0.1`.** Başka bir adresten (ör. yerel ağ IP'si) bağlantı kurulamaz. `Host`, `Origin` ve `Sec-Fetch-Site`
  her istekte denetlenir; DNS rebinding ve başka sitelerden gelen istekler 403 alır.
- **Tek kullanımlık belirteç -> HttpOnly çerez.** `/api/*` çerezsiz (GET dahil) 403. Çerez `SameSite=Strict`.
- **`X-Arayuz: 1` başlığı + JSON.** Her POST bu başlığı ve `Content-Type: application/json` ister; basit form gönderimi geçmez.
- **Tek örnek kilidi.** `isler/.arayuz.kilit` (pid içerir). Aynı köklerde ikinci sunucu başlamaz ve hiçbir işin durumunu
  değiştirmez; ölü pid'li bayat kilit güvenle yenilenir. Kilit kapanışta silinir.
- **Bütünlük kapısı ve kilit.** Ajan çalışırken motorun kendisi (`bin/`, `montaj/`, `istemler/`, `ayar.json`, `motor.sh`, `izin/`,
  `arayuz/` …) ve işin onaylı metni / çekim tablosu korunur. Biri değişirse iş `hata` olur ve sunucu **kilitlenir**: durum
  `kilitli: true`, tüm POST'lar 423. Düzeltip sunucuyu yeniden başlatman gerekir.
- **İki insan kapısı yalnız kimliği doğrulanmış HTTP isteğiyle açılır.** `onayla` yalnız "konu seç" isteğinde; ses/render
  yalnız "metni onayla" isteğinde (`taslak_sha` ile: gördüğün taslak değiştiyse onay reddedilir). Hiçbir ajan çıktısı bunları tetikleyemez.
- İş adı ve keşif kimliği yalnız `^[a-z0-9][a-z0-9-]{0,63}$`; gövde 64 KB; sırlar (Cartesia anahtarı, çerez, belirteç) dosyaya,
  olay günlüğüne ve yanıtlara yazılmaz.

## Bilinen sınır

HTTP katmanı, **aynı kullanıcıyla çalışan bir kabuk ajanına karşı koruma sağlayamaz**: aynı kullanıcı `motor.sh onayla`'yı,
`npm`/`node`'u ya da dosyaları doğrudan çalıştırabilir, tarayıcı profilindeki çerezi okuyabilir, `127.0.0.1`'e bağlanabilir.
Bu yüzden gerçek ajan (Plan 2b) **kum havuzunda** çalışmalıdır: `127.0.0.1`'e, terminale, tarayıcı profillerine ve bu depodaki
`motor.sh` / `npm` / `node`'a erişimi olmadan. Sahte ajan bu sınırı sınamak için bilerek serbest yazar; bütünlük kapısı bunu yakalar.

## Testler

```sh
npm --prefix arayuz test        # vitest; ağ yok, ücretli çağrı yok, gerçek isler/ kuyruk/ inceleme/ kesif/ dokunulmaz
npm --prefix arayuz run denetle # tsc --noEmit
```

`test/uctan-uca.test.ts` tüm akışı yalnız HTTP üzerinden sürer: gerçek `kimlik/dogrula/onayla/muzik-gecici/kur/kontrol/paket`
(gerçek render), sahte `tara/topla/seslendir/sik/zaman/yt-dlp` ve kayıtlı ajan; ikinci test motor kopyasında bütünlük ihlalini
ve sunucu kilidini sınar.
