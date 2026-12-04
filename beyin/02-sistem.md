# 02 — Sistem nasıl çalışır

## Üç katman

```
Shorts Stüdyo.app (SwiftUI, masaustu/)          ← kullanıcının tek arayüzü (web arayüzü yok)
   │  HTTP + SSE, yalnız 127.0.0.1:4317, tek kullanımlık belirteç + bellek içi çerez
   ▼
Yerel sunucu (Node 22 + TypeScript + Hono, arayuz/src/)
   ├─ akış: kesif-akisi.ts (oyun→tür→konu), is-akisi.ts (hazırlık→metin→üretim→paket), yan-kosu.ts (müzik/çekim/varyant)
   ├─ tek yazma sırası (sira.ts), bütünlük kapısı (butunluk.ts), durum dosyaları (durum.ts)
   ├─ motor çağrıları (motor.ts → ./motor.sh …), kilitliyse hiçbir motor süreci başlamaz
   └─ gerçek Claude ajanı (gercek-ajan.ts): Agent SDK, macOS sandbox-exec kum havuzu, jeton Anahtar Zinciri'nde
   ▼
Motor (motor.sh + bin/*.py + montaj/kur.py, Python 3 + ffmpeg + yt-dlp + uv)
```

Uygulama açılınca sunucuyu kendisi başlatır ve kapanınca durdurur. Masaüstündeki `Shorts Stüdyo.app` bir
başlatıcıdır: `./motor.sh masaustu` çalıştırır (gerekirse derler, sonra açar). Derlenen uygulama
`~/Library/Caches/shorts-studyo/<depo yolu özeti>/Shorts Stüdyo.app` altındadır.

## Bir videonun yolculuğu

| # | Adım | Kim yapar | Çıktı |
|---|---|---|---|
| 1 | Oyun adı yazılır; ajan oyunu tanır, uygun **türleri** önerir (gizem, easter-egg, gizli-yer, yeni-keşif) | ajan (`tur`) | `kanallar/easter-egg-lab/kesif/<id>.json` |
| 2 | Tür seçilir; motor YouTube'u tarar (`tara`), doğrular (`dogrula`); ajan konuları birleştirir, puanlar, kanıt arar | motor + ajan (`konu`) | konu kartları |
| 3 | **İNSAN KAPISI 1:** kullanıcı bir konu seçer ("Bu konuyla devam"). Konu en az iki farklı kanaldan video ister | kullanıcı | `onayla` |
| 4 | Hazırlık: kaynakları indir, künye, whisper dökümü, kare sayfaları, sahne/kare analizi | motor (`topla`) | `kanallar/easter-egg-lab/isler/<iş>/` |
| 5 | Ajan metni yazar (iddia → kanıt tablosu, 3 kanca seçeneği); denetler | ajan (`metin`, `metin_denetle`) | `metin.md`, `metin.txt` |
| 6 | **İNSAN KAPISI 2:** kullanıcı metni okur, düzeltir ya da not yazıp yeniden yazdırır, "Onayla ve üret" | kullanıcı | metin dondurulur |
| 7 | Seslendirme (Cartesia, **ücretli**), sıkıştırma (3,5 kelime/sn), kelime zamanları (whisper) | motor | `ses/anlatim.wav`, `zaman/` |
| 8 | Müzik (yerel kitaplık ya da geçici), kurgu planı (`cekimler.json`); ön kapılar kuralları erken denetler | ajan (`kurgu`) + sunucu | `cekimler.json` |
| 9 | Render 1080×1920 30 fps (çekim önbelleğiyle), kural kontrolü, gerekirse en çok 3 düzeltme turu | motor (`kur`, `kontrol`) + ajan (`kurgu_duzelt`, `kurgu_bak`) | `cikti/`, `KONTROL.md` |
| 10 | Paket: video, yayın metni, kapak adayları, SRT, lisans künyesi | motor (`paket`) | `kanallar/easter-egg-lab/inceleme/<tarih>-<iş>/` |

