# TASLAK — Animasyon hattı

Shorts Stüdyo backend'i bu hattı bölüm klasörü üzerinden çağırır. lemo-opuscar, kodla çizilen dikey görüntüyü üretir. Profil teslim biçimini ve ses politikasını belirler. İnsan stili seçer ve Cartesia harcamasından önce metni onaylar. Paketleme 2. aşamadadır. Araçlar insanı ajandan ayıramaz. Kapı dosyalarını yalnız Stüdyo sunucusu insan eylemiyle yazar. İnsan, elle işletimde bu dosyaları doğrudan kaydedebilir veya stil seçimi için mevcut `stil_sec.py` komutunu kullanabilir.

## Klasör düzeni

`EP` mutlak bölüm yolu, `A` depo kökünden `animasyon/araclar`, `PY` ise `animasyon/lemo-opuscar/.venv/bin/python` yoludur. Örnek komutlar depo kökünden çalışır. Satırdaki ok yazandan okuyana gider.

```text
kanallar/<kanal>/
├── kanal.json                  kanal yönetimi → yeni_bolum (sınıf, marka, profil yolu)
└── bolumler/<bölüm>/           yeni_bolum şablonu kurar; var olan hedef korunur
    ├── bolum.json              yeni_bolum → araçlar (seçili profil yolu, kimlikler)
    ├── build.sh                şablon → backend veya operatör
    ├── sahne.html              video sahnesinin kafesli girişi
    ├── kapak-sahne.html        kapak sahnesinin kafesli girişi
    ├── README.md               şablon → üretim ajanı
    ├── src/                    şablon, sahne için üretim ajanı → sayfa motoru
    ├── tools/                  şablon → build.sh (zamanlama, görüntü denetimi, Node testi)
    ├── fonts/                  yeni_bolum → sayfa (Montserrat ve OFL)
    ├── research/facts.json     araştırma ajanı → metin ajanı, factlint
    ├── script/
    │   ├── kanal.json          yeni_bolum → sayfa, gen_lines (marka ve profilin yerel kopyası)
    │   ├── narration.json      metin ajanı ve insan → gen_lines, factlint, TTS, kapak
    │   ├── say.json            isteğe bağlı telaffuz → onay özeti, TTS
    │   ├── onay.json           insan → gen_lines, build.sh, ücretli TTS
    │   └── lines.json          gen_lines → sayfa, izgaracheck, ses araçları, muzik_sec
    ├── stil/
    │   ├── oneriler.json       stil önerilerini hazırlayan ajan → stil_oner, stil_sec, sayfa
    │   └── secim.json          insan (stil_sec) → build.sh, sayfa, üretim ajanı
    ├── audio/
    │   ├── voice/              TTS → gen_lines ve ses araçları (<id>.wav, dur.json, words.json, kaynak.json, .cache/)
    │   ├── music.wav           muzik_sec → karistir, sescheck
    │   └── music.json          muzik_sec → karistir, sescheck, kanalın müzik geçmişi
    ├── events.json             bölümün isteğe bağlı olayları → izgaracheck
    ├── out/                    build.sh, karistir → denetimler (kilitler, proxy, voice.wav, blackdetect.txt)
    ├── publish/                build.sh ve karistir → inceleme (final.mp4, platform MP4'leri, cover.jpg)
    └── review/                 önizleme kareleri, stil örnekleri ve temas sayfası
```

Araçlar `bolum.json > profil` yolunu depo köküne göre çözer. Bu dosya bulunamazsa eski bölümler için `shorts-reels.json` seçilir ve stderr'e uyarı yazılır. Sayfa yalnız bölüm içini okuyabildiği için `script/kanal.json` aynı profili gömer. Build profil kopyası ayrışırsa durur.

## Adımlar ve komutlar

