# Shorts Stüdyo: motor için yerel arayüz — tasarım

Tarih: 2026-11-22 · Durum: kullanıcı kararları işlendi

## Amaç ve neden

Bugün bir video üretmek için Claude Code sohbetinde adım adım istem yazmak gerekiyor (Bigfoot videosu böyle
üretildi). Kullanıcı bunun yerine tarayıcıda açılan bir arayüz istiyor: bir oyun adı yazar, Claude'un önerdiği
içerik türlerinden birine tıklar, araştırma sonucu gelen konulardan birine tıklar, metni onaylar ve video çıkar.
Kullanıcı konuları önceden bilmiyor olabilir; bu yüzden her öneri kısa, sade bir açıklamayla gelir.

## Hedefler

1. Oyun adı → tür önerileri → konu önerileri → metin onayı → video akışı, sohbet yazmadan, tıklamayla.
2. Üretim sırasında ne olduğunu canlı görmek; durdurabilmek; yarıda kalan işi sürdürebilmek.
3. Galeri: eski videolar; filtre, arama, yan yana karşılaştırma.
4. Todolar: karar verilmemiş ve yayından önce insana kalan işlerin tek listesi.
5. Motor GTA 6'ya gömülü olmaktan çıkar; oyun adı parametre olur.

## Hedef olmayanlar (bu sürümde yok)

- Film ve dizi (arayüzde kilitli sekme olarak görünür, tıklanamaz).
- Türkçe ya da başka dilde video; İngilizce ve Tanner sesi sabit.
- Yükleme, izin mesajı gönderme, zamanlayıcı. Motorun "yükleme yok" kuralı aynen kalır.
- Telefondan ya da ağdan erişim, kullanıcı girişi, çok kullanıcı. Sunucu yalnız `127.0.0.1` dinler.
- Veritabanı. Lisanslı müzik seçimi (geçici ses kullanılır, todo olarak görünür).
- Aynı videonun sürümlerini saklama ve "yeniden kurgula" düğmesi.

## Olmaması gerekenler (çalışsa bile başarısızlık sayılır)

- Ajanın kullanıcı tıklamadan konu onaylaması ya da metin onayı beklemeden ses/render başlatması.
- Kontrol kurallarının gevşemesi (aşağıdaki tek parametreleme dışında `bin/kontrol.py` değişmez).
- Doğrulanmamış bilginin metne girmesi; kanıtsız iddia "bilinmiyor" diye görünür.
- Cartesia anahtarının ya da herhangi bir sırrın dosyaya, günlüğe, tarayıcıya yazılması.
- Paketlenmiş bir videonun (`inceleme/`) otomatik silinmesi.
- `origin`'e (fornhere deposu) push.

## Kısıtlar

- Tek Mac, tek kullanıcı. Node 22, bun, uv, claude CLI 2.1.288, Homebrew ffmpeg (`drawtext` filtresi YOK).
- Disk %97 dolu (7,9 GB boş). Bir iş ~520 MB; bunun ~436 MB'ı indirilen kaynak videolar.
- Ajan çağrıları kullanıcının Claude aboneliğiyle çalışır (kullanıcı kararı). Sunucu ajanı başlatırken
  `ANTHROPIC_API_KEY`'i ortamdan çıkarır ki abonelik girişi kullanılsın. Belgeler SDK ürünleri için API anahtarı
  önerir; kişisel yerel kullanım belgede açıkça ele alınmamıştır. Üretimler abonelik limitinden yer; giriş süresi
  dolarsa iş "giriş gerekli" hatasıyla durur.
- Depo MIT lisanslı bir klonun çalışma kopyasıdır; işlenmemiş yerel değişiklikler var (Cartesia TTS).

## Yaklaşımlar

- **A. Yerel web uygulaması + Claude Agent SDK, aşama aşama (SEÇİLDİ).** Sunucu her aşamayı ayrı ajan çağrısı
  olarak yürütür; mekanik adımları (indirme, ses, render, kontrol) ajan değil sunucu çalıştırır. Her aşama ayrı
  görünür, yeniden denenir, sınırlanır. En çok iş bu yolda.
- **B. Tek uzun `claude -p` koşusu.** Yazması hızlı; ama 40 dakikalık koşu ortada bozulursa baştan başlar,
  ilerleme düz metin olur, kart çıkmaz.
- **C. Yalnız galeri, üretim yine sohbetten.** İstenen "yaz ve tıkla" akışını karşılamaz; elendi.

Kullanıcı A'yı seçti; çünkü tarif ettiği akış zaten adım adım ve her adımda bir seçim var.

## Mimari

