# Plan 2c: ekranlar — tasarım

Tarih: 2026-11-22 · Durum: taslaklar kullanıcıyla onaylandı (yerleşim C, koyu stüdyo, üç ekran "uygun")
Üst belge: `2026-11-22-shorts-studyo-arayuz-design.md` (bu not onun "Ekranlar" bölümünü ayrıntılandırır).
Taslaklar: `.superpowers/brainstorm/28732-1795376720/content/` (`yerlesim.html`, `stil-metin-onayi.html`, `ekranlar.html`; yerel, git dışı).

## Amaç

Plan 2a'nın sunucusu oyun adından pakete kadar bütün akışı HTTP ile yürütüyor ama ekran yok. Kullanıcı bu akışı
sohbet yazmadan, tıklayarak yürütmek istiyor. 2c bu ekranları sahte ajanla çalışır hâle getirir; gerçek ajan (2b),
galeri ve todolar (3) bu planda yok.

## Hedefler

1. `./motor.sh arayuz` → tarayıcıda koyu "stüdyo" görünümlü tek sayfalık uygulama.
2. Yerleşim C: solda iş listesi (Yeni keşif, süren keşifler ve işler, soluk "Galeri" ve "Todolar · Plan 3"),
   sağda seçili kaydın ekranı.
3. Dört ekran: Yeni keşif + tür, Konu kartları, Metin onayı, Üretim. Her keşif ve iş durumunun bir görünümü var
   (aşağıdaki tablo).
4. İki insan kapısı ekranda da açık: konu kartında ayrı "Bu konuyla devam" düğmesi; "Onayla ve üret" uyarı
   varsa ayrıca onay ister.

## Hedef olmayanlar

Galeri, karşılaştırma, todolar, müzik değiştirme (Plan 3). Gerçek ajan ve kum havuzu (2b). Açık tema / tema
seçimi. Telefon düzeni (yalnız masaüstü genişliği; ≥1100 px hedef, daha dar ekranda sol liste daralır).
Film/dizi (kilitli sekme).

## Olmaması gerekenler

- Ekranda tek tıkla, yanlışlıkla konu onayı ya da üretim başlaması.
- Sunucunun reddettiği bir durumu ekranın "başarılı" göstermesi (her hata yanıtı görünür ileti olur).
- Ajanın yazdığı herhangi bir metnin HTML olarak işlenmesi (yalnız metin düğümü; `dangerouslySetInnerHTML` yok).
- Kilitli sunucuda "yeniden başlat" demek: doğru ileti "`isler/.arayuz.kilitli` dosyasını inceleyip sil, sonra aç".

## Kullanıcıya düzeltme (taslak C'nin vaadi)

C'yi "üretim sürerken başka keşif yaparsın" diye önerdim. 2a'nın kararı tek sıradır: üretim (tek sıra kaydı,
`is:<ad>`) sürerken yeni keşif **reddedilmez ama sıraya girer** ve üretim bitince başlar. Ekran bunu açıkça
"sırada — üretim bitince başlar" diye gösterir. Ayrı keşif kilidi bütünlük kapısını yeniden açtığı için 2c'de
yok (benim önerim; kullanıcı aksini isterse ayrı plan).

## Yaklaşımlar (istemci araçları; benim kararım, üst belge React'i sabitledi)

- **A. React 19 + Vite + TypeScript, derlenmiş statik dosya (SEÇİLDİ).** `arayuz/istemci/` kaynağı, `vite build`
  çıktısı `arayuz/istemci/dist/`, Hono bunu sunar. Sunucuyla aynı depoda, aynı `tipler.ts` türleri içe alınır.
- B. Derlemesiz Preact + htm: bağımlılık az ama tür paylaşımı ve test zayıf.
- C. Sunucu tarafı HTML (Hono JSX) + küçük betik: canlı SSE ekranları ve düzenlenebilir metin için elverişsiz.

Stil: düz CSS (CSS değişkenleri, tek tema), bileşen kütüphanesi yok. Durum: React `useState`/`useReducer` +
küçük `fetch` sarmalayıcısı; yönlendirme `location.hash` (`#/kesif/<kimlik>`, `#/is/<ad>`), kütüphane yok.

## Bütünlük kapısıyla uyum (zorunlu)