| Adım | Komut | Girdi | Çıktı | Çıkış kodları | İnsan kapısı |
|---|---|---|---|---|---|
| Bölüm aç | `"$PY" "$A/yeni_bolum.py" <kanal> <bolum> [--sinif film-dizi]` | Kanal ayarı, profil, şablon, font | Bölüm, stdout'ta mutlak yol | 0 oluşturuldu, 1 kapalı sınıf/mevcut hedef/veri hatası, 2 kullanım/kanal yok/eksik bağımlılık | |
| Araştırma | Ajan | Karakter ve güvenilir kaynaklar | `research/facts.json` | — | |
| Stil örnekleri | `"$PY" "$A/stil_oner.py" "$EP" [--kuru]` | Öneriler, gerçek çizim için bölüm sayfası ve bölüm içi veriler | `review/stil/<id>.jpg`, varsa `<id>.poster.jpg`, `karsilastirma.jpg`, stdout'ta JSON | 0 hazır, 1 `STIL:` veri/render hatası, 2 kullanım | |
| Stil seç | **[insan]** `"$PY" "$A/stil_sec.py" "$EP" <id> --secen <ad>` | Üç öneri ve insanın seçimi | `stil/secim.json`, stdout'ta dosya yolu | 0 yazıldı, 1 geçersiz öneriler/id/yazma hatası, 2 kullanım | Evet |
| Metin | Ajan | Bölüm sınıfı, doğrulanmış olgular | `script/narration.json` | — | |
| Ücret tahmini | `"$PY" "$A/tts_cartesia.py" tahmin "$EP" --voice <ses-id> --lang <dil>` | Anlatım, telaffuz, bölüm önbelleği ve sentez seçenekleri | stdout'ta ücretli ve önbellekteki karakter sayısı | 0 tahmin, 1 veri hatası, 2 kullanım/eksik girdi | |
| Metin ve ücret onayı | **[insan]** `script/onay.json` | Metin, telaffuz ve Cartesia tahmini | İnsan onay kaydı | — | Evet |
| Ses üret | `"$PY" "$A/tts_cartesia.py" "$EP" --voice <ses-id> --lang <dil>` | `script/onay.json`, aynı sentez seçenekleri, anlatım ve telaffuz | WAV, süreler, kelimeler ve `audio/voice/kaynak.json` | 0 hazır, 1 sentez/veri hatası, 2 kullanım/onay eksik veya uyuşmuyor/eksik bağımlılık | Onayı tüketir |
| Ücretli ses denemesi | **[insan]** `"$PY" "$A/tts_cartesia.py" say <metin> --voice <ses-id> --ucretli` | Metin, ses ayarları ve insanın harcama kararı | Deneme WAV dosyası ve JSON künyesi | 0 hazır, 1 sentez/yazma hatası, 2 kullanım, eksik bayrak veya anahtar | Evet |
| Zamanlamayı yaz | `node "$EP/tools/gen_lines.mjs"` | Anlatım, profil, varsa onay ve doğrulanmış ses zamanları | `script/lines.json` | 0 hazır, 1 `GEN:` ihlali veya dosya hatası, 2 kullanım | Mevcut onayı doğrular |
| Müzik listele | `"$PY" "$A/muzik_sec.py" liste` | Yerel katalog ve kanalların müzik künyeleri | stdout'ta parça başına kullanıldığı `kanal/bölüm` listesi | 0 liste, 1 katalog/veri hatası, 2 kullanım | |
| Müzik seç | `"$PY" "$A/muzik_sec.py" "$EP" <kimlik> [--tekrar-izin]` | `bolum.json`, yerel katalog, süre ve aynı kanalın geçmişi | `audio/music.wav`, `audio/music.json` | 0 seçildi, 1 eksik bölüm kaydı veya lisans/SHA-256/süre/tekrar/kilit hatası, 2 kullanım | Tekrar izni insandan |
| Denetle | `sh "$EP/build.sh" check` | Anlatım, profil, sayfa, varsa facts ve ses zamanları | `lines.json`, denetim raporları | 0 geçti, 1 ihlal/işlem hatası, 2 kullanım/çalışmadı | |
| Kare al | `sh "$EP/build.sh" kare <t…>` | Saniye cinsinden zamanlar, sayfa | `review/kare/t_<t>.jpg`, `lines.json` | 0 hazır, 1 hata, 2 kullanım/çalışmadı | |
| Stilleri göster | `sh "$EP/build.sh" stil` | Öneriler, sayfa | `stil_oner.py` ile aynı | 0 hazır, 1 hata, 2 kullanım/çalışmadı | |
| Hareket ön izle | `sh "$EP/build.sh" proxy` | Sayfa ve zamanlama girdileri | 2 fps `out/proxy.mp4`, hareket raporu, `lines.json` | 0 geçti, 1 ihlal/hata, 2 kullanım/çalışmadı | |
| Kapak al | `sh "$EP/build.sh" cover` | Sayfa, `narration.json > baslik` | `publish/cover.jpg`, `lines.json` | 0 hazır, 1 hata, 2 kullanım/çalışmadı | |
| Bayat teslimi temizle | `sh "$EP/build.sh" temizle` | `publish/` | Platform MP4’leri ve kapak silinir, `final.mp4` korunur | 0 temizlendi, 1 kilit/işlem hatası, 2 kullanım | |
| Tam yapım | `sh "$EP/build.sh"` | Stil seçimi, onay, sayfa, varsa ses ve profilde gerekli müzik | Sessiz `publish/final.mp4`, varsa platform MP4'leri, kapak, 12 karelik `review/contact.jpg` | 0 tamam, 1 kapı/denetim/kilit/işlem hatası, 2 kullanım/çalışmadı | Seçim ve onayı tüketir |
| Platform seslerini karıştır | `sh "$A/karistir.sh" "$EP"` | Stil seçimi, metin onayı, geçerli ses, sessiz ana kopya, zamanlama ve gerektiğinde lisanslı müzik | `out/voice.wav`, `publish/<ad>.mp4` | 0 hazır, 1 kapı/karışım/denetim/kilit hatası, 2 kullanım/çalışmadı | Seçim ve onayı doğrular |
| Paket | 2. aşama | — | — | — | |

