# Paralel şeritler: tasarım (aşama 3, parça 3; §4.16)

Durum: öneri, ana oturumun onayını bekliyor. Kod yok.

## Bugün
- Tek yazma sırası (`arayuz/src/sira.ts`) aynı anda tek giriş çalıştırır.
- Bir işin koşusu (`kuyrugaAl` → `hazirlikKosusu` / `uretimKosusu`) tek giriştir ve ajan adımlarını (metin, kurgu, son bakış; dakikalar) ve motor adımlarını (topla, seslendir, kur, kontrol, paket) sırayla içerir.
- Ajan adımı `butunluk.korumali(izinli, ...)` içinde koşar. O sırada korunan köklere (`isler/`, `inceleme/`, kod) yalnız izinli dosya (`olaylar.jsonl`) yazılabilir; başka yazım bütünlük kilidi doğurur.
- Sonuç: A işinin ajanı 4 dk düşünürken B işinin indirmesi ya da render'ı bekler.

## Hedef (kullanıcı kararı §9-4, §9-6)
- Aynı anda en çok 1 ajan ve 1 ağır motor çalışsın.
- Bütünlük kapısı aynen kalsın: ajan koşarken korunan köklere kimse yazmasın.
- Motor çıktısı kapı dışı bir hazırlık alanına yazılsın ve ajan yokken taşınsın.

## Tasarım: "ön koşu" (hazırlık alanında motor bölümü)
1. **Şerit bayrağı.** `Sira` bir girişin ajan adımında olduğunu bilir: `korumali` başlarken `sira.ajanda(true)`, bitince `false`.
2. **İkinci giriş.** Çalışan giriş ajan adımındayken sıradaki ilk İŞ koşusu (yalnız `is:<ad>` etiketli; bakım, silme, ayar yazımı ve varyant gibi öteki girişler hayır) "ön koşu" olarak başlar. Aynı anda en çok bir ön koşu olur.
3. **Hazırlık alanı.** Ön koşu başlarken `isler/<B>` APFS klonuyla (`cp -cR`, anında, ek disk yok) `~/Library/Caches/shorts-studyo/hazirlik/<B>/` altına kopyalanır.
   - Motor komutları `MOTOR_ISLER=<hazırlık kökü>` ile koşar (motor kök ortam değişkenlerini zaten destekliyor).
   - B'nin olay satırları ve kayıt yazımları bu sırada yalnız bellekte ve hazırlık kopyasında tutulur; SSE canlı akar.
   - Hazırlık alanı bütünlük kapısının dışındadır; ajan sanal ortamı oraya erişemez (okuma da yok).
4. **Duraklama noktası.** Ön koşu, ajan gerektiren ilk adıma ya da koşu sonuna gelince durur ve taşıma penceresini bekler.
5. **Taşıma penceresi.** Ajan adımı bitince ve hiçbir ajan koşmuyorken:
   - `isler/<B>` → `isler/.tasinan-<B>-<zaman>` ve hazırlık → `isler/<B>` (aynı birimde iki `rename`, atomik).
   - Bellek kayıtları diske yazılır, eski kopya silinir.
   - Sonra B normal tek şerit kuralıyla sürer (ajan adımı da dahil).
   - Pencere sırasında A'nın yeni bir ajan adımı başlayamaz; taşıma birkaç ms sürer.
6. **İptal ve çökme.** Ön koşu iptal edilirse hazırlık kopyası silinir ve `isler/<B>` hiç değişmemiş olur. Sunucu açılışında `hazirlik/` ve `.tasinan-*` artıkları temizlenir; yarım taşıma günlükle (`.tasima-<B>.json`) tamamlanır ya da geri alınır.
7. **Klon yoksa** (APFS değil, `cp -c` başarısız): ön koşu yapılmaz, bugünkü tek şerit davranışı.
8. **Görünürlük.** `GET /api/durum` → `sira.calisanlar: [{etiket, serit: "ajan"|"motor"}]` (§4.16). Ağ şeridi ayrı değildir; indirme ön koşunun parçasıdır (`topla`).

## Neden güvenli
- Ajan koşarken korunan köklere yazım yok: ön koşunun tüm yazımı hazırlık alanına gider, taşıma yalnız ajan yokken yapılır. Kapı mantığı değişmez.
- İnsan kapıları aynen: ön koşu yalnız zaten onaylanmış adımları yürütür. Metin onayı beklenen yerde durur. Ücretli ses yalnız onaydan sonra çalışır.
- Disk: APFS klonu kopyalanan blokları paylaşır. Ek yer yalnız yeni yazılanlar kadar tutulur (render ~50 MB, kaynak indirmesi 0,3–0,5 GB); `disk < 2 GB` denetimi ön koşu için de geçerli.

## Kazanç (tahmin)
- İki iş için toplam süre: ~2 kat yerine ~1,4–1,6 kat. Ajan adımları videonun %35–57'si ölçüldü; o süre boyunca öteki işin topla/render'ı ilerler.
- CPU tepe yükü artmaz: en çok 1 motor ve 1 ajan. Ajan yerelde az CPU kullanır.

## Riskler
- Bellek/disk kayıt tutarlılığı: taşıma öncesi hazırlık kopyasındaki `is.json` ile bellek kaydı birleştirilmeli.
- Ön koşu sırasında kullanıcı B'yi durdurur ya da silerse: iptal yolu (madde 6); silme 409 `calisiyor`.
- Testler: gerçek APFS klonu macOS'ta sınanır; başka ortamda klon yok → tek şerit.

## Parçalar (her biri ayrı commit + dar Opus denetimi)
1. `Sira` şerit bayrağı + `calisanlar` + ön koşu seçimi (motor yok; sahte gövdelerle sınanır).
2. Hazırlık alanı: klon, `MOTOR_ISLER` yönlendirme, bellek tutma, duraklama noktası.
3. Taşıma penceresi, günlük, açılış kurtarma.
4. Uçtan uca test (iki sahte iş: A ajandayken B'nin topla + render'ı ilerler; kapı ihlali yok).

## Onay ekleri (ana oturum, 2 Ara)
1. Hazırlık alanı ile `isler/` aynı birimde değilse (ör. `isler` dış diskte): ön koşu kapalıdır. Kopyalayıp silme yoluna düşülmez. Birim denetimi `stat().dev` ile yapılır ve sınanır.
2. Açılışta hazırlık kurtarması bugünkü boş yer eşiğine uyar (`disk < 2 GB` → kurtarma yapılmaz; kopya silinir, `isler/<B>` olduğu gibi kalır).
3. Taşıma penceresi süren ya da bekleyen işte "Durdur" ve silme, `sirada` mantığıyla aynı yanıtı verir (409 `sirada`). Pencere bitince serbest kalır.