`arayuz/` korunan köktür; ajan çalışırken altında herhangi bir dosya değişirse sunucu kalıcı kilitlenir.
- İstemci derlemesi **sunucu açılmadan önce** yapılır: `./motor.sh arayuz` önce `npm run istemci:derle`
  çalıştırır (çıktı güncel değilse), sonra sunucuyu açar. Sunucu çalışırken derleme ya da Vite geliştirme sunucusu
  yok (README'de yazılır).
- `dist/` git dışıdır; yoksa sunucu açılmaz ve "önce derle" der.
- Testler gerçek kökleri değil geçici kökleri kullanır (2a kuralı aynen).

## Sunucuya eklenecekler

| Ek | Neden | Kural |
|---|---|---|
| `GET /` ve `GET /assets/*` → `istemci/dist` | ekranlar | yalnız `dist` içi, sembolik bağ yok, `Content-Security-Policy: default-src 'self'; img-src 'self' https://i.ytimg.com; media-src 'self'; frame-ancestors 'none'`; giriş belirteci (`?b=`) akışı 2a'daki gibi |
| `POST /api/kesif/:kimlik/iptal` | süren/sıradaki keşfi bırakmak | `Sira.iptal("kesif:"+kimlik)`; kayıt bugünkü gibi `hata` + "iptal edildi" olur (şema değişmez; ekran bu metni gri "iptal edildi" diye gösterir) |
| `GET /api/is/:ad` genişler: `kontrol_raporu`, `ekran_yazilari`, `yayin` | "Raporu aç"; 2a'dan devreden "ekran yazısı onaydan geçmiyor" notu | salt okuma, her alan ≤ 64 KB. `kontrol_raporu`: işin `KONTROL.md`'si, yalnız `adimlar.kontrol` `bitti`/`hata` iken, yoksa null. `ekran_yazilari`: donmuş `isler/<ad>/cekimler.json`'dan `cekimler[].katman[]` içindeki `tur:"panel"` satırları (`satirlar[i][0]`) ve `ayar.sayac[].metin`; kurgu adımından önce boş liste. `yayin`: `paket.json`'daki başlıklar, açıklama, sabit yorum (o da onaysız ajan metni) |
| `GET /api/is/:ad/medya/:ad_anahtari` | paket videosu, kare sayfası, kanca karesi | anahtar → dosya eşlemesi, serbest yol yok: `video` → `<paket>/<ad>.mp4`, `paylas` → `<paket>/<ad>-paylas.mp4`, `kareler` → `kontrol/kareler.jpg`, `kanca` → `kontrol/kanca-3sn.jpg`. `<paket>` yalnız `kayit.paket` (iş `bitti`); paketten önce kareler işin kendi `isler/<ad>/kontrol/` dizininden (kontrol düşen işi görmek için). Yol bu iki köke sabit, sembolik bağ ve sert bağ (nlink>1) reddedilir, `Range` desteği, çerezle kimlik |
| Motor satırları olaylara | Üretim ekranının günlüğü | bugün hiçbir yere gitmiyor: `ana.ts`'de `Motor`'a `satir` geri çağrısı bağlanır; stdout/stderr satır satır `tur: "motor"` olay, satır ≤ 500 karakter, saniyede en çok 20 satır (fazlası "… N satır atlandı" olur) |
| `GET /api/durum` + `kilit_nedeni` | kırmızı perde nedeni gösterir | `Butunluk`'a nedeni okuyan alıcı eklenir |
| Kilit iletileri | yukarıdaki "olmaması gereken" | sunucu ve `motor.sh` iletileri "`isler/.arayuz.kilitli` dosyasını incele, sil, sonra aç" der. Açılışta işaret varsa sunucu bugünkü gibi açılmaz; terminale neden ve bu ileti yazılır (perde yalnız çalışırken oluşan kilit için) |
| CSP | YouTube küçük resimleri | `sunucu.ts`'deki genel ara katman her yanıtın CSP'sini ezer; ara katmanın kendisi `default-src 'self'; img-src 'self' https://i.ytimg.com; media-src 'self'; frame-ancestors 'none'` olur |

Var olanlar yeterli: kenar listesi `GET /api/durum` (keşifler, işler, sıra; sıradaki keşif `sira.bekleyenler`
ile ayırt edilir) ile beslenir; konu kartı verisi (`videolar[].baslik/kanal`, `video_kaynak`, `tiklanabilir`,
`neden_tiklanamaz`) keşif kaydında var.

## İstemci kuralları

- Her POST `X-Arayuz: 1` başlığı ve `Content-Type: application/json` ile; `credentials: "same-origin"`.
- En çok iki SSE akışı açık: seçili kaydın olayları. Kenar listesi 3 sn'de bir `GET /api/durum` ile yenilenir
  (sunucu sınırı 20 akış).
- SSE koparsa üstel geri çekilmeyle yeniden bağlanır; bağlantı yokken üst şeritte "sunucuya ulaşılamıyor".
- Metin onayı gönderilirken o an ekranda olan `taslak.sha` yollanır; sunucu 409 (eski taslak) dönerse ekran
  "metin bu arada değişti" der, yeni taslağı yükler, kullanıcının düzenlemesini kaybetmeden yan yana gösterir.
- Kanca seçenekleri **yalnız gösterim**: ✓ işareti metnin şu anki ilk cümlesine karşılık gelen varyantı gösterir;
  "Bunu kullan" düğmesi metnin ilk cümlesini istemcide o varyantla değiştirir (sunucuya ayrı alan gitmez).
- Tarih/saat yerel saat diliminde, Türkçe biçimde.

## Durum → ekran

| Kayıt / durum | Ekran | Eylem |
|---|---|---|
| keşif `calisiyor` (sırada) | Yeni keşif, "sırada — üretim bitince başlar" ya da dönen gösterge | İptal |
| keşif `oyun_bekliyor` | "Hangisini kastettin?" kartları (`belirsiz`) | karta tıkla → `oyun` |
| keşif `tur_bekliyor` | "✓ Tanındı" satırı + tür kartları; kilitli türler soluk "yakında" | karta tıkla → `tur` |
| keşif `taraniyor` | tür seçili, "konular aranıyor" + olay satırları | İptal |
| keşif `konu_bekliyor` | Konu kartları; tıklanamazlar soluk + `neden_tiklanamaz`; `reddedilen` katlanır listede | "Bu konuyla devam" → `konu` |
| keşif `konu_bekliyor`, tıklanabilir konu yok | "İki kaynaklı konu bulunamadı" + soluk kartlar | "Aynı oyunla yeni keşif" (oyun adı dolu gelir; sunucu `konu_bekliyor`'dan tür değiştirmeye izin vermez) |
| keşif `hata` | kırmızı kutu + `hata` metni; metin "iptal edildi" içeriyorsa gri "iptal edildi" | Yeni keşif |
| iş `sirada` / `calisiyor`, aşama `hazirlik` | Üretim ekranı (adımlar: onay, topla, metin) | Durdur |
| iş `bekliyor`, aşama `metin_onayi` | Metin onayı | Yeniden yaz (not) / Onayla ve üret |
| — `metin_uyarilari` dolu | dayanaksız cümleler metinde sarı altı çizili + listede; "Onayla ve üret" önce "uyarılara rağmen onayla" sorar → `uyarilari_kabul: true` | |
| — `geri_donus_nedeni` dolu | metnin üstünde sarı şerit: "Üretim metni geri gönderdi: <neden>" | |
| iş `calisiyor`, aşama `uretim` | Üretim ekranı (12 adım, "Şu an", günlük) | Durdur |
| iş `durduruldu` / `yarida` | Üretim ekranı, sarı şerit | Sürdür |
| `kurcalandi: true` (durum `hata`; **önce bu denetlenir**) | kırmızı şerit: "Ajan bu işin dosyalarına dokundu; konu yeniden seçilmeli" | Yeni keşif (Sürdür yok; sunucu reddeder) |
| iş `hata` (adım hatası) | ilgili adım kırmızı + `hata.ileti` | Sürdür |
| `tukendi`, `adimlar.kontrol` = `hata` | kırmızı şerit "Kontrol 3 turda geçmedi" + "Raporu aç" (`kontrol_raporu`) + kare sayfası | Sürdür (kurguyu yeniden dener) |
| `tukendi`, kontrole gelmeden (kurgu taslağı 3 kez reddedildi) | kırmızı şerit "Kurgu taslağı 3 kez reddedildi" + `son_red` | Sürdür |
| iş `goruntu_yetersiz` | gri şerit + neden | Yeni keşif |
| iş `bitti` | video oynatıcı (`medya/video`), kanca karesi, kare sayfası, "Ajanın yazdığı, onaydan geçmeyen metinler" kutusu (ekran yazıları + yayın başlıkları/açıklama), paket yolu (kopyalanabilir) | — |
| sunucu `kilitli` | tüm sayfa kırmızı perde + kilit nedeni + işaret dosyası iletisi; POST düğmeleri kapalı | — |
| disk < 2 GB | üst şeritte uyarı; "Ara" ve "Bu konuyla devam" kapalı | — |
| ajan `sahte` | üst şeritte küçük "sahte ajan" rozeti | — |

Adım adları ekranda Türkçe: onay "Konu onayı", topla "İndirme ve döküm", metin "Metin", seslendir "Seslendirme",
sik "Sessizlik kırpma", zaman "Zamanlama", muzik "Geçici müzik", kurgu "Kurgu", kur "Render", kontrol "Kontrol",
paket "Paket", temizlik "Temizlik".

## Sınama

- Bileşen testleri: vitest + jsdom + Testing Library; her durum satırı için en az bir test (yukarıdaki tablo).
- Sunucu eklerine birim testleri (medya yolu kaçışı, sembolik/sert bağ, Range, CSP başlığı, iptal).
- Uçtan uca: geçici köklerde sahte ajanla sunucu açılır, yerleşik tarayıcıda oyun adından paket videosunun
  oynamasına kadar tıklanır (gerçek kuyruk ve `isler/` kullanılmaz; `onayla` yalnız geçici kökte çalışır).
- 2a testleri (467 TS, 127 Python) ve `./motor.sh kontrol bigfoot` geçmeye devam eder.

## Yapana bırakılanlar

Bileşen bölümlemesi, CSS ayrıntısı (renkler taslaktaki gibi: zemin `#12151b`, kenar `#0b0d11`, kutu `#1a1e26`,
vurgu `#e9b53c`, kanıt yeşili `#5fd69a`, bilinmiyor sarısı `#f2b84b`, hata `#f27b7b`), ikonlar (emoji ya da
satır içi SVG), yükleme göstergeleri, boş durum metinleri.