`stil_oner --kuru` dosya yazmadan `{"kareler":[],"karsilastirma":null}` döndürür. Gerçek çağrının JSON yolları bölüme göredir. Temas sayfasının üst sırası üç örnek kareyi, alt sırası varsa referans posterlerini gösterir. Her hücre 375 px genişliğindedir. `karsilastirma` temas sayfasına ayrılmış kimliktir. İlk üretim öncesinde stil ön izlemesi, zamanlama dosyası henüz yoksa geçici okuma zamanlamasını bellekte hesaplar.

`muzik_sec` seçimden önce `bolum.json` arar ve dosya yoksa `muzik_sec: bolum.json yok` ile kod 1 döndürür. `MOTOR_MUZIK` ayarlıysa o dizindeki `kitaplik.json` dosyasını okur. Seçilen kayıt `tur: "muzik"`, geçerli lisans ve SHA-256 ile videodan en az 0,5 sn uzun olmalıdır. Aynı kanaldaki başka bir bölümde kullanılan parça için `--tekrar-izin` yalnız insan kararıyla verilir. Bayrak, `music.json` dosyasına `"tekrar_izin": true` yazar. Aynı bölüme yeniden seçim yapılabilir.

## JSON girdileri

```json
[
  {
    "id": "origin",
    "claim": "<doğrulanabilir iddia>",
    "sources": [{"url": "https://example.com/a"}, {"url": "https://example.org/b"}]
  }
]
```

`research/facts.json` olgu dizisidir. `number` ve `note` isteğe bağlıdır. `status: "unknown"` bilinmeyeni işaretler. Anlatım yalnız doğrulanmış olgulara bağlanır. Factlint en az iki farklı kaynak alan adı arar. Kaynakların gerçekten bağımsız olduğunu ajan doğrular.

```json
{"baslik":"CHARACTER NAME","lines":[{"id":"hook","text":"<screen text>","say":"<optional spoken text>","facts":["origin"]}]}
```

`script/narration.json` sıralı cümleleri taşır. `say` isteğe bağlıdır. TTS varsa önce `script/say.json` geçersiz kılmalarını, sonra `say`, son olarak `text` alanını kullanır. İnsan tahmindeki ses/model/dil/hız/duygu seçenekleri ve telaffuz ile metni birlikte değerlendirir.

```json
{"metin_sha256":"<SHA-256>","onaylayan":"<boş olmayan ad>","tarih":"2026-11-30T10:00:00+03:00"}
```

Onay yalnız `<EP>/script/onay.json` yolundan okunur. `metin_sha256`, `script/narration.json` ham baytlarının, bir NUL baytının ve varsa `script/say.json` ham baytlarının art arda birleştirilmesiyle hesaplanır. Telaffuz dosyası yoksa NUL baytından sonra veri gelmez. `onaylayan` boş olamaz, `tarih` ISO 8601 biçimindedir. Eski `narration_sha256` şeması açık hatayla reddedilir. Anlatım veya telaffuz değiştiğinde insan yeniden onaylar ve ses yeniden üretilir.