```
tarayıcı (React)  ⇄  yerel sunucu (Hono, Node 22)  ─┬─ ./motor.sh … (mekanik adımlar, alt süreç)
     ▲ SSE (canlı olaylar)                          └─ Claude Agent SDK query() (yargı adımları)
                                                        cwd = depo kökü, skill + AGENTS.md yüklü
durum = dosyalar: kesif/<id>.json · isler/<iş>/is.json + olaylar.jsonl · inceleme/<tarih>-<iş>/ · todolar.json
```

- Kod `arayuz/` altında (sunucu ve istemci). Tek komutla açılır: `./motor.sh arayuz` → tarayıcıda yerel adres.
- TypeScript; `@anthropic-ai/claude-agent-sdk`. (Benim kararım: SDK'nın TS sürümü akış ve iptal için en olgun yol.)
- Ajan çağrıları: `settingSources` ile proje ayarları ve skill yüklenir; `outputFormat` (JSON şeması) ile kart
  verisi alınır; `permissionMode: "dontAsk"` + açık `allowedTools` listesi; `maxTurns` sınırı; `abortController`
  ile iptal.
- **Kapılar sunucuda zorlanır, isteme güvenilmez.** Ajanın Bash izni aşamaya göre dar bir listedir: hazırlıkta
  yalnız okuma ve `ffprobe`/kare çıkarma; üretimde yalnız `./motor.sh kare|kur|kontrol <iş>`. Genel `python3`,
  `./motor.sh *`, `onayla`, `seslendir`, `bitir`, `paket`, `git push` ajana kapalıdır; bunları yalnız sunucu
  çalıştırır. İzin dışı her araç çağrısı reddedilir ve olay günlüğüne yazılır. (Benim kararım.)
- Aynı anda tek üretim; diğerleri sıraya girer. (Benim kararım: whisper ve render CPU'yu doldurur.)
- Olaylar `olaylar.jsonl`'a da yazılır; sayfa yenilenince ilerleme kaybolmaz.
- Sunucu yeniden başlarsa "çalışıyor" durumundaki işler "yarıda kaldı" olur ve "Sürdür" düğmesi çıkar
  (oturum `resume` ile, tamamlanan mekanik adımlar atlanarak).

## Akış ve aşamalar

| # | Tetikleyen | Sunucu (mekanik) | Ajan (yargı) | Çıktı |
|---|---|---|---|---|
| 1 Tür | Oyun adı yazılır | — | Oyunu tanır (WebSearch), sabit tür kataloğundan oyuna uyanları seçip açıklar | `kesif/<id>.json`: kanonik ad, takma adlar, türler (ad + 1 cümle) |
| 2 Konu | Türe tıklanır | `tara` (oyun+tür sorguları), `dogrula` | Kümeleri birleştirir/ayırır, puanlar, ikinci kaynak arar | 5–8 konu kartı: başlık, 2–3 cümle sade açıklama, kaynaklar, kaynak sayısı, sürprizbozan işareti |
| 3 Hazırlık | Konuya tıklanır (= insan onayı; sunucu `onayla`'yı bu tıklamayla çalıştırır) | `topla` (indir, döküm, kare sayfaları) | Dökümü ve kareleri okur, metni yazar (`istemler/yaz.md`) | `metin.txt`, `metin.md`, iddia → kanıt listesi, 3 kanca varyantı |
| 4 Onay | — | — | — | Kullanıcı onaylar, elle düzeltir ya da tek cümlelik düzeltme notu yollar (ajan yeniden yazar) |
| 5 Üretim | "Onayla ve üret" | `seslendir`, `sik`, `zaman`, geçici müzik, sonra `bitir` | `cekimler.json` kurgusu, kare denemeleriyle göz kontrolü, `paket.json` | `inceleme/<tarih>-<iş>/` paketi + otomatik todolar |

- **Türler dar tutulur (kullanıcı kararı, 22 Kas).** Yalnız motorun "bu oyunda şöyle tuhaf bir şey var" kalıbına
  uyan türler üretilebilir: gizem, easter egg, gizli yer/detay, yeni keşifler. Katalog `ayar.json > turler`'dedir
  (ad, açıklama kalıbı, tarama sorgu kalıpları, tazelik süzgeci açık/kapalı). Ajan katalogdan oyuna uyanları seçer
  ve oyuna özel bir cümleyle açıklar; katalog dışı tür üretemez. İpucu, hikâye/lore gibi türler kartlarda "yakında"
  diye kilitli görünür ve genel todolara eklenir.
- **Konu kimliği ve kaynak sayımı.** Ajan kümeleri yeniden biçimlendirdikten sonra adayı sunucu yazar; kimlik
  oyunla öneklidir (`<oyun>--<konu>`), böylece aynı konu başka oyunda çakışmaz. Kaynak sayısını ajan değil sunucu
  hesaplar: farklı kanal kimliğine sahip, görüntüsü kullanılabilir video sayısı. (Benim kararım.)
- **Tıklanabilir konu** = en az iki farklı kanaldan video + kara listede değil. Haber/wiki sayfası doğrulamayı
  güçlendirir ama ikinci kaynak sayılmaz (çünkü `kontrol` iki video kaynağı ister; aksi halde iş indirme ve
  sesten sonra düşerdi). Tek kaynaklı ve kara listeli konular soluk görünür, nedeni yazar, tıklanamaz.
- **Onaylı metin onaysız değişmez.** 5. aşamadaki düzeltme turları yalnız kurguyu değiştirir. Metnin değişmesi
  gerekiyorsa (ör. 59 sn aşıldı) iş nedeniyle birlikte 4. aşamaya döner; yeni ses ancak yeni onaydan sonra
  üretilir. Kullanıcı metni elle düzelttiyse üretimden önce ajan iddia → kanıt listesini yeniden denetler ve
  dayanaksız kalan cümleyi işaretler. (Benim kararım.)
- **Kanca varyantları yalnız metindir**; bu sürümde ayrı video olarak kurulmaz. (Benim kararım.)
- 1–2. aşamalar bir "keşif" oturumunda, 3–5. aşamalar iş başına bir oturumda sürer (`resume`); böylece kurgu,
  metni yazarken görülen kareleri hatırlar.
- 5. aşamada `kontrol` düşerse rapor ajana verilir, ajan kurguyu/metni düzeltir; en çok 3 tur. Hâlâ düşüyorsa iş
  "kontrol geçmedi" durumunda kalır, paket çıkmaz, rapor ekranda görünür.
- Kareye göz kontrolü ajanın işidir (başka kanalın bindirmesi, oyun altyazısı, çıplaklık/kan). Ajan emin olmadığı
  kareleri todo olarak bırakır; hiçbir zaman "bakıldı" diye geçiştirmez.
- Paket çıkınca `isler/<iş>/kaynak/` silinir (indirilen videolar). Paket ve `cekimler.json` kalır.
- **Müzik değişimi kaynak gerektirmez.** Paket, müziksiz anlatım sesini ayrı saklar; galerideki "Müziği değiştir"
  bir ses dosyası alır ve yalnız ses kanalını yeniden karıştırır (görüntü yeniden kurulmaz). (Benim kararım.)

## Motorun genelleşmesi

Oyun bilgisi iş başınadır (`is.json` ve `cekimler.json > ayar.oyun`: ad + takma adlar, ör. "Red Dead Redemption 2", "RDR2").

- `bin/tara.py`: `--oyun` ve `--tur` alır; sorgular `ayar.json > tara.sorgu_kaliplari`'ndan üretilir; oyun adının
  sözcükleri dolgu listesine eklenir. Tazelik süzgeci (`--gun`) türün katalog ayarına göre açılır.
- `montaj/kur.py`: üst bant `<KONU> IN <OYUN>?`; vurgu sözcüğü oyun adı.
- `bin/kontrol.py`: "ilk cümlede GTA 6" kuralı "ilk cümlede oyunun adı ya da takma adı" olur; bant kuralı aynı
  biçimde. **Kullanıcı bu değişikliği 22 Kas'ta açıkça onayladı.**
- `bin/kontrol.py` ikinci dokunuş (**kullanıcı 22 Kas'ta onayladı**): `kareler.jpg` ve `kanca-3sn.jpg` üretimi
  `drawtext` yerine Pillow ile zaman damgası basar. Bu iki değişiklik dışında hiçbir kural ve eşik değişmez.
- `ayar.oyun` yoksa değer "GTA 6" kabul edilir; mevcut Bigfoot işi ve `tests/smoke.sh` aynen geçmeye devam eder.
- `bin/dogrula.py` ve `bin/topla.py`: oyun önekli kimlikleri ve keşif başına aday dosyasını kabul eder.
- `bin/paket.py`: açıklamadaki sabit "Not affiliated with Rockstar Games" satırı oyunun yayıncısına göre yazılır
  (yayıncı adı 1. aşamadan gelir; bilinmiyorsa satır genel biçimde yazılır).
- `ayar.json`: `tara.haber_siteleri`, `kanca`, `stil.ust_baslik.vurgu_kelime` oyuna göre; haber/wiki sitelerini
  1. aşamada ajan önerir. `izin/SABLON.md` oyun adını parametre alır.
- `istemler/*.md` ve skill metnindeki "GTA 6" geçen yerler `<OYUN>` olarak yeniden yazılır; `dogrula.md`'deki
  "RDR2 görüntüsünü reddet" kuralı "başka oyunun görüntüsünü reddet" olur; `seslendir.md` Cartesia'yı anlatır;
  `kurgu.md`'den `bitir` çalıştırma adımı çıkar (sunucunun işi).
- `drawtext` eksikliği kalıcı çözülür: `topla` ve `kontrol` kare sayfalarındaki zaman damgaları Pillow ile basılır.
- Geçici müzik: sunucu, süreye göre ffmpeg ile nötr bir zemin sesi üretir (Bigfoot'taki yöntem).

## Ekranlar

- **Ana ekran:** Oyun (açık) / Film / Dizi (kilitli) sekmeleri; tek metin kutusu; altında son videolar ve süren işler.
- **Tür:** oyuna özel kartlar (ad + bir cümle).
- **Konu:** kartlar (başlık, açıklama, kaynak rozetleri, önerilen işareti); tek kaynaklılar soluk.
- **Metin onayı:** solda metin (düzenlenebilir), sağda iddia → kanıt (kaynak + saniye; "bilinmiyor" işaretli),
  altta düzeltme notu kutusu, "Yeniden yaz" ve "Onayla ve üret".
- **Üretim:** adım listesi (bitti / sürüyor / bekliyor), ajanın o anki işini anlatan tek satır, "Durdur".
- **Galeri:** ızgara. Filtre: oyun, tür, tarih, açık todosu olanlar. Arama: başlık, konu ve metin içinde.
  Ayrıntı: video, yayın metni (başlıklar, açıklama, sabit yorum), kaynaklar, kontrol raporu ve kareler.
  **Karşılaştır:** 2–3 video seçilir; yan yana, birlikte oynat/durdur; altında ölçü tablosu (süre, kelime/sn,
  kaynak payları, analiz katmanı, uyarılar).
- **Todolar:** tek liste, iki tür. *Video todoları* paket çıkınca otomatik oluşur: geçici müziği değiştir, sesi
  dinle, işaretli kareleri gözle, izin mesajlarını gönder, başlık seç ve yükle. *Genel todolar* elle eklenir;
  ilk açılışta şunlarla dolu gelir: lisanslı müzik kaynağı kararı, film/dizi görüntü kaynağı, türe göre üst bant
  kalıbı, abonelik limiti ve API maliyeti ölçümü, Türkçe video, telefondan erişim. İşaretlenir, silinir, eklenir.
- Arayüz dili Türkçe.

## Hata durumları

- Oyun tanınmadı / belirsiz ad → 1. aşama netleştirme seçenekleri döndürür (ör. iki oyun aynı adı taşıyorsa).
- Yeterli konu yok → "iki kaynaklı konu bulunamadı" + tek kaynaklılar listesi; üretim başlamaz.
- İndirme, Cartesia, render hatası → adım kırmızı, hata metni görünür, "Yeniden dene" o adımdan sürer.
- Abonelik girişi düşmüş ya da limit dolmuş → açık mesaj; iş "yarıda kaldı".
- Disk 2 GB'ın altına inerse yeni iş başlamaz; ekranda uyarı.

## Sınama

- Motor: yeni oyun parametresiyle `kontrol.py` ve `tara.py` birim testleri; `tests/smoke.sh` ve Bigfoot işi
  değişmeden geçmeli. Önce bugünkü durum ölçülür: `smoke.sh` bu Mac'te `flock` olmadığı için zamanlayıcı
  maddelerinde zaten düşüyor olabilir; ölçüt "bugün geçen madde yarın da geçer"dir.
- Sunucu: kayıtlı ajan yanıtlarıyla çalışan sahte ajan kipi; arayüzün tamamı abonelik harcamadan sınanır.
- Uçtan uca: GTA 6 dışında bir oyunla tek gerçek üretim; süre ve kullanım ölçülüp todoya yazılır.

## Yapana bırakılanlar

Bileşen yapısı, stil yaklaşımı, dosya şemalarının alan adları, SSE olay biçimi, sorgu kalıplarının metni, ajan
istemlerinin ifadesi, sıra ve yeniden deneme ayrıntıları.

## Çalışma biçimi (kullanıcı kararı, 22 Kas)

Geliştirme işlerini Sonnet ajanları, denetimleri Opus ajanları yapar; ana oturum yalnız yönetir ve sonucu
doğrular.

## Git

Yerel dalda çalışılır; `origin`'e push yapılmaz. Kendi deposuna taşımak kullanıcının ayrı kararıdır.