Bitmiş videoda ek işlemler: müzik değiştirme (yalnız ses yeniden karılır), tek çekimi yeniden üretme, kanca
varyantları (her biri ayrı, **ücretli** tıklama), yayın paketi seçimi. Hiçbiri yükleme yapmaz.

## Ajan aşamaları

`istemler/sunucu/*.md`: `tur`, `konu`, `metin`, `metin_duzelt`, `metin_denetle`, `kurgu`, `kurgu_duzelt`, `kurgu_bak`.
Ajan hiçbir dosya yazamaz; yapılandırılmış çıktı döner, sunucu yazar. Ağ yalnız WebSearch/WebFetch; 127.0.0.1,
motor.sh, npm, terminal yasak. Sınırlar `ayar.json > ajan.sinirlar` (tur, süre, tahmini bütçe).

## Kural kontrolü (`bin/kontrol.py`, düşürürse paket çıkmaz)

≤ 59 sn · kaynak sesi tamamen kapalı · tek kaynaktan art arda ≤ 4 sn · en az 2 kaynak, hiçbiri > %55 ·
ekranda `clip: @kanal` künyesi · kanca ilk cümlede oyunun adı/kısa adı/takma adı/resmi tam adı ·
üst bant "<KONU> IN <KISA AD>?" · -14 LUFS · donma yok · özgün analiz katmanı ≥ %50 (uyarı).

## Önemli komutlar

```sh
./motor.sh masaustu               # uygulamayı aç (gerekirse derle)
./motor.sh                        # komut listesi (docs/REFERANS.md)
./motor.sh kontrol <iş>           # kural kontrolü
npm --prefix arayuz test          # sunucu testleri (~1040)
npm --prefix arayuz run denetle   # TypeScript tür denetimi
uv run --offline --with pytest --with numpy --with pillow --with opencv-python-headless python -m pytest tests -q   # Python (~440)
MOTOR_ISLER="$(python3 bin/oyun.py yol isler)" masaustu/paketle.sh --test  # Swift testleri, penceresiz
npm --prefix arayuz run duman -- --dene   # uygulamayı sahte sunucuyla aç-kapat (PENCERE AÇAR)
```

## Klasörler ve veri

- Git içi: kod, `istemler/`, `ayar.json`, `docs/`, `beyin/` ve EEL kanalındaki marka ile şablonlar.
- Git dışı çalışma verisi: `kanallar/easter-egg-lab/isler/` (işler), `kanallar/easter-egg-lab/kesif/` (keşifler), `kanallar/easter-egg-lab/kuyruk/` (onay kuyruğu, izli `ONAY.md` şablonu hariç), `kanallar/easter-egg-lab/inceleme/` (bitmiş paketler), kanal altındaki `islenen.jsonl`, `izin/izinler.jsonl` ve kökteki `arsiv/`.
- Ajan evi: `~/Library/Application Support/shorts-studyo/`. Müzik kitaplığı yolu sunucunun `bakim`/`muzik` uçlarında yazar.
- Sırlar: Anahtar Zinciri servisleri `shorts-studyo-claude` (Claude jetonu), `sliverstudio-cartesia` (Cartesia).

## Güvenlik modeli (kısaca)

- Sunucu yalnız 127.0.0.1; Host/Origin/çerez denetimi; uygulama dışından erişim yok.
- **Bütünlük kapısı:** ajan çalışırken korunan yollarda (kod, istemler, ayar, uygulama) değişiklik olursa sunucu
  kalıcı kilitlenir (`kanallar/easter-egg-lab/isler/.arayuz.kilitli`). Bu yüzden uygulama/sunucu açıkken depoda dosya düzenlenmez.
- Ajan kum havuzunda; ücretli çağrılar yalnız kapılardan sonra.

Ayrıntılı başvuru: `docs/REFERANS.md`, API: `docs/api-v3.md`, sunucu: `arayuz/README.md`, uygulama: `masaustu/README.md`.