Onay, bölümün Cartesia harcamasını da kapsar. `tahmin` için `--voice` zorunludur. Aynı sentez seçenekleriyle tahmin ve üretim aynı önbellek anahtarını kullanır. Bölüm sentezi geçersiz onayda, `say` kipi ise `--ucretli` olmadan ağ çağrısından önce kod 2 ile çıkar.

`stil/oneriler.json` tam üç `{id, ad, lemo_stil, gerekce, palet, ornek_kare_t}` kaydı içerir. Lemo dizini gerçek olmalı. Palet `zemin`, `murekkep`, `vurgu` için `#RRGGBB` değerleri taşır. İnsan seçimi `{id, ad, lemo_stil, palet, secen, tarih}` olarak kaydedilir. Seçim alanları önerideki kayıtla eşleşir. Öneri dosyası yoksa `stil_sec.py`, `stil_sec: stil/oneriler.json yok` ile kod 1 döndürür.

Başarılı TTS, `audio/voice/kaynak.json` dosyasına `{metin_sha256, voice, model, lang, speed, emotion, tarih}` yazar. Ses özeti güncel özet ve onayla aynı olmalıdır. Her anlatım kimliği için bir `audio/voice/<id>.wav` bulunur ve fazladan WAV kabul edilmez. `gen_lines.mjs`, `dur.json` varsa bu bağı doğrular. Geçersiz seste bölüm zamanlamasını yazmadan `GEN: ses metinle uyuşmuyor (<neden>) — tts_cartesia.py ile yeniden üret` ile kod 1 döndürür. Ses zamanı ve onay kaydı yoksa zamanlama ön izleme uyarısı verir.

`audio/voice/dur.json` satır kimliğini klip süresine, `words.json` satır kimliğini `{w,start,end}` dizisine eşler. `lines.json` ekran zamanlarını profilin kare ızgarasında tutar. `lead` ve `voice_at` ses hassasiyetindedir. İlk kelime `t0` anına oturur. Sonraki cümle klip bitişi + 0,15 sn sonrasındaki ilk karede başlar. Son cümle klip bitişi + 0,6 sn sonrasındaki ilk kareye kadar kalır. Bir saniyelik sönme ve iki saniyelik künye alanı süreye dahildir. Ses klibi sıfırdan önce başlıyor veya önceki kliple çakışıyorsa zamanlama renderdan önce durur.

Künye varsa kanalın `script/kanal.json`'a kopyalanan `marka_paleti` alanını kullanır. BID işaretinin kıvılcımı sönme tamamlandıktan sonra fitilde 1,2 saniye ilerler ve D'ye yaklaşık 12 piksel kala titreşir. Paletsiz bölümler varsayılan künyeyi kullanır.

## BID'in iki katmanlı render sözleşmesi

- Stüdyo'nun dış süresi, araç lideri çıktıktan sonra açık stdout/stderr borularını da kapsar. `build.sh` her `video.mjs` ve `still.mjs` çağrısını ayrı bir süreç grubunda `bekci.py` ile izler. `LEMO_DONE_SONRASI_SN` varsayılan 60 sn, `LEMO_TOPLAM_SN` varsayılan 3600 sn'dir. Süre dolunca render grubu kapanır ve yapım 124 ile durur.
- `sahne.html` ve `kapak-sahne.html` bölümün ajan modüllerini ayrı girişlerden çalıştırır. `.ajan-kodu` işareti kafesi zorunlu kılar. Video sahnesi yalnız `{t, sceneIndex, fade}` ve dondurulmuş `profile`, `palette`, `style` kopyalarını alır. Kapak sahnesi `drawCover(g, { profile, palette, style })` ile başlıksız çizilir.
- `bindirme_kur.py`, kafessiz açılan ayrı dizine kanonik kodu ve fontu, `script/{lines,kanal,narration}.json`, varsa `stil/secim.json`, `events.json` ve bölüm içi yerel SVG logoyu kopyalar. Dosya ve üst dizin bağları reddedilir. `bindirme.html` ve `bindirme-kapak.html` aynı şeffaf bindirme kodunu çalıştırır. `TEXTS(t)` yalnız güvenilir sayfadan alınır.
- İki video `render(f / fps)` ile aynı kare aralığında çizilir. `TOTAL = round(lines.json.dur × fps)` sayfa dışından verilir. FFprobe toplamı, genişlik ve yüksekliği, kare hızını her iki videoda doğrular. RGB üzerinde düz alfa `overlay=format=auto` sonrasında BT.709 sınırlı aralık ve H.264 kodlama uygulanır. Şeffaf ara video kayıpsız RGBA PNG kareleri taşıyan MOV dosyasıdır.
- Ara video ve PNG katmanları geçici yapım dizininde tutulur. Kare ve kapak modları iki PNG'yi birleştirir. Stil önizlemesi geçici dizinlerde sunucunun yazdığı `stil/secim.json` dosyasını kullanır. Proxy aynı video birleştirmesini 2 fps'de çalıştırır.
- Stüdyo görüntü yapımından sonra `karistir.sh` çalıştırır ve doğrulanan teslimleri paketler. Yayın öncesi ekran metnini kullanıcı videoyu izleyerek denetler. YouTube yüklemesi Gizli yapılır.

## Denetimler ve çıkış kodları

| Komut | Kontrol ve girdi | Çıktı |
|---|---|---|
| `"$PY" "$A/izgaracheck.py" "$EP"` | `lines.json` ve varsa `events.json` kare zamanları | stdout'ta ızgara ihlalleri |
| `"$PY" "$A/factlint.py" "$EP"` | `facts.json`, `narration.json`, `lines.json` | stdout'ta kaynak ve sayı ihlalleri. Build, facts dosyası yoksa deneme iletisiyle atlar |
| `node "$A/textcheck.mjs" "$EP" [--step 0.1]` | Güvenilir bindirmenin `TEXTS(t)` kutuları ve profil | stdout'ta güvenli alan, çakışma ve rozet denetimi |
| `"$PY" "$A/motioncheck.py" "$EP" [--video <ep-göreli-veya-mutlak-MP4>]` | Sessiz video veya proxy, nesne bandı, varsa sönme sınırı | stdout'ta hareket ve görüntü farkları |
| `"$PY" "$A/sescheck.py" "$EP" publish/<ad>.mp4 --muzik 0\|1` | Tek ses izi, profil LUFS/TP, `out/voice.wav`, klipler, 1 ise müzik lisansı ve doğrulama özeti | stdout'ta ses denetimi |
| `"$PY" "$A/teslimcheck.py" "$EP" publish/<ad>.mp4` | Süre, çözünürlük, fps, H.264, BT.709, edit list, tek AAC izi | stdout'ta biçim denetimi |
| `"$PY" "$A/teslimcheck.py" "$EP" publish/final.mp4 --sessiz` | Aynı görüntü kuralları, sıfır ses izi | stdout'ta sessiz ana kopya denetimi |

Denetimlerde `0` temiz, `1` ihlal veya işlem hatası, `2` kullanım veya denetimin çalışmaması demektir. `--help` kullanım kodu 2 döndürür. Build alt komutun hatasıyla durur. Tam yapım görüntünün ilk PTS değerlerini ve sıfır video başlangıcını denetler. Sönme dışındaki siyah görüntü hatadır. Freezedetect uyarısı rapora yazılır, motioncheck sonucu yapımı durdurabilir. Karışım, kodlamadan önce sırasıyla stil seçimini, metin onayını, sesin onaylı metinle bağını ve profil gerektiriyorsa müziği doğrular. Başarısız kapı `karistir: <kapı>: <neden>` ile kod 1 döndürür ve dosya yazmaz. Müzik için `music.json` künyesi, `music.wav` boyutu ve SHA-256 özeti, aynı kimliğin katalog özeti ve iki lisans alanı, ardından tekrar izni verilmemişse kanal geçmişi doğrulanır. Okunamayan katalog karışımı durdurur. Karışım tüm platform dosyalarını denetledikten sonra yerlerine taşır ve sessiz ana kopyanın zamanlamayla aynı sürede kalmasını ister.

Tam yapım, kilidi aldıktan sonra `publish/` içindeki platform MP4’lerini ve `cover.jpg` dosyasını temizler. Önceki `final.mp4`, başarılı normal yapımın sonunda yenilenir. Yapım, denetim, varsa karışım, kapak ve temas sayfası tamamlanınca dosyaları teslim yollarına taşır. Ses zamanlaması bulunmayan normal yapım sessiz ana kopya üretir. Backend platform dosyalarını yalnız sesli bir yapımın başarılı çağrısından sonra ve o anki profilden okur.

`DENEME=1 sh build.sh` stil ve metin onayı zorunluluğunu ön izleme için kaldırır. Mevcut hatalı onay kaydı veya bayat ses zamanlaması yine hata verir. Deneme ses karışımını atlar, yeni `final.mp4`, `cover.jpg` ve `contact.jpg` dosyalarını `review/` altında bırakır ve `DENEME: yayınlanamaz (stil seçimi/metin onayı atlandı)` yazar.

## Profiller ve yük

| Kanal | Profil / dil | Metin | Nesne bandı | Teslim |
|---|---|---|---|---|
| Before It Drops | `shorts-reels.json` / İngilizce | x 60–940, y 250–1480 | y 250–1480 | YouTube anlatım + lisanslı müzik, Instagram yalnız anlatım |
| Plak Arkası | `reels-tr.json` / Türkçe | x 60–940, y 180–1700 | y 180–1390 | Instagram yalnız anlatım |

İki profil de 1080×1920, 30 fps ve −14 ± 1 LUFS, ≤ −1 dBTP kullanır. Süre sınırı BID’de 60 sn (5 Ara 2026 kullanıcı kararı; önce 59), PA’da 90 sn. Instagram müziğini kullanıcı Instagram'da ekler. Şarkıya göre vuruş zamanlaması bölümün kendi `tools/gen_lines.mjs` dosyasında kalır ve ortak `lines.json` sözleşmesini üretir.

Renderler başsızdır. `nice -n 15`, iki render worker'ı, `ffmpeg -threads 2` ve `LEMO_FF_THREADS=2` kullanılır. `out/.kilit` bölümün eşzamanlı build ve karışım çağrılarını engeller ve çıkışta kalkar. Backend farklı bölümlerdeki yapımları da sıraya alır. Müzik seçimi kanal içinde kilitlenir.

## Plak Arkası (reels-tr)

Kanalın `animasyon_profili` alanı `animasyon/profiller/reels-tr.json` dosyasını gösterir. Bölümler `kanallar/plak-arkasi/bolumler/` altında kendi `build.sh` dosyalarını ve sayfalarını taşır. Üretim kararları ve G1–G15 [Plak Arkası üretim kılavuzunda](../kanallar/plak-arkasi/uretim-kilavuzu.md) bulunur.

- Stüdyo, PA kanalını `animasyon.akis: "pa"` ile seçer. PA uçları `ayar.json > animasyon.plak_arkasi_acik` ile yerel olarak açılır; 4 Ara 2026 kullanıcı kararıyla açık (`true`). Açıkken `/api/yetenekler` `plak_arkasi` bildirir.
- Yeni bölüm sınıfsız `bolum.json` ve `animasyon/sablon-pa/` ile başlar. `.arayuz-uretim.json` künye, şarkı dosyası künyesi, vuruş özeti, adımlar ve olayları tutar. Eski bölümler salt okunur ve yayın numaraları `publish/YAYIN.md` başlıklarından okunur.
- Şarkı `audio/song.<uzantı>` altında tutulur. Vuruş işi `timeline.json` ve gerçek şarkıda `preview/beat_flash.wav` yazar. Tempo sınıflamasında sözsüz girişin vuruş aralıkları kullanılır. Medyan aralıktan %5'i aşan sapma değişken tempo sayılır.

- Bölüm açılışı sıraya araştırmayı alır. Araştırma `research/facts.json` ve ardından üç stil önerisi üretir. Her stil önerisinin üç karesi bir JPEG sayfasıdır. İnsan stili seçince metin ve bağımsız doğrulama (`research/factcheck.json`) çalışır. Cümleler ve ekranda görünmeyenler dahil tüm olgular doğrulanır. Gerçek harita ve sığan metin hazır olduğunda araçsız `pa_sahne` kafeste denetlenir ve görsel açıklaması sahne özetine bağlanır. Ardından yerel Cartesia tahmini hazırlanır. Yalnız araştırma ve bağımsız doğrulama salt okunur web araçlarını kullanır.
- `script/narration.json` içindeki `pa-studyo-1` metni ölçü ve yarım vuruşlara yerleştirilir. Kapı 3 gerçek vuruş haritası, okuma bütçesine sığan doğrulanmış cümleler ve bağlı olgular, güncel metin özeti ve açık ücret onayı ister. Telaffuz ve metin özeti için BID ile ortak `script/say.json` kuralı uygulanır.
- Yeniden araştırma metin ve onayı düşürür, seçili stili korur. Öneri kabulü ilgili cümlenin telaffuzunu da siler. Onaylı bölümün şarkısı ve vuruş haritası sabitlenir.
- `tools/gen_lines.mjs`, PA-2’nin ölçü yerleşimini değişken tempolu `timeline.json` üzerinden `script/lines.json` dosyasına çevirir. Yazı bloğu, künye, logo ve kapak başlığı ayrı güvenilir bindirme dizininde çizilir. Ortak BID dosyaları ve PA’ya özel varlıklar şablon SHA-256 listesiyle kurulur.
- Anlatım bloğunda aynı anda tek cümle görünür. Yeni cümle eskisinin yerine basılır (s004, 2026-11-17). Cümleler künyenin üstündeki tam alana ortalanır ve aynı ekranda ortak punto kullanır. `t1` cümlenin sonraki basıma devredildiği veya ekranın bittiği andır. Cümle ve ekran değişimlerinde aynı yarım vuruşluk silme uygulanır.
- Kapı 3 onayı yayın no’yu ve sahne denetimini doğrular ve sırayı başlatır. Adımlar `ses` → `zamanlama` → `kunye` → `yapim` → `kontroller` → `seslendir` → `paket` biçimindedir. `surdur` yalnız hataya düşen yapımı sürdürür. Ses adımı bittiyse yeni ücret onayı gerekmez.
- Sesli zamanlama cümlenin ilk kelimesini vuruşa yerleştirir. Ekran süresi en az okuma süresi ve ses + 0,3 sn kadardır. Yalnız `script/lines.json` güncellenir. Sığmayan cümle `ses_sigmiyor` ile yapımı durdurur.
- Altı kontrol `review/kontroller.json` altında izlenir. `pa_yayin` en az iki bağımsız kaynaklı doğrulanmış olgu kümesinden seçim yapar ve sahne açıklamasından alt metin üretir. Sunucu kapanış cümlesini kanca yapar ve Instagram paketini yazar. Şarkılı önizleme yalnız `preview/sync_preview.mp4` ile yerel medya ucundan sunulur.
- PA `build.sh` kipleri `check`, `kare`, `stil`, `cover` ve `temizle`. `DENEME=1` onaysız bir deneme üretir. Sunucu iç kipleri `zamanlama` ve `proxy` zamanlama ve hareket denetimini çalıştırır. [PA şablonu](../../animasyon/sablon-pa/README.md)

`animasyon/araclar/pa/` içindeki araçlar ve [kullanım satırları](../../animasyon/araclar/pa/README.md).

| Araç | İşlev |
|---|---|
| `songsync.py` | Kullanıcının verdiği şarkıdan vuruşları ve ölçü başlarını çıkarır. `timeline.json` ve istenirse vuruş tıklı yerel önizleme üretir. |
| `beatcheck.py` | `script/lines.json` ve `events.json` zamanlarının haritadaki vuruşlara veya yarım vuruşlara oturduğunu denetler. |
| `factlint.py` | Ekrandaki sayıların kaynaklı iddialarda bulunduğunu denetler. |
| `textcheck.mjs` | Görünen metinlerin güvenli alanını, çakışmasını ve seri künyesi boşluğunu ölçer. |
| `motioncheck.py` | y 180–1390 bandında durağanlığı ve kareler arası görsel farkı ölçer. |
| `voice_track.py` | Cümle kliplerinin ilk kelimesini kendi vuruşuna oturtur ve ses düzeyini ayarlayıp anlatım WAV'ı yazar. |
| `voice_mux.sh` | Anlatımı AAC olarak ayrı kodlar, sessiz görüntüyle birleştirir ve `voicecheck.py` çalıştırır. |
| `voicecheck.py` | Tek ses izi, −14 ± 1 LUFS, ≤ −1,0 dBTP, ilk kelime senkronu ve sönme sırasında sessizlik denetimi yapar. |

### Zamanlama, ses ve teslim

`timeline.json`, gerçek vuruşları (`beats`), ölçü başlarını (`downbeats`), `song_start`, `vocal_in` ve varsa imge zamanlarını taşır. Bölümün `tools/gen_lines.mjs` betiği haritayı, `script/narration.json` ve `script/texts.json` ile birleştirip `script/lines.json` üretir. Aynı betik `kanallar/plak-arkasi/marka/kimlik/seri.json` dosyasını `script/series.json` olarak kopyalar. Sahne olayları da ölçü/vuruş zamanından türetilir.

Ortak komut `python3 animasyon/araclar/tts_cartesia.py <bölüm> --voice <id> --lang tr` ses üretmeden önce ve sonra `script/onay.json` kaydını denetler. Yayın için `publish/final.mp4` tek AAC 48 kHz izinde yalnız Türkçe anlatım taşır. Kullanıcının `audio/song.<tür>` dosyası yerel analiz ve `preview/` altındaki şarkılı önizleme içindir. Kullanıcı şarkıyı ve videoyu Instagram'da birleştirip paylaşır.

| Komut | İşlev |
|---|---|
| `sh build.sh check` | Bölüm dizininde zamanlamayı ve olay listesini üretir, tam film renderı olmadan vuruş, sayı, metin ve okuma denetimlerini çalıştırır. |
| `sh build.sh proxy` | s004'te 2 fps `out/proxy.mp4` üretir ve hareket ile siyah kare bulgularını raporlar. Proxy hareket denetimi rapor amaçlı çalışır. |
| `sh build.sh cover` | `src/cover.js` ve `?cover=1` ile ayrı çizilen `publish/cover.jpg` dosyasını üretir. |
| `sh build.sh` | Tam yapım. Zamanlama, denetimler, render ve kodlamadan sonra `publish/final.mp4`, kapak ve `review/` kareleri hazırlanır. Şarkı dosyası varsa yerel önizleme üretilir. |

s004 tam yapımda bölüm içindeki `tools/voice_track.py` ve `tools/voicecheck.py` kopyalarını çağırır. s002, s003 ve s003 hızlı pilotunun tam yapımdaki ses adımı hâlâ `$HERE/../../tools/voice_mux.sh` yolunu çağırır. Bu yol worktree'de yoktur. Taşınan betik `animasyon/araclar/pa/voice_mux.sh` altındadır. `script/vN/` önceki sürümlerin arşividir.

Bölümlerin `out/`, `preview/`, `review/` ve `.cache/` dizinleri ile `*.mp4`, `*.wav`, `*.mp3`, `*.npy` dosyaları Git dışıdır. Buna yayın MP4'ü, TTS klipleri ve yerel şarkı dosyası dahildir. Kullanıcının şarkı kaydı yüklenmez.

### Before It Drops ile farklar

| Konu | Before It Drops (BID) | Plak Arkası (PA) |
|---|---|---|
| Profil ve dil | `shorts-reels.json`, İngilizce | `reels-tr.json`, Türkçe |
| Görüntü ve azami süre | 1080×1920, 30 fps, profilde 60 sn | 1080×1920, 30 fps, profilde 90 sn |
| Zaman kaynağı | Profilin kare ızgarası ve anlatım/klip süreleri | Şarkının gerçek vuruş haritası `timeline.json` |
| Metin ve nesne bandı | Metin x 60–940, y 250–1480, nesne y 250–1480 | Metin x 60–940, y 180–1700, nesne y 180–1390 |
| Denetimler ve ses birleştirme | Ortak `animasyon/araclar/`, `izgaracheck.py`, `karistir.sh`, `sescheck.py` | `animasyon/araclar/pa/`, `beatcheck.py`, `voice_mux.sh`, `voicecheck.py` |
| Teslim | Sessiz ana kopya. YouTube anlatım ve lisanslı müzik, Instagram yalnız anlatım. | Instagram `publish/final.mp4`, yalnız anlatım. Şarkılı kopya yerel `preview/` altında. |
