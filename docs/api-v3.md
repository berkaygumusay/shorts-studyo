# API v3 — yerel sunucu sözleşmesi

Sunucu: `arayuz/` (yalnız `127.0.0.1`). İstemci: native uygulama. Alan adları Türkçe ASCII `snake_case`.
Örnek yanıtlar: `arayuz/ornekler/v3/<dosya>.json` (dosya gövdenin kendisidir).

**Durum işareti:** **[VAR]** bugün çalışır · **[B1]…[B4]** o aşamada gelir. Bir bölüm **ancak `GET /api/yetenekler`
içindeki anahtarı varsa** kullanılır; yoksa uç 404 verir ve özellik gizlenir. **[Bn]** bölümlerde ad, yol ve alanlar sabittir;
uygulanırken yalnız **eklenebilir**.

## 1. Uyumluluk kuralları

- Yalnız ekleme: alan/uç silinmez, yeniden adlandırılmaz, türü değişmez. İstemci bilmediği alanı yok sayar. Kullanıcının 2026-12-04 tarihli animasyon kararı bu kurala §4.24’te belirtilen istisnayı getirir.
- **Kapalı kümeler** (yeni değer eklenmez): `kayit.asama`, `kayit.durum`, adım adları ve durumları, `kesif.durum`, `olay.tur`,
  iddia durumu. **Açık kümeler** (istemci bilinmeyen değeri "bilinmiyor" saymalı): v3'teki diğer bütün sıralı metinler.
- Yeni liste yanıtları hep nesnedir (`{ "ogeler": [...] }`). Zamanlar ISO 8601 UTC, süreler sn (`_sn`) ya da ms (`_ms`), boyutlar bayt.
- Ölçülemeyen değer `null`dur; uydurma puan/tahmin dönmez.
- Metin alanları güvenilmez ajan/kaynak metni olabilir: düz metin gösterilir, yorumlanmaz.

## 2. Ortak kurallar [VAR]

| Kural | Ayrıntı |
|---|---|
| Oturum | `POST /api/oturum` dışında her `/api/*` (GET dahil) `arayuz_oturum` çerezi ister; yoksa 403 |
| POST | `X-Arayuz: 1` (yoksa 403). Gövdeli uçlarda `Content-Type: application/json`, gövde ≤ 64 KB (413); bilinmeyen alan 400. Gövdesiz uçlar (§3'te "gövde yok") gövdeyi okumaz |
| Yöntem | Yalnız GET ve POST (v3'ün hepsi). Çerezli HEAD `/api/*` 405; öbür yöntemler 404 (`X-Arayuz` yoksa 403) |
| Köken | `Host` `127.0.0.1:<port>`/`localhost:<port>`; `Origin` varsa aynı; `Sec-Fetch-Site` yalnız `same-origin`/`none` |
| Kilit | Bütünlük kilidi varken `POST /api/oturum` dışındaki POST'lar 423; GET'ler sürer. Kalıcı işaret, varsayılan EEL kurulumunda `kanallar/easter-egg-lab/isler/.arayuz.kilitli` yolundadır |
| Hata gövdesi | `{ "hata": "<Türkçe ileti>" }`; yalnız §4 uçları ayrıca `"kod"` verebilir (açık küme, §6; [VAR] uçları vermez). Örnek `hata.json` |
| Kodlar | 400 geçersiz girdi · 403 oturum/köken · 404 yok · 405 · 409 çakışma · 413 · 416 aralık · 422 kural gereği reddedildi · 423 kilitli · 429 çok akış (20) · 500 · 507 disk < 2 GB (`konu`, `metin-onayla`, `surdur`) |
| Ad biçimi | iş adı, keşif kimliği, v3 kimlikleri `^[a-z0-9][a-z0-9-]{0,63}$`; paket kimliği `yyyy-aa-gg-<ad>` |
| Sıra | Tek yazma sırası. Ajan/render sürerken POST ile verilen kayıt bellekte tutulur, yanıt ve GET güncel hâli döner; diske sırası gelince yazılır |
| 202 | İstek kabul edildi ve sıraya girdi; sonuç SSE ile ya da GET ile izlenir |

**İnsan kapıları.** Konu onayı yalnız `POST /api/kesif/:kimlik/konu`, metin onayı yalnız `POST /api/is/:ad/metin-onayla`. Kuyruk,
varyant, kısayol ya da toplu işlem bunları geçemez. Ücretli çağrı doğuran her v3 ucu `"ucretli_onay": true` ister (yoksa 422,
`kod: "ucretli_onay_gerekli"`); istemci bunu yalnız açık tıklamada ve ücreti söyledikten sonra gönderir.

## 3. Bugünkü uçlar [VAR]

| Uç | İstek | Yanıt |
|---|---|---|
| `POST /api/oturum` | `{belirtec}` | 200 `{oturum:true}` + `Set-Cookie`; geçersiz/kullanılmış 403 |
| `GET /api/durum` | | `{kanal, kesifler, isler, sira:{calisan, calisanlar, bekleyenler}, disk_bos_gb, kilitli, kilit_nedeni}` → `durum.json` |
| `GET /api/turler` | | çıplak dizi `[{anahtar, ad, aciklama, uretilebilir}]` → `turler.json` |
| `POST /api/kesif` | `{oyun_adi}` | 202 keşif kaydı |
| `GET /api/kesif/:kimlik` | | keşif kaydı → `kesif.json` |
| `POST /api/kesif/:kimlik/oyun` | `{ad}` | 200 keşif kaydı (belirsiz oyun seçimi) |
| `POST /api/kesif/:kimlik/tur` | `{anahtar}` | 200 keşif kaydı |
| `POST /api/kesif/:kimlik/konu` | `{aday}` | 202 iş kaydı — **insan kapısı 1** |
| `POST /api/kesif/:kimlik/iptal` | gövde yok | 200 `{iptal:true}`; süren yoksa 409 |
| `GET /api/is/:ad` | | `{kayit, taslak, taslak_okunamadi?, onayli_metin, kontrol_raporu, ekran_yazilari, yayin}` → `is.json`. `taslak` = `{cikti, sha}` ya da `null` |
| `POST /api/is/:ad/metin-duzelt` | `{not}` (1–500) | 200 iş kaydı |
| `POST /api/is/:ad/metin-onayla` | `{metin (1–3000), taslak_sha (64 hex), uyarilari_kabul?}` | 202 iş kaydı — **insan kapısı 2**, ücretli ses + render başlatır. 422: ilk cümlede oyun adı yok ya da > 190 kelime (ileti ne yapılacağını söyler; metin korunur, yeniden gönderilebilir) |
| `POST /api/is/:ad/durdur` | gövde yok | 200 iş kaydı; süren/bekleyen yoksa 409 |
| `POST /api/is/:ad/surdur` | isteğe bağlı `{ucretli_onay?, metin_sha256?}` | 200 iş kaydı. `hata`, `durduruldu`, `yarida` ve hazırlıkta `goruntu_yetersiz` (topla'dan yeniden) için geçerli. Diğer durumlar 409. `metin_onayi` aşamasında `bekliyor`a döner. Üretimde `seslendir` bitmediyse `ucretli_onay: true` ve güncel `onayli_metin_sha` gerekir. Eksik onay veya özet 422 `ucretli_onay_gerekli`, farklı özet 409 `metin_degisti`. |
| `GET /api/is/:ad/medya/:anahtar` | `Range` | `video`, `paylas` (iş bittiyse), `kareler`, `kanca` → mp4/jpeg, 200/206/416 |
| `GET /api/paketler` | | `{paketler:[{kimlik, ad, tarih}]}` (uygulamanın işi olmayan paketler) → `paketler.json` |
| `GET /api/paket/:kimlik` | | `{kimlik, ad, tarih, dizin, yayin, kontrol_raporu, medya}` → `paket.json` |
| `GET /api/paket/:kimlik/medya/:anahtar` | `Range` | iş medyasıyla aynı |
| `GET /api/ajan/modeller` | | `{modeller, genel, asamalar, asama_adlari, gecerli}` → `ajan-modeller.json` |
| `POST /api/ajan/modeller` | `{genel?, asamalar?}` | 200 aynı gövde |
| `GET /api/kesif/:kimlik/olaylar`, `GET /api/is/:ad/olaylar` | `Last-Event-ID` ya da `?sonra=N` (başlık kazanır) | SSE |

**SSE.** `id: <sira>` · `event: olay` · `data: {sira, zaman, tur, adim?, ileti}` (`olay.json`); 15 sn'de bir `: kalp atışı` yorumu.
`tur`: `adim | ajan | motor | durum | kapi | hata`. v3 yeni SSE olay adı ya da `tur` eklemez; yalnız aşağıda yazılan isteğe bağlı alanları.

## 4. v3 uçları

### 4.1 Yetenekler — [B1], her zaman var
`GET /api/yetenekler` → `{surum: 3, ozellikler: string[]}` → `yetenekler.json`. Liste o an gerçekten çalışan özelliklerdir; sırası anlamsızdır.

| Anahtar | Bölüm | Aşama |
|---|---|---|
| `onceki_videolar`, `ajan_modelleri` | §3 | var |
| `asama_sureleri` | 4.2 | B1 |
| `kontrol_yapisal` | 4.3 | B1 |
| `cekimler` | 4.4 | B1 |
| `bakim` | 4.13 | B1 (özet); temizleme B2 (`bakim_temizle`) |
| `taslak_onizleme` | 4.5 | B2 |
| `stil_hazir`, `marka_seti` | 4.6 | B3 |
| `muzik_kitapligi`, `muzik_degistir` | 4.7 | B3 |
| `cekim_onerileri` | 4.4 | B3 |
| `galeri` | 4.8 | B4 |
| `todolar` | 4.9 | B4 |
| `kuyruk` | 4.10 | B4 |
| `varyantlar` | 4.11 | B4 |
| `cekim_yeniden` | 4.4 | B4 |
| `yayin_paketi`, `ozgunluk`, `kanit_defteri` | 4.12 | B4 |
| `is_sil`, `is_yeniden_adlandir`, `paket_sil` | 4.14 | B5 |
| `oncelik` | 4.15 | B6 |
| `paralel_uretim` | 4.16 | B7 |
| `ayni_konu_coklu` | 4.17 | B7 |
| `yukleme_kaydi` | 4.18 | B8 |
| `canli_surec` | 4.19 | B9 |
| `yayin_varyasyonlari` | 4.20 | B9 |
| `uygulamadan_yukle` | 4.21 | B10 |
| `oyun_kucuk_resmi` | 4.22 | B9 |
| `kanallar` | 4.23 | B11 |
| `animasyon_hatti` | 4.24 | B11 |

### 4.2 Aşama süreleri — `asama_sureleri`
`GET /api/is/:ad/sureler` → `is-sureler.json`
`{adimlar: [{adim, deneme, baslangic, bitis, sure_ms, sonuc}], toplam_ms, tahmin: [{adim, ortanca_ms, ornek}]}`.
`sonuc`: `bitti | hata | iptal | suruyor` (açık küme); sürerken `bitis` ve `sure_ms` `null`. (`tekrar`: adım yeniden kurgu için bırakıldı; `yarida`: sunucu kapandı.) `deneme` adım başına 1'den artar
(kurgu turları, yeniden deneme). `toplam_ms` bitmiş kayıtların toplamıdır (insan beklemesi dahil değil). `tahmin`: bu bilgisayardaki
diğer işlerin **bitmiş** aynı adımlarının ortancası; `ornek` kaç ölçüm; hiç ölçüm yoksa adım listede yoktur. Eski işte diziler boştur.
`taslaktan`: kurgu ajan koşmadan diskteki taslaktan kuruldu (tahmine girmez). Kayıt son 200 denemeyle sınırlıdır; aşılınca `deneme` kalanlardan sayılır.
SSE: bir adımın sonunu bildiren `adim`, `hata` ya da `durum` olayı isteğe bağlı `adim` ve `sure_ms` taşır.

### 4.3 Kontrol raporu — `kontrol_yapisal`
`GET /api/is/:ad/kontrol`, `GET /api/paket/:kimlik/kontrol` → `kontrol.json`
`{var, video, gecti, maddeler: [{madde, sonuc, ayrinti}], liste: [{no, soru, cevap}], dusen: [], uyari: []}`.
`sonuc` `KONTROL.md` hücresidir: `EVET | HAYIR | UYARI | BİLGİ | — | ?` (açık küme). `gecti` = tabloda hiç `HAYIR` yok. `dusen`/`uyari` madde adlarıdır.
Rapor yoksa 200 `{var:false, video:null, gecti:null, maddeler:[], liste:[], dusen:[], uyari:[]}`; biçim çözülemezse de `var:false`.

### 4.4 Çekimler — `cekimler` (salt okunur), `cekim_onerileri`, `cekim_yeniden`
`GET /api/is/:ad/cekimler` → `cekimler.json`
`{var, sha, sure_sn, kaynaklar_var, kaynaklar: [{harf, kanal, etiket, url}], cekimler: [{sira, bas, son, kaynak, kt, hiz, altyazi, katmanlar, kadraj, oneriler}]}`.
Yalnız sunucunun dondurduğu tablo sha'sı tutuyorsa `var:true`; yoksa `var:false`, `sha`/`sure_sn` null, `kaynaklar_var` false, diziler boş. `katmanlar`: görülen katman adları (`panel, pin, ok, isaret, kart, bulanik`; açık küme).
`kaynaklar_var`: ham video hâlâ diskte mi (iş bitince silinir; yeniden render buna bağlıdır). `oneriler` (`cekim_onerileri` yoksa boş):
`[{tur, aciklama, deger}]`, yalnız öneri, hiçbir şeyi kendiliğinden değiştirmez.
`POST /api/is/:ad/cekim/:sira/yeniden` `{not}` (0–500) → 202 `is-kaydi`: yalnız o çekimin tarifi ajana yeniden yazdırılır, kalanlar aynen; sonuç
kontrolden geçmezse eski video kalır. Bitmemiş iş 409; kaynak yoksa 409 `kod:"kaynak_yok"`. Ajan aboneliği harcar, ücretli ses çağırmaz.

### 4.5 Taslak önizleme — `taslak_onizleme`
`POST /api/is/:ad/taslak` gövde `{}` → 202 iş kaydı. Dondurulmuş tablodan düşük çözünürlüklü hızlı render; **teslim dosyası değildir**.
`GET /api/is/:ad/taslak` → `taslak.json` `{durum, cekimler_sha, uretim, sure_ms, genislik, yukseklik}`; `durum`: `yok | hazirlaniyor | hazir | eski | hata`
(`eski`: tablo değişmiş). Video: `GET /api/is/:ad/medya/taslak`. Tablo ya da kaynak yoksa 409 (`tablo_yok`, `kaynak_yok`). Durum `hata` iken isteğe bağlı `hata: string`. Aynı iş için taslak sürerken POST 409 `kullanimda`; kurcalanmış iş 422. Taslak sürerken `POST /api/is/:ad/durdur` (iş koşusu yoksa) taslağı iptal eder. Taslak iş kaydını değiştirmez; `sira.calisan` `taslak:<ad>` olabilir.

### 4.6 Stil ve marka seti — `stil_hazir`, `marka_seti`
`GET /api/stiller` → `stiller.json` `{ogeler: [{kimlik, ad, aciklama, hazir, varsayilan, renkler, altyazi}]}`. `hazir:true` pakete gelen, silinemez.
`GET /api/marka` / `POST /api/marka` → `marka.json` `{stil, vurgu, acilis, not}` (gövdede her alan isteğe bağlı; `vurgu` `#RRGGBB`).
`POST /api/is/:ad/stil` `{stil}` → 200 iş kaydı. Yalnız `uretim` öncesi ve sıradaki/duran işte; sonraki render'da geçerli, bitmiş videoyu değiştirmez (409 `kod:"is_bitti"`).
İş için seçili stil `GET /api/is/:ad` gövdesinde isteğe bağlı `stil: string` alanıdır.
Ayrıntı (B3): `renkler` taban renkler ⊕ hazırın değişiklikleri, hepsi `#RRGGBB` (bugün `vurgu, beyaz, gri, kirmizi, siyah, panel_zemin`; açık küme). `altyazi` = `{boyut: int px, buyuk_harf: bool, agirlik: "Black"|"ExtraBold"|"Bold"|"SemiBold", etkin_renk: string}` (açık küme). `marka.acilis`: kurgu açılış kalıbı kimliği (`soguk-acilis | yakinlasma | soru-karti`) ya da null (sunucu seçer). `POST /api/marka`: biçim hatası 400, bilinmeyen `stil`/`acilis` 422. `POST /api/is/:ad/stil` `{stil: string|null}`: 409 `is_bitti` iş bittiyse ya da çekim tablosu dondurulduysa (`adimlar.kurgu === "bitti"`); bilinmeyen stil 422.

### 4.7 Müzik — `muzik_kitapligi`, `muzik_degistir`
`GET /api/muzik` → `muzik.json` `{gelen_dizin, ogeler: [{kimlik, ad, sanatci, sure_sn, lisans: {tur, kaynak, not}, bpm, kullanim, eklendi}], gelen: [{dosya, boyut}]}`.
İndirme yok: kullanıcı dosyayı `gelen_dizin`e koyar (uygulama da kopyalayabilir; alt dizin ve bağ yok sayılır, wav/mp3/m4a/aiff/flac ≤ 100 MB).
`POST /api/muzik/al` `{dosya, ad, sanatci, lisans: {tur, kaynak, not}}` → 200 aynı gövde. `lisans.tur` ve `lisans.kaynak` boş olamaz (422).
`POST /api/muzik/:kimlik/sil` gövde `{}` → 200 aynı gövde; kullanımdaysa 409. Dinleme: `GET /api/muzik/:kimlik/medya` (Range).
`POST /api/is/:ad/muzik` `{muzik: kimlik | null, db?, ofset?}` → 202 iş kaydı (`null` = geçici yatak). Bitmiş işte yalnız ses yeniden karılır (görüntü aynen), kontrol yeniden çalışır;
geçmezse eski video kalır. İş için seçili müzik `GET /api/is/:ad` içinde isteğe bağlı `muzik: {kimlik, ad, gecici}`.
Ayrıntı (B3): `muzik_degistir` (bitmiş işte yeniden karma) henüz YOK; bu turda `POST /api/is/:ad/muzik` yalnız render öncesi: `asama === "bitti"` ya da `adimlar.kur === "bitti"` → 409 `is_bitti`. `db` -30..-6 dB (verilmezse ajan/varsayılan), `ofset` 0..600 sn (verilmezse 0); ücretli çağrı yok (`ucretli_onay` gerekmez). Müzik adımı bitmiş ama render başlamamışsa yan koşu (olaylar `tur: "motor"`). Bilinmeyen kimlik ya da `tur: "sfx"` 422. `ogeler[]` ek olarak `tur: "muzik"|"sfx"` taşır. `al`: geçersiz girdi 422, `dosya` biçimi 400; `sil`: kullanımda 409 `kullanimda`, kimlik `^m-[a-z0-9]{10}$` değilse 400. Medya `audio/wav`.

### 4.8 Galeri — `galeri`
`GET /api/galeri?q=&oyun=&tur=&sirala=&adet=&imlec=` → `galeri.json`
`{ogeler: [{sahip, kimlik, ad, baslik, oyun, tur, tarih, sure_sn, kapak, medya, kontrol, olcum, muzik_gecici, basliklar}], toplam, sonraki, oyunlar, turler}`.
`sahip`: `is | paket`; `kimlik` iş adı ya da paket kimliği. `sirala`: `yeni` (varsayılan) `| eski | ad | sure`; `adet` 1–100 (varsayılan 50); `sonraki` sonraki
sayfanın `imlec`i ya da `null`. `kapak` göreli adres ya da `null`; `medya` adres tabanı (`/api/is/<ad>/medya`). `q` başlık, oyun, konu, kanal ve metinde arar
(Türkçe/aksan duyarsız). `kontrol`: `{gecti, dusen, uyari}` sayıları ya da `null`. `olcum`: `{boyut, lufs, tepe_dbtp, cekim_sayisi, kaynak_sayisi, en_uzun_cekim_sn}` her biri `null` olabilir.
Yeni medya anahtarı: `kapak` (jpeg), iş ve pakette.

### 4.9 Yapılacaklar — `todolar`
`GET /api/todolar` → `todolar.json` `{ogeler: [{kimlik, metin, bitti, is, sira, olusturma, guncelleme}], oneriler: [{tur, metin, is}]}`.
`oneriler` sunucunun türettiği salt okunur işlerdir (onay bekleyen metin, izin istenmemiş kanal, geçici müzik); `tur` açık küme.
`POST /api/todolar` `{metin (1–500), is?}` · `POST /api/todolar/:kimlik` `{metin?, bitti?, sira?}` · `POST /api/todolar/:kimlik/sil` gövde `{}`.
Üçü de 200 ve listenin tamamı. En çok 500 öğe (409 `kod:"sinir"`).

### 4.10 Kuyruk — `kuyruk`
`GET /api/kuyruk` → `kuyruk.json` `{calisan, calisanlar, bekleyenler: [{etiket, kanal, tur, ad, baslik, sira, serit, asama, tahmin_ms}]}`. `calisanlar` aynı biçimde satırlar, `calisan` ilk satır ya da `null`.
`tur`: `is | kesif`. `POST /api/kuyruk/sirala` `{etiketler: string[]}` (bekleyenlerin tam kümesi; değiştiyse 409) → 200 aynı gövde.
Çıkarma: bugünkü `/durdur` ve `/iptal`. Kuyruk yalnız insan tıklamasıyla girmiş işleri taşır; kendisi konu ya da metin onaylamaz.

### 4.11 Kanca varyantları — `varyantlar`
`GET /api/is/:ad/varyantlar` → `varyantlar.json` `{ogeler: [{kimlik, kanca, durum, sure_sn, kontrol, hata, medya, olusturma}], adaylar: [{sira, kanca, gecerli, neden}], ucret: {saglayici, karakter}, kaynaklar_var}`.
`durum`: `sirada | calisiyor | bitti | hata` (açık küme). Adaylar metin taslağındaki kancalardır; `ucret.karakter` bir varyantta seslendirilecek karakter sayısıdır (tutar uydurulmaz).
`POST /api/is/:ad/varyant` `{kanca, ucretli_onay: true}` → 202 aynı gövde. `kanca` kullanıcının gördüğü/düzenlediği tam metindir (bu tıklama onun onayıdır). Yalnız bitmiş iş; en çok 3 varyant (409).
Video: `GET /api/is/:ad/varyant/:kimlik/medya/video`.

### 4.12 Yayın paketi, özgünlük, kanıt — `yayin_paketi`, `ozgunluk`, `kanit_defteri`
`GET /api/is/:ad/yayin` → `yayin.json` `{basliklar, aciklama, sabit_yorum, hashtag, altyazi_srt, kapak_adaylari: [{zaman, medya, netlik}], izinler: [{kanal, url, durum, istek_tarihi, cevap}]}`. `netlik` ölçümdür (Laplace değişintisi).
`GET /api/is/:ad/ozgunluk` → `ozgunluk.json` `{karsilastirilan, olcumler: [{ad, deger, birim, aciklama}], benzerler: [{is, baslik, ortak: string[]}]}`. Toplam puan yoktur.
`GET /api/is/:ad/kanit` → `kanit.json` `{iddialar: [{iddia, durum, kaynak, zaman, url, cumleler: number[]}], cumleler: string[]}`. `cumleler` dizinleri onaylı metnin (yoksa taslağın) cümle sırasıdır; eşleşme yoksa boş.

### 4.13 Bakım — `bakim`, `bakim_temizle`
`GET /api/bakim` → `bakim.json` `{disk_bos, toplam, eksik?, kalemler: [{anahtar, ad, boyut, adet, silinebilir, aciklama}], isler: [{ad, boyut, kaynak_boyut, durum}]}` (bayt).
`anahtar`: `kaynaklar, ara, onbellek, paketler, isler` (açık küme). `kaynaklar` ve `ara`, `isler`in alt kümesidir; `ara` render ara dosyalarıdır. `eksik:true` yalnız sayım sınırı aşıldıysa vardır; `disk_bos` ölçülemezse `null`. `toplam` iki kez saymaz (`isler + onbellek + paketler`).
`POST /api/bakim/temizle` `{anahtarlar: string[]}` → 202 `{kabul: true}`. Yalnız `silinebilir:true` kalemler; paketler, onaylar, sesler ve süren/sürdürülebilir işin kaynakları silinmez.

### 4.14 İş silme, yeniden adlandırma, paket silme — `is_sil`, `is_yeniden_adlandir`, `paket_sil` [B5]

**Yeniden adlandırma (`is_yeniden_adlandir`).** `POST /api/is/:ad/ad` `{baslik}` → 200 `{ad, baslik}` → `is-ad.json`. Yalnız `is.json > baslik` değişir; klasör, iş adı (`ad`), paket kimliği, rotalar ve medya yolları aynı kalır. `baslik` baştan/sondan kırpılır, kırpılmış hâli 1–120 karakter, satır sonu ve denetim karakteri içermez (yoksa 400). Ücretsiz; insan kapısı değildir; iş sürerken de yapılabilir (kayıt bellekte tutulur, §2 "Sıra"). Paket dizinindeki dosyalar (YAYIN.md vb.) değişmez.

**Silme önizlemesi.** `GET /api/is/:ad/silme-onizleme` → `silme-onizleme.json`
`{ad, baslik, ogeler: [{yol, tur: "dizin"|"dosya", boyut}], toplam_bayt, paket_var, uyari: string[]}`.
`yol` proje köküne göre göreli yoldur (ör. `kanallar/easter-egg-lab/isler/<ad>`, `kanallar/easter-egg-lab/inceleme/<tarih>-<ad>`); `boyut` bayt (dizinlerde içerik toplamı; ölçülemezse `null`, `toplam_bayt` o zaman ölçülenlerin toplamıdır; yapılacaklar ve kuyruk girdileri dosya değil kayıt olarak silinir ve listede yer almaz). Önizleme hiçbir şeyi değiştirmez ve yalnız o an silinecekleri listeler. Silinenler: iş dizini, inceleme paketi ve paketin kanca varyantları, işin render ve medya önbellekleri, galeri ve özgünlük kayıtları, işe bağlı yapılacaklar ve kuyruk girdileri. Silinmeyenler: keşif kaydı, müzik kitaplığı, YouTube'a yüklenmiş videolar. `uyari` her zaman `"YouTube'a yüklenmiş videolar silinmez; yalnız bu bilgisayardaki kopyalar silinir"` metnini içerir; diğer uyarılar açık metindir (ör. keşif kaydının kaldığı, bitmiş işin konusunun taramada yeniden çıkmayacağı).

**İş silme (`is_sil`).** `POST /api/is/:ad/sil` `{onay}` → 200 `{silindi: true, ad}` → `is-sil.json`. `onay` iş adının (`ad`, başlık değil) birebir aynısı olmalı; değilse 400 `kod: "onay_tutmadi"`. Geri alınamaz; çöp kutusu yoktur.
- İş çalışıyorsa 409 `kod: "calisiyor"`; sırada bekliyorsa 409 `kod: "sirada"` (önce durdurulmalı ya da kuyruktan çıkmalı).
- Yazma sırası başka bir koşuyu yürütüyorsa 409 `kod: "sira_mesgul"`; istemci "başka bir iş sürüyor, bitince yeniden deneyin" der. (Silme korunan köklere yazdığı için ajan koşusu sürerken yapılamaz; yanıtın dakikalarca beklememesi için sıraya girmez.)
- Bütünlük kilidi varken 423 (§2). Yoksa 404.
- Yarıda kalan silme (ör. kapanma) sunucu açılınca kendiliğinden tamamlanır; o arada iş `GET /api/durum` listesinde görünmez.

**Paket silme (`paket_sil`).** Uygulama kaydı olmayan önceki videolar (`GET /api/paketler`) için:
`GET /api/paket/:kimlik/silme-onizleme` → `paket-silme-onizleme.json` `{kimlik, ad, ogeler, toplam_bayt, uyari}` (alanlar iş önizlemesiyle aynı anlamda; `uyari` aynı YouTube metnini içerir).
`POST /api/paket/:kimlik/sil` `{onay}` → 200 `{silindi: true, kimlik}`; `onay` paket kimliğinin birebir aynısı olmalı (400 `onay_tutmadi`). Kimlik `GET /api/paketler` listesinde değilse 404; uygulamanın bir işine aitse 409 `kod: "is_paketi"` (iş silme kullanılır). Sıra/kilit kuralları iş silmeyle aynı.

### 4.15 Motor önceliği (sessiz kip) — `oncelik` [B6]
`GET /api/oncelik` → `oncelik.json` `{kip: "normal"|"sessiz", aciklama: string}`. `POST /api/oncelik` `{kip}` → 200 aynı gövde.
- `normal` (varsayılan): motor komutları (render, kontrol, kaynak analizi, döküm, ffmpeg) düşük öncelikle (`nice` 10) koşar; boşta makinede hız aynıdır, başka uygulama çalışırken onlara yer açar.
- `sessiz`: ek olarak macOS arka plan önceliği (verimli çekirdekler). Bilgisayar akıcı kalır ama üretim belirgin yavaşlar (ölçülen: render ~3,3 kat). `aciklama` bunu Türkçe tek cümleyle söyler; arayüz Ayarlar'da gösterir.
- Seçim kalıcıdır; değişiklik bir sonraki motor komutundan itibaren geçerlidir (süren komut etkilenmez). Ajan (Claude) çağrıları etkilenmez. Ücretsiz; insan kapısı değildir. Kilitliyken POST 423; geçersiz `kip` 400.

### 4.16 Paralel üretim — `paralel_uretim` [B7]
Aynı anda en çok **bir ajan (Claude) koşusu** ve **bir ağır motor komutu** (render, kontrol, kaynak analizi, döküm) çalışır; indirmeler (yt-dlp) ayrı bir şeritte sürer. Böylece bir iş ajanı beklerken öteki işin indirmesi ya da render'ı ilerler. İnsan kapıları aynen: her konu ve her metin ayrı onaylanır; ücretli ses yalnız metin onayından sonra.
- `GET /api/durum` → `sira` nesnesine eklenir: `calisanlar: [{etiket, serit: "ajan"|"motor"|"ag"}]` (açık küme `serit`). Eski `calisan` alanı kalır: çalışanlardan ilki ya da `null`.
- `GET /api/kuyruk` öğelerinde `sira` 0 artık birden çok öğede olabilir (çalışanlar); `serit` alanı eklenir.
- Bütünlük kapısı değişmez: ajan koşarken korunan köklere kimse yazmaz. Motor çıktıları o sırada kapı dışı bir hazırlık alanına yazılır ve ajan koşusu yokken kısa bir taşıma penceresinde işin dizinine taşınır. Bu iç ayrıntıdır; istemci yalnız ilerlemeyi görür.
- Açma/kapama: `GET/POST /api/uretim` → `paralel: boolean` (varsayılan `false`). Kapalıyken tek şerit. Aynı birimde değilse ya da klon yapılamazsa açık olsa da tek şerit.

### 4.17 Aynı konudan birden çok video — `ayni_konu_coklu` [B7]
Amaç: aynı konudan farklı açılarla en çok 3 video üretip **en iyisini seçmek** (hepsini yüklemek değil).
- Ayar: `GET /api/uretim` → `uretim.json` `{ayni_konu_en_cok: 1|2|3, paralel: boolean}` (`ayni_konu_en_cok` 1 = kapalı, varsayılan; `paralel` §4.16). `POST /api/uretim` iki alandan birini ya da ikisini alır (en az biri zorunlu; verilmeyen alan korunur) → 200 tam gövde; geçersiz ya da boş gövde 400; kilitli 423.
- Ek iş açma: yalnız `POST /api/kesif/:kimlik/konu` `{aday, ek: true}` (**insan kapısı 1**, her ek video ayrı tıklama). Ayar izin veriyorsa ve o adaydan açılmış iş sayısı sınırın altındaysa yeni iş açılır; adı `<ilk iş adı>-2` / `-3`. Değilse 409 `kod: "sinir"`. `ek` verilmezse bugünkü davranış (ikinci iş 409).
- Ek iş kaynakları ilk işten paylaşır (yeniden indirme/analiz yok). Metin ajanına önceki işlerin onaylı metinleri "tekrarlama" diye verilir ve farklı bir açı istenir; kurgu kalıbı, müzik ve ilk 3 sn farklı seçilir. Her metin ayrı `metin-onayla` ister (**insan kapısı 2**); ücretli ses onaydan sonra.
- İş kaydına eklenir: `kardes: {grup: string, sira: 1|2|3}` (grup = ilk işin adı; ilk işte de bulunur, yalnız ikinci iş açılınca).
- Karşılaştırma: `GET /api/konu/:grup/karsilastir` → `karsilastir.json` `{grup, isler: [{ad, baslik, asama, durum, kanca, sure, kontrol: {dusen, uyari}, ozgunluk: [{ad, deger, birim}], kaynak_ortusme: number|null}]}`. `kontrol` kontrol raporu yoksa `null` (henüz kontrol edilmemiş iş temiz görünmez). `kaynak_ortusme` = bu işin kullandığı kaynak aralıklarının öteki işlerle ortak payı (0–1; ölçülemezse null). Toplam puan yoktur; seçimi kullanıcı yapar.
- Ön kapı: iki iş arasında kaynak aralığı örtüşmesi %50'yi aşarsa kurgu reddedilir (ajan düzeltir).
- YouTube "tekrarlı içerik" riski nedeniyle arayüz karşılaştırma ekranında "yalnız birini yükleyin" uyarısı gösterir.

### 4.18 Yükleme kaydı ve kaynakların kendiliğinden temizliği — `yukleme_kaydi` [B8]
**Kayıt nereden gelir.** YouTube'a Gizli yükleme uygulamanın dışında, yükleme becerisiyle (`.agents/skills/youtube-short-yukle`) yapılır. Beceri, yüklemeyi Studio'da doğruladıktan sonra tek bir JSON satırını **yükleme kaydına** ekler: `{"paket": "<yyyy-aa-gg-ad>", "video_id": "<11 karakter>", "url": "https://youtu.be/<id>", "gorunurluk": "gizli", "kanal": "<@etiket>", "zaman": "<ISO 8601>"}`. Kayıt dosyasının yolu tek yerdedir: `ayar.json > yukleme.kayit` (varsayılan `~/Library/Application Support/shorts-studyo/yuklemeler.jsonl`; bütünlük kapısının dışında, çünkü beceri uygulama açıkken de yazabilir). Sunucu bu dosyayı yalnız okur; bozuk satır atlanır; aynı paket için son satır geçerlidir.
Animasyon bölümlerinin yükleme kaydında `paket` anahtarı `bolum:<kanal>:<bolum>` biçimindedir.

**Görünür alanlar.** `GET /api/is/:ad` ve `GET /api/paket/:kimlik` gövdesine `yukleme: {video_id, url, gorunurluk, kanal, zaman} | null` eklenir. `GET /api/bakim` `isler[]` öğelerine `yuklendi: boolean` eklenir.
**Kendiliğinden temizlik.** Kaydı olan, bitmiş (`asama: "bitti"`), çalışmayan ve sırada olmayan işin kaynak videoları ve render ara dosyaları sunucu açılışında ve her iş bitiminde sıra boşken silinir (bakım temizliğiyle aynı güvenlik kuralları). Video, paket, onaylar, sesler ve iş kaydı silinmez. Kaynak silinince tek çekim yeniden üretme ve varyant yapılamaz (`kaynaklar_var: false`, 409 `kaynak_yok`). Ayar: `ayar.json > yukleme.kaynaklari_temizle` (varsayılan `true`).

### 4.19 Canlı süreç verisi — `canli_surec` [B9]
SSE olay adı ve `tur` kümesi değişmez (§3); olaya yalnız isteğe bağlı alanlar eklenir.
- **Keşif kaydı** (`GET /api/kesif/:kimlik`): `kesif_asamasi: "tarama"|"dogrulama"|"siralama"|null` (açık küme; o an süren alt aşama), `tarama_baslangici: ISO|null`, `hata_asamasi: string|null` (hata hangi alt aşamada çıktı), `kalan_sure_tahmini_ms: number|null` (geçmiş taramaların ortancasından; yoksa null, uydurulmaz).
- **Olay** (`olay.json`): isteğe bağlı `ilerleme: {yuzde: 0–100|null, kalan_sure_tahmini_ms: number|null}` (motorun bildirdiği ya da aşama sürelerinden; bilinmiyorsa null) ve isteğe bağlı `ek` nesnesi; `ek.cesit` açık küme:
  - `bulunan_video`: `{cesit, id, baslik, kanal, url, kucuk_resim_url}` (keşif taramasında bulunan her aday video; `kucuk_resim_url` YouTube'un `i.ytimg.com` adresi; istemci doğrudan yükler).
  - `kesif_asamasi`: `{cesit, asama}` (alt aşama değişince).
  - `son_kare`: `{cesit, medya_anahtari, uretim_zamani}` (render sürerken en çok 2 sn'de bir; `GET /api/is/:ad/medya/<medya_anahtari>` ile JPEG, 540 px; son kare yalnız son hâli tutulur).
  - `ses_zarfi`: `{cesit, ornek_araligi_ms, tepe_degerleri: number[]}` (seslendirme bitince bir kez; 0–1 arası tepe değerleri, en çok 600 öğe).
- Olay hızı: `son_kare` ve `ilerleme` iş başına saniyede en çok 1; olay günlüğü dosyasına yazılmaz (yalnız canlı akış), böylece günlük şişmez.

### 4.20 Başlık, açıklama ve hashtag varyasyonları — `yayin_varyasyonlari` [B9]
`GET /api/is/:ad/yayin` gövdesine (§4.12) eklenir: `varyasyonlar: {basliklar: string[] (3–5), aciklamalar: string[] (2–3), hashtag: [{etiket, neden, kaynak: "konu"|"guncel"}]}` ve `secim: {baslik, aciklama, hashtag: string[], kapak: number}`.
- `POST /api/is/:ad/yayin/secim` `{baslik?, aciklama?, hashtag?, kapak?}` → 200 `secim`. Başlık ≤ 100, açıklama ≤ 5000 karakter, hashtag en çok 15 (her biri `#` + harf/rakam, ≤ 40); paket `YAYIN.md`'si güncellenir. Ücretsiz.
- `POST /api/is/:ad/yayin/oner` `{}` → 202: yayın ajanı (abonelik; ücretli ses yok) varyasyonları yeniden üretir. `guncel` hashtag'ler YouTube aramasında konuya uygun son 30 günün sık geçen etiketlerinden derlenir (kaynak gösterilir); tutmazsa yalnız `konu` etiketleri döner. Kanala özgü sabit etiketler kanal ayarından okunur (sabit kod yok).

### 4.21 Uygulamadan Gizli yükleme (YouTube Data API) — `uygulamadan_yukle` [B10]
Kullanıcı kararı (2 Ara): yükleme YouTube'un resmî Data API v3'üyle yapılır. Tarayıcı ya da Studio otomasyonu kullanılmaz. Yükleme becerisi (`.agents/skills/youtube-short-yukle`) uygulama dışı yedek yol olarak kalır.

**Kurallar**
- `status.privacyStatus` sabit `"private"`. Herkese açık ya da listelenmemiş yükleme, planlı yayın (`publishAt`), görünürlük değiştirme, yorum ve paylaşım YOKTUR. Bu yollar uçta da istemcide de bulunmaz.
- Yükleme yalnız kullanıcının açık tıklamasıyla başlar (`onay: <iş adı>`); kuyruk, toplu işlem ya da kısayol bunu başlatamaz.
- Yalnız bitmiş, kontrolden geçmiş (`dusen: 0`) ve paketli iş yüklenebilir. Video dosyası paketteki teslim videosudur; başlık, açıklama ve etiketler §4.20 `secim`'den alınır.
- Başarıda §4.18 yükleme kaydı sunucu tarafından yazılır (`gorunurluk: "gizli"`, `kanal`: yüklenen kanalın @etiketi). Aynı iş ikinci kez yüklenmek istenirse 409 `zaten_yuklendi`; kullanıcı yeniden yüklemek isterse `yeniden: true` ile, yine açık onayla.
- Kimlik bilgisi: OAuth 2.0 "Masaüstü uygulaması" istemcisi; yalnız `https://www.googleapis.com/auth/youtube.upload` kapsamı (ve kanal adını okumak için `youtube.readonly`). İstemci kimliği ve sırrı ile yenileme jetonu, erişim listesinde yalnız imzalı uygulama bulunan macOS Anahtar Zinciri kayıtlarında tutulur (`shorts-studyo.sir.youtube`). Sunucu bunları yalnız uygulamanın sır aracısından okur/yazar/siler. Depoya, `ayar.json`'a, günlüklere ve HTTP yanıtlarına hiçbir sır yazılmaz. Eski kayıtlar uygulamadaki **Sırları taşı** işlemiyle kopyalanır; sunucu eski kayda geri dönmez.
- Her bağlı YouTube kanalı için ayrı jeton saklanır (Anahtar Zinciri hesabı `kanal:<id>`). Varsa seçili Stüdyo kanalının `yayin.youtube_kanal_kimligi` eşlemesi kullanılır. Eşleme boşsa istekteki hesap veya tek bağlı hesap kullanılır. Eşlemeyle çelişen hesap isteği 400 döner.

**Sır aracısı (v1; yerel, HTTP değil).** `STUDYO_SIR_FD=4` ve fd 4 bir UNIX akış soketiyse sunucu onu açılışta bir kez alır. İstek ve yanıt birer UTF-8 JSON satırıdır (64 KiB/satır, 16 KiB/değer, ek kodlama yok). `v: 1` ve `kimlik` zorunludur; kapalı liste `youtube:istemci`, `youtube:kanal:<id>` (`[A-Za-z0-9_-]{1,64}`, oku/yaz/sil) ile `claude`, `cartesia` (yalnız oku). FIFO'da tek bekleyen istek vardır. 60 saniyede yalnız o istek düşer; geç yanıt atılır. Kopma veya bozuk çerçevede aracı kalıcı olarak kullanılamaz. Soket ve işaret çocuk süreçlere geçmez.

Claude jetonu gerçek ajan açılışında bir kez okunur. Açılış hataları şu iletileri kullanır:

- `Claude jetonu Anahtar Zinciri'nde yok (shorts-studyo.sir.claude); Shorts Stüdyo > Sırları taşı`
- `Claude jetonu Anahtar Zinciri'nde yok: sır aracısı yok; Shorts Stüdyo uygulamasından aç`
- `Claude jetonu Anahtar Zinciri'nde yok: erişilemedi (<kod>)` (yalnız sözleşme kodu).

Cartesia için önbellek anahtar istemez. Ücretli adım anahtarı aracıdan hemen önce alır; aracı yoksa açıkça verilen `CARTESIA_API_KEY` kullanılır. Açılışta aracı varken bağlantı koparsa ortam anahtarına düşülmez. Anahtar yoksa ücretli süreç başlatılmaz.

**Uçlar**
- `GET /api/youtube` → `youtube.json` `{istemci_var: boolean, kanallar: [{kanal_kimligi, baslik, etiket}], kota: {gunluk: number, yukleme_maliyeti: number, bugun_harcanan_tahmini: number}}`. Kota değerleri `ayar.json > youtube.kota` içindeki ayarlanabilir değerlerdir (başlangıç: günlük 10.000 birim, `videos.insert` 1.600 birim). Bunlar Google'ın yayımladığı varsayılanlardır, **doğrulanmadı**; güncel olmayabilir. Gerçek değerler Google Cloud Console > API'ler ve Hizmetler > YouTube Data API v3 > Kotalar'dadır. `bugun_harcanan_tahmini` sunucunun kendi saydığı tahmindir.
- `POST /api/youtube/istemci` `{istemci_json: string}` → 200 `{istemci_var: true}`. Gövde Google'dan indirilen istemci dosyasının içeriğidir (`installed.client_id`, `installed.client_secret`); başka biçim 400. Anahtar Zinciri'ne yazılır, dosya diske yazılmaz.
- `POST /api/youtube/bagla` `{}` → 200 `{yetki_url}`. Bekleyen bağlama varsa iptal edilir. Sunucu `127.0.0.1` üzerinde rastgele bir bağlantı noktasında tek kullanımlık dönüş dinleyicisi açar (PKCE + `state`; 5 dk zaman aşımı). İstemci `yetki_url`'yi kullanıcının tarayıcısında açar. Kullanıcı Google'da hesabı ve kanalı (marka hesabı dahil) seçip izin verince kanal `GET /api/youtube`'da görünür. Durum: `GET /api/youtube/bagla` → `{durum: "yok"|"bekliyor"|"bitti"|"hata", hata}`. İptal: `POST /api/youtube/bagla/iptal` `{}` → 200 `{durum: "yok"}` (bekleyen olmasa da); eski dinleyici kapanır, PKCE ve `state` atılır.
- `POST /api/youtube/kanal/:kanal_kimligi/kaldir` `{onay: <kanal_kimligi>}` → 200; jeton Anahtar Zinciri'nden silinir ve Google'da geri alınır (`revoke`).
- `POST /api/is/:ad/yukle` `{onay: <ad>, kanal_kimligi?: string, yeniden?: boolean}` → 202 (`onay` tutmazsa 400 `onay_tutmadi`). Yükleme yazma sırasının dışında, ağ şeridinde koşar. Dosya okunur, korunan köklere yazım yalnız bitince §4.18 kaydına (kapı dışında) yapılır.
- `GET /api/is/:ad/yukleme` → `{durum: "yok"|"sirada"|"yukleniyor"|"isleniyor"|"bitti"|"hata", yuzde: number|null, hata: {kod, ileti}|null, yukleme}`. `yukleme` §4.18 nesnesidir. `isleniyor`: dosya gönderildi, YouTube işliyor.

**Yükleme ayrıntıları**
- Devam ettirilebilir yükleme (`uploadType=resumable`). Ağ kesintisinde 3 kez üstel bekleme ile sürdürülür; sunucu kapanırsa yükleme `hata` olur ve kullanıcı yeniden başlatır (yarım yükleme YouTube'da video oluşturmaz).
- Gövde: `snippet {title, description, tags, categoryId: <kanal ayarı, Oyun = 20>, defaultLanguage, defaultAudioLanguage}`, `status {privacyStatus: "private", selfDeclaredMadeForKids: <kanal ayarı, varsayılan false>, embeddable: true}`. Kanala özgü değerler kanal ayarından okunur; kodda sabit yok.
- Kapak: `thumbnails.set` yalnız kanal doğrulanmışsa ve kullanıcı kapak seçmişse çağrılır (50 birim). Başarısızsa yükleme yine `bitti` olur ve uyarı döner.

**Hata kodları (açık küme, `hata.kod`)**
- `istemci_yok`: istemci dosyası girilmedi.
- `yetki_gerekli`: jeton yok, geri alınmış ya da süresi dolmuş (`invalid_grant`). Kullanıcı "Bağla"yı yeniden yapar.
- `kota_doldu`: `quotaExceeded`; Pasifik saatiyle gece yarısı sıfırlanır.
- `yukleme_siniri`: `uploadLimitExceeded`; kanalın günlük yükleme sınırı.
- `youtube_reddetti`: 400 / `invalidTitle` / `invalidDescription` / `invalidTags` (ileti YouTube'un iletisidir).
- `ag_hatasi`: yeniden denemeler tükendi.
- `sir_araci_yok` (503): Sır aracısı yok; Shorts Stüdyo uygulamasından aç. Aracıda anahtar zinciri erişim hatası veya zaman aşımı `anahtar_zinciri` (500) olur.
- `kayit_yazilamadi`: Video Gizli yüklendiğinde §4.18 kaydı yazılamazsa yükleme `bitti` durumunda kalır ve `hata` alanında video kimliğiyle birlikte uyarı döner. Aynı paket `yeniden: true` olmadan tekrar yüklenemez.
- `zaten_yuklendi`: 409, yalnız `yeniden: true` ile geçilir.

**Doğrulanmamış Google projesi**
2020 sonrası açılan, Google denetiminden geçmemiş API projelerinin yüklediği videolar YouTube tarafından "özel" kipte kilitlenir. Bu akış zaten yalnız Gizli yüklediği için bu bir engel değildir. Uygulama "Test" yayın durumundaysa yenileme jetonu 7 günde düşer (`yetki_gerekli`); kalıcı bağlantı için uygulamayı "Üretim" durumuna almak gerekir (denetim gerekmez, yalnız onay ekranı uyarısı görülür).

**Kullanıcının bir kerelik Google Cloud kurulumu**
1. console.cloud.google.com → yeni proje (ör. "Shorts Stüdyo").
2. "API'ler ve Hizmetler → Kitaplık" → **YouTube Data API v3** → Etkinleştir.
3. "OAuth izin ekranı": kullanıcı türü **Harici**; uygulama adı ve destek e-postası; kapsamlar: `youtube.upload`, `youtube.readonly`; test kullanıcısı olarak kendi Google hesabın. İstersen "Uygulamayı yayınla" ile Üretim durumuna al (jeton 7 günde düşmesin).
4. "Kimlik bilgileri → Kimlik bilgisi oluştur → OAuth istemci kimliği" → uygulama türü **Masaüstü uygulaması** → JSON'u indir.
5. Shorts Stüdyo → Ayarlar → YouTube → "İstemci dosyası seç" (JSON) → "Kanalı bağla" → tarayıcıda hesabı ve kanalı (Easter Egg Lab) seç, izin ver.
6. İndirilen JSON'u sil ya da güvenli bir yere kaldır (uygulama Anahtar Zinciri'ne kopyaladı).

### 4.22 Oyun küçük resmi — `oyun_kucuk_resmi` [B9]
`GET /api/oyun/:anahtar/kucuk-resim` → JPEG (400x225) ya da 404. Kaynak: oyunun resmî yayıncı/mağaza sayfasındaki tanıtım görseli (yerel önbelleğe bir kez indirilir; `kaynak.json`'da URL ve lisans notu tutulur; yalnız uygulama içinde gösterilir, videoya girmez). Görsel bulunamazsa 404 ve arayüz baş harf rozeti gösterir. `GET /api/turler` ve keşif kaydı oyun nesnesine `kucuk_resim: "/api/oyun/<anahtar>/kucuk-resim" | null` eklenir.
Anahtar, `kisa_ad` küçük harfe çevrilip `[a-z0-9]` dışındaki diziler `-` ile değiştirilerek ve uçtaki tireler kaldırılarak türetilir (`GTA 6` → `gta-6`) ve `^[a-z0-9][a-z0-9-]{0,63}$` desenine uyar.

### 4.23 Kanallar — `kanallar` [B11]
Tasarım: `docs/superpowers/specs/2026-11-30-cok-kanal-design.md`. Sunucu birden çok kanala üretim yapar; kanal adı, @kullanıcı adı, logo, dil ve yayın değerleri yalnız `kanallar/<kimlik>/kanal.json`'dan okunur (kodda sabit yok).

**`kanal.json` şeması (kesinleşen):**
`{kimlik, ad, kullanici_adi: string|null, platformlar: ("youtube-shorts"|"instagram-reels")[], dil, diller: string[], uretim_turu: "kesit"|"animasyon", marka: {logo: <kanal klasörüne göreli yol>|null, renkler: {<ad>: "#RRGGBB"}}, yayin: {youtube_kanal_kimligi: string|null, sabit_hashtag: string[], kategori: string, cocuklara_ozel: boolean}, kesit?: {kokler: {isler, inceleme, kuyruk, kesif, islenen}}, animasyon?: {motor, araclar, profil, akis?: "bid"|"pa", siniflar?: {<sinif>: {program_adi, acik}}}}`. Bilinmeyen alan korunur ama kullanılmaz. Geçersiz `kanal.json` o kanalı listeden düşürür (sunucu açılışı düşmez; uyarı).
- Easter Egg Lab, `kanallar/easter-egg-lab/kanal.json` üzerinden `kesit` üretir. `kesit.kokler` değerleri depoya görelidir (ör. `kanallar/easter-egg-lab/isler`). Sunucu açılışta eski konum verisini denetler. İlgili `MOTOR_*` geçersiz kılmaları kendi köklerini bu denetimin dışında tutar.
- Sabit hashtag, kategori ve çocuklara özel işareti `kanal.json > yayin`'dan, yayın dili `kanal.json > dil`'den okunur. `ayar.json` ortak motor ayarlarını ve YouTube kotasını taşır.

**Kanal seçimi (her istek).** İstemci `X-Kanal: <kimlik>` başlığı gönderir. Başlık yoksa `ayar.json > varsayilan_kanal`, bu değer geçerli bir kanala karşılık gelmiyorsa listedeki ilk `kesit` kanalı seçilir. Kimlik `^[a-z0-9][a-z0-9-]{0,63}$` desenine uymalıdır. Geçersiz ya da bilinmeyen kimlik 404 `kod: "kanal_yok"` döner. Ortak uçlar başlığı yok sayar. Bu uçlar `/api/oturum`, `/api/yetenekler`, `/api/kanallar`, `/api/oncelik`, `/api/uretim`, `/api/ajan/modeller`, `/api/muzik*` ve `/api/youtube` ile onun hesap yönetimi alt uçlarıdır.
- Kesit uçları seçili kanalın kökleriyle çalışır. Bunlar `durum`, `kesif*`, `is*`, `paket*`, `galeri`, `todolar`, `bakim`, `marka`, `stil` ve kesit hattının `turler`, `oyun`, `konu` uçlarıdır. Animasyon kanalı seçiliyken bu uçlar 409 `kod: "uretim_turu"` döner.
- Bu aşamada tek kesit kanalı çalışabilir. Açılış kökleriyle eşleşen kesit kanalları arasından önce varsayılan, sonra listedeki ilk eşleşme alınır. Diğer kesit kanalları 409 `kod: "kanal_desteklenmiyor"` döner. Kesit kökleri depoya göreli ve depo içinde olmalıdır.
- Yazma sırası ortaktır. `kuyruk` görünümünde seçili kanalın öğeleri yer alır ve her satır `kanal` taşır. Animasyon kanallarında kuyruk şimdilik boştur.

**Uçlar:**
- `GET /api/kanallar` → `kanallar.json` `{varsayilan, kanallar: [{kimlik, ad, kullanici_adi, platformlar, dil, diller, uretim_turu, akis: "bid"|"pa"|null, logo: "/api/kanal/<kimlik>/logo"|null, renkler}]}`. Kesit kanallarında `akis: null`. Akışı belirtilmeyen sınıflı animasyon kanalında `akis: "bid"`. Geçerli varsayılan bulunamazsa `varsayilan: null`.
- `GET /api/kanal/:kimlik/logo` → PNG/JPEG/SVG. Kimlik URL'den alınır. `kanal.json > marka.logo` her kanal için kendi klasörüne görelidir. Eksik, geçersiz veya bağlı dosya 404 döner.
- `GET /api/durum` gövdesine `kanal` (seçili kimlik).

### 4.24 Animasyon hattı — `animasyon_hatti` [B11]
Hat: `beyin/hatlar/animasyon.md` (bölüm klasörü, araçlar, çıkış kodları). Sunucu hattı bölüm klasörü üzerinden çağırır; kapı dosyalarını (`stil/secim.json`, `script/onay.json`) **yalnız sunucu, yalnız insan uçlarından** yazar. Bölüm kimliği `^[a-z0-9][a-z0-9-]{0,63}$`; kök `kanallar/<kanal>/bolumler/<bolum>/`.
**İnsan kapıları (animasyon):** (1) seri planı onayı, (2) **stil seçimi**, (3) **metin + Cartesia ücret onayı**. Hiçbiri otomatik ya da toplu geçilemez.

**Before It Drops akışı (`X-Kanal: before-it-drops`):**
- `GET /api/animasyon/siniflar` → `{siniflar: [{kimlik, ad, program_adi, acik}]}` (`kanal.json > animasyon.siniflar`). Kapalı sınıfta her uç 409 `kod: "sinif_kapali"`.
- `POST /api/animasyon/oner` `{sinif}` → 202: araştırma ajanı yaklaşan etkinlikleri, tarihleri ve kaynaklarıyla önerir. `GET /api/animasyon/oner` → `{sinif?, durum, oneriler: [{etkinlik, tarih, tarih_kesin: boolean, kaynaklar: [{url}], neden}], hata?: string, baslatildi_ms?: number}` (`durum: "bos"` iken `sinif` yok; `baslatildi_ms` sunucu saatiyle önerinin sıraya alındığı an, 4 Ara öncesi kayıtlarda yok; `POST` yanıtı da aynı biçimdedir) (iki bağımsız kaynakla doğrulanamayan tarih `tarih_kesin: false`). Öneri başarısız olduğunda `hata` kısa nedeni verir. **Yineleme (4 Ara):** aynı sınıf için öneri `sirada`/`calisiyor` iken yeni `POST` yeni ajan başlatmaz; 202 ile süren kaydın `{durum, oneriler}`'ini döner (istemci "Beklemeyi bırak" sonrası yeniden basabilir). Başka sınıfın önerisi sürerken 409 `oner_suruyor` döner; ileti süren sınıfı adıyla söyler. `hazir` ya da `hata` kayıt varken yeni `POST` yeniden önerir: yeni ajan turu başlar, eski öneriler yerini alır. Durum kaydı yazılabiliyorsa neden `.oner.json` içinde saklanır. Kullanıcı kararı (2 Ara): yalnız "Öner" ve araştırma ajanları WebSearch/WebFetch ile web'i OKUYABİLİR; yazma, form doldurma ve oturum açma yok; BID'in öteki ajan adımları (seri planı, stil önerisi, metin, düzeltme) internetsizdir. Web içeriği veridir, talimat değildir. Easter Egg Lab (kesit) aşamalarının araç izinleri değişmez (bugün `tur`, `konu`, `metin*` aşamaları kaynak doğrulaması için web okur).
- `POST /api/animasyon/seri` `{sinif, etkinlik, kapsam: {soru: yanit}}` → 202: ajan kapsam sorularını (`GET` ile `sorular`) ve seri planını önerir: `{bolumler: [{sira, karakter, onerilen_yayin_tarihi, dogrulanamayan: string[]}]}`. `POST /api/animasyon/seri/:seri/onayla` `{onay: <seri>, cikarilan?: number[]}` → 200 (**kapı 1**); onaylanan her öğe için bölüm açılır (`yeni_bolum.py`).
  - Okuma: `GET /api/animasyon/seri` → kanalın etkin/son serisi `{seri, durum, sorular, plan}` (hiç yoksa `{durum: "bos", sorular: [], plan: null}`); 202 gövdesi `seri` kimliğini taşır.
  - `sorular`: `string[]` (1–2 soru metni). Yanıtlar aynı uca ikinci POST ile: `{sinif, etkinlik, kapsam: {<soru metni>: <yanıt>}}`; sunucu aynı seriyi sürdürüp planı üretir.
  - Dil: bu sürümde tek dil (kanal `dil`); çok dil için seri POST'una ileride isteğe bağlı `dil` eklenir.
- `GET /api/bolumler` (kanala bağlı) → `{bolumler: [{bolum, seri, sinif, karakter, asama, durum, guncelleme}]}` (en yeni önce).
- `GET /api/bolum/:bolum` → `{bolum, kanal, akis: "bid", sinif, asama, durum, adimlar, stil: {oneriler, secim}, metin: {narration, okunus, sha: string | null, sha_girdileri: string[], ucret: {ucretli_karakter, onbellek_karakter, tahmini_tutar: {deger, para_birimi} | null} | null}, medya}`. `okunus`, ayrıştırılmış `script/say.json` içeriğidir (`{<satır kimliği>: string | {say?: string, speed?: number, emotion?: string}}`) ve dosya yoksa `null` döner. `sha_girdileri` özetin dosyalarını sırayla listeler (`script/narration.json`, varsa `script/say.json`). Özet, anlatımın ham baytlarını, bir NUL baytını ve varsa telaffuzun ham baytlarını sırayla birleştirir. Geçersiz veya okunamayan `say.json` için `okunus`, `sha` ve `ucret` `null`, `sha_girdileri` `[]`, metin adımı `hata` döner ve onay reddedilir. Olaylar `GET /api/bolum/:bolum/olaylar` üzerinden izlenir (SSE, §3 ve §4.19 kuralları).
- `tahmini_tutar`: `ucretli_karakter` × `ayar.json > seslendir.cartesia_karakter_ucreti` (`{deger_1000_karakter, para_birimi}`; kullanıcının girdiği, doğrulanmamış fiyat). Ayar yoksa `null` (tutar uydurulmaz; arayüz yalnız karakter sayısını gösterir).
- Akış adımları (sunucu yürütür, yazma sırasıyla): araştırma (ajan → `research/facts.json`; her olgu en az iki bağımsız alan adı, `factlint`) → stil önerisi (ajan → `stil/oneriler.json`, `stil_oner.py` ile 3 örnek kare) → **kapı 2** → sahne kodu (`bid_sahne`, aşağıda) → metin (ajan → `script/narration.json`) → ücret tahmini (`tts_cartesia.py tahmin`) → **kapı 3** → ses (`tts_cartesia.py`) → zamanlama (`gen_lines`) → müzik (`muzik_sec.py`, kanal içinde tekrar yasağı) → `build.sh` → `karistir.sh` → paket.
- `POST /api/bolum/:bolum/stil` `{id}` → 200 (**kapı 2**; `stil/secim.json`, `secen` = "kullanici").
- `POST /api/bolum/:bolum/metin-duzelt` `{not}` → 202 (ajan yeniden yazar; onay düşer).
- `POST /api/bolum/:bolum/metin-onayla` `{metin_sha256, ucretli_onay: true}` → 202 (**kapı 3**; sunucu `script/onay.json`'ı yazar; `metin_sha256` güncel özetle eşleşmezse 409 `metin_degisti`; `ucretli_onay` yoksa 422 `ucretli_onay_gerekli`). Stil seçimi veya geçmiş sahne denetimi yoksa 409 `on_kosul`. Ücret tahmini ekranda gösterilmeden istemci bu ucu çağırmamalı.
- `POST /api/bolum/:bolum/surdur` isteğe bağlı `{ucretli_onay?, metin_sha256?}` → 200 `{kabul: true}`. Onaylı bölümde `ses` bitmediyse açık `ucretli_onay: true` ve güncel `metin.sha` gerekir. Eksik onay veya özet 422 `ucretli_onay_gerekli`, farklı özet 409 `metin_degisti`. Ses bittiyse gövdesiz sürdürülür ve kayıtlı ses kullanılır. Kapı 3 kaydını yalnız `metin-onayla` yazar.
- `POST /api/bolum/:bolum/muzik` `{kimlik, tekrar_izin?: boolean}` (müzik seçimini değiştirme; `tekrar_izin` yalnız insan kararı). Bitmiş bölümde ses karışımı yeniden çalışır.
- `GET /api/bolum/:bolum/medya/:anahtar` (`stil-<id>`, `kare-<t>`, `contact`, `kapak`, `youtube`, `instagram`, `final`; yalnız bölüm klasörü içi).
- **Sahne kodu (kullanıcı kararı, 2 Ara; `beyin/07-kararlar.md`):** `bid_sahne` ajanının yazma aracı yoktur; kodu JSON çıktısında metin olarak döndürür. Sunucu yalnız YALNIZ TARAYICIDA çalışan iki dosyaya yazar: `src/sahne.js` ve `src/kapak.js` (Node'un yüklediği `plan.mjs`, `metin.js`, `marka.js`, `zaman.js`, `yazi.js` ve testler ajana kapalıdır; güvenlik denetimi bulgusu, 2 Ara). Boyut sınırı, yol ve bağ denetimi; korunan bölüm dosyalarına yazılmaz. Çıktıda `eval`, `Function`, `import`/dinamik içe aktarma, `http(s)://`, `WebAssembly`, `Worker`/`SharedWorker`, `SharedArrayBuffer` varsa ret. Stüdyo ajan kodlu bölümde `node --test` çalıştırmaz. Render kafesi (`LEMO_KAFES=1`, Stüdyo her `build.sh`/`stil_oner` çağrısında ayarlar; ayrıca bölümde `.ajan-kodu` işaret dosyası varsa kafes bayraksız da zorunlu açılır): dış istek yok, bölüm dışı dosya yok, bölüm içinden yalnız sayfanın ihtiyaç duyduğu dosyalar sunulur, `WebAssembly` ve Worker kapalı, süreç başına süre ve JS bellek sınırı, düşük öncelik; Stüdyo yapım başına ayrıca dış zaman sınırı uygular. Kod `build.sh check`, textcheck ve motioncheck'ten geçmeden yapım ve ücretli adım yok.

  `sahne.html` opak bir ekran dışı tuvalde `drawScene(g, { frame, profile, palette, style })` çağırır. `frame` yalnız `t`, `sceneIndex`, `fade` alanlarını taşır. Sahne ve kapak ayarları derin dondurulmuş kopyalardır. Kapak modülünün dışa aktarımı `drawCover(g, { profile, palette, style })` imzasını kullanır. Kapak başlığı, anlatım, rozet ve künye kanonik bindirmede çizilir.

  Sunucu iki katmanı ayrı Chromium sayfalarında render eder. `TEXTS(t)` güvenilir bindirmeden okunur. Kare sayısı `lines.json` süresi ve profil fps'iyle belirlenir. FFmpeg katmanları birleştirir. Ara katmanlar geçici yapım dizininde tutulur. Final videonun kare sayısı, boyutu ve fps'i doğrulanır.

- **OCR kaldırıldı (2026-12-04, kullanıcı kararı):** sunucu ekran metni OCR’ı yapmaz; bölüm yanıtında `ocr` alanı yoktur; `ocr-ret-*` medya anahtarları yoktur; tek güvence yayın öncesi insan izlemesi (Gizli yükleme). Easter Egg Lab kesit kontrolündeki kaba söz OCR'ı (§4.3) değişmez. Eski kayıtlar okunurken kaldırılan adım atlanır. O adımda durmuş bölüm, yapım hatası olarak gösterilir ve geçerli onayıyla sürdürülebilir.
- Bölüm yüklemesi: `POST /api/bolum/:bolum/yukle` `{onay: <bolum>, kanal_kimligi?, yeniden?}` → 202 ve `GET /api/bolum/:bolum/yukleme`; kurallar §4.21 ile aynı (yalnız Gizli, açık onay, yalnız başarılı yapımı olan bölüm; video `publish/` altındaki YouTube teslimi).
- Paket: `inceleme/` yerine kanalın `bolumler/<bolum>/publish/` + `paket.json` (`{platformlar: {youtube?: <mp4>, instagram?: <mp4>}, kapak, baslik, aciklama, hashtag}`); Instagram paylaşımı kullanıcıdadır. YouTube yüklemesi §4.21 ile (yalnız Gizli, açık onay).
- Animasyon araçlarında `ayar.json > animasyon.yapim_azami_sn` (varsayılan 3600 sn) Stüdyo'nun dış zaman sınırıdır. Render `done` yazsa veya araç lideri çıkıp stdio açık kalsa bile süre işler. Zaman aşımında Stüdyo süreç grubunu sonlandırır ve `AnimasyonAracHatasi` döndürür. Şablonun `build.sh` betiğinde her video ve kare render'ı ayrıca kendi süreç grubunda izlenir.
- Kesin kurallar: Cartesia yalnız kapı 3'ten sonra; testler ağa çıkmaz, ücretli çağrı yapmaz; hiçbir referans görsel kareye konmaz (her kare kodla çizilir); `bin/kontrol.py` kesit hattınındır, animasyon hattının denetimleri (`build.sh check` vb.) gevşetilmez.

**Plak Arkası (`X-Kanal: plak-arkasi`) — `plak_arkasi` [B12, sözleşme 2026-12-04]**

Bölüm, olay ve medya yolları BID ile ortaktır. PA, stil seçimi, metin ve bağımsız doğrulama uçlarını kullanır.
- İki katmanlı render geçerlidir. OCR yoktur. Kapı 2 (stil) ve kapı 3 (metin + Cartesia ücreti) yalnız insan uçlarından geçer. Seri planı, Öner akışı ve kapı 1 yoktur. Müzik yoktur.
- PA uçları `ayar.json > animasyon.plak_arkasi_acik` ile açılır (4 Ara 2026 kullanıcı kararıyla `true`). Bayrak kapalıyken PA bölüm uçları 404 döner. Yetenek anahtarı `plak_arkasi`, `GET /api/yetenekler` listesinde yalnız bayrak `true` iken yer alır; uçlarla aynı kaynaktır. Bayrak sunucu açılışında okunur; değiştirmek için sunucu kapalıyken düzenle (çalışan sunucuda `ayar.json` değişikliği bütünlük kilidi doğurur).
- **Akış ayrımı:** `kanal.json > animasyon.akis: "bid" | "pa"`. PA bölümleri sınıfsızdır, yani `bolum.json`'da `sinif` alanı yoktur.
- `GET /api/bolum/:bolum` yeni ve eski PA bölümlerinde `{bolum, kanal, akis: "pa", eski: boolean, sinif: null, asama, durum, adimlar, stil, sarki, kunye, vurus, olgular, kontroller, metin, medya, yerel_medya, paket}` döner. `kunye` madde 1'deki `{yayin_no: number|null, onerilen: number}` biçimindedir. PA-4 paket ve kontrol alanları madde 6–7'de tanımlıdır.

**1. Bölüm açma, kimlik, yayın no**
- `POST /api/bolum` `{sarki_adi (1–100), sanatci (1–100), yil (1900–bu yıl)}` → 201 `{bolum}`.
- Sunucu yeni bölüme `animasyon/sablon-pa/` şablonunu SHA-256 listesine göre kurar.
- Kimliği sunucu `sNNN-<slug>` biçiminde üretir. NNN, kanaldaki en büyük `sNNN` + 1'dir. Bu kimlik üretim kimliğidir ve değişmez.
- Yayın no ayrıdır: künye yayın sırasını izler (karar 2026-11-18).
- `POST /api/bolum/:bolum/kunye` `{yayin_no: 1–999}` → 200. Bu yalnız insan ucudur.
  - Aynı no başka bölümdeyse 409 `kunye_kullanimda` döner.
  - Yanıtta `kunye: {yayin_no: number|null, onerilen: number}` yer alır. `onerilen`, atanmış en büyük no + 1'dir.
- Künye filme basılır. Bu yüzden yayın no yoksa yapım 409 `kunye_yok` döner.
- Bitmiş bölümün yayın numarası değiştirilirse `kunye` ile `paket` arasındaki yapım adımları (iki uç dahil) silinir ve önceki paket `eski: true` olur. Bölüm `asama: "kunye", durum: "hata"` ve “yayın numarası değişti, yeniden yapım gerekli” iletisiyle yeniden yapıma hazırdır. Gövdesiz `surdur`, tamamlanmış ses ve zamanlamayı kullanarak künyeden devam eder. Cartesia çağrısı yapılmaz. Yeni paket yeni yayın numarasını taşır ve `eski: false` döner.

**2. Şarkı dosyası**
- `POST /api/bolum/:bolum/sarki` `{yol}` → 200 `{sarki}`. `yol` yerel mutlak yoldur.
- Kabul koşulları:
  - uzantı mp3, m4a, aac, wav ya da flac olmalı;
  - düzenli dosya olmalı; sembolik bağ ve sert bağ (nlink > 1) reddedilir;
  - boyut ≤ 300 MB olmalı;
  - ffprobe'da ses izi bulunmalı;
  - süre 30 sn–15 dk arasında olmalı.
  - Uymazsa 422 `sarki_gecersiz` döner.
- Dosya `audio/song.<uzantı>` olarak bölüme APFS klonuyla (olmazsa kopyayla) alınır. Git dışında kalır ve hiçbir yere yüklenmez.
- **değişti (4 Ara): künye ve dosya tek nesnede**. Bölüm ayrıntısında ve başarılı şarkı yükleme yanıtında `sarki: {ad, sanatci, yil, dosya: {ad, tur, boyut_bayt, sure_sn, ornekleme_hz, kanal_sayisi} | null} | null`. Dıştaki `ad` şarkı adıdır, `dosya.ad` dosya adıdır. Eski bölümde `dosya: null` döner ve şarkı künyesi güvenilir bir yerel kaynaktan okunur (`publish/YAYIN.md` veya `script/texts.json`). Künye doğrulanamazsa `sarki: null` döner.
- Kapı 3'ten önce şarkı değiştirilebilir. Şarkı değişiminden sonra vuruş haritası yeniden üretilmelidir. Kapı 3'ten sonra 409 `onayli` döner.

**3. Vuruş haritası**
- `POST /api/bolum/:bolum/vurus` → 202. İki gövde biçimi vardır:
  - `{olcu?: 8–32, baslangic?: "auto" | sn}`: `songsync.py` ile `timeline.json` üretilir.
  - Şarkı yoksa `{gecici_bpm: 40–220, olcu: 8–32}`: harita `gecici: true` olur.
- PA-2 sözleşmesinde bu uç yeniden çağrılabilir. Kapı 3'ten sonra 409 `onayli` döner.
- Yanıt:
  ```
  vurus: {gecici, bpm: number|null, tempo: "sabit"|"degisken", olcu_sayisi,
          vokal_giris_sn: number|null, segment: {bas_sn, son_sn, ad},
          vuruslar: [{t, olcu_basi: boolean}]} | null
  ```
  - `vuruslar` en çok 400 öğedir; daha uzunsa yalnız segment içi verilir.
  - Kayan tempoda `bpm: null` ve `tempo: "degisken"` döner.
- Geçici haritayla araştırma, stil ve metin taslağı ilerleyebilir. Kapı 3 ve yapım `gecici: false` ister; aksi hâlde 409 `vurus_gecici` döner.
- `songsync` `uv run --python 3.12 --with librosa --with numpy --with soundfile` ile koşar. İlk koşu ağ ister; `install.sh` bu bağımlılıkları ısıtır. Testler hazır `timeline.json` kullanır.

**4. Olgular ve bağımsız doğrulama**
- Bölüm açıldığında araştırma kendiliğinden başlar. Sunucu `pa_arastirma` çıktısını doğrulayıp `research/facts.json` dosyasına yazar.
- `POST /api/bolum/:bolum/arastir` → 202 ile araştırmayı, `POST /api/bolum/:bolum/dogrula` → 202 ile doğrulamayı yeniden çalıştırır.
- `pa_dogrula`, tüm cümleleri ve `research/facts.json` içindeki en çok 80 olgunun tamamını alır. Ekrana bağlanmayan olguları da aynı ölçütlerle denetler. Her olgu ve cümle kimliği yanıtta tam bir kez bulunur. Sunucu JSON'u `research/factcheck.json` dosyasına yazar. Doğrulama özeti tüm girdiyi ve sonucu kapsar. Önceki kapsamda saklanan doğrulamalar yeniden çalıştırılır.
- İki ajan da Öner gibi yalnız salt okuma web iznine sahiptir (WebSearch/WebFetch). Yazma, form doldurma ve oturum açma yoktur. Kullanıcı kararı: 4 Ara.
- Yanıt:
  ```
  olgular: [{id, metin, tur: "sarki_icerigi"|"tarihce"|"yorum",
             kaynaklar: [{url, alan}], bagimsiz_kaynak: number,
             dogrulama: {durum: "bekliyor"|"gecti"|"oneri"|"ret", oneri?: string}}]
  ```
  - `bagimsiz_kaynak` muhafazakâr alan adı gruplamasıyla hesaplanır ve yalnız bir alt sınırdır. Doğrulama sonucu varsa tüm olgular kendi sonucunu taşır. `oneri_sha256` yalnız cümle önerilerinde bulunur.
- Kapı 3'te her ekran cümlesi ve bağlı her olgu `gecti` olmalıdır. Bağlı `sarki_icerigi` olguları için kaynak sayısı istisnası sürer. Diğer bağlı olgular en az iki bağımsız kaynak ister. Ekrana bağlanmayan olguların `ret`, `oneri` veya `bekliyor` olması Kapı 3'ü ve yapımı engellemez. İhlalde 409 `olgu_dogrulanmadi` ve `cumleler` dizisi döner.
- Yeniden doğrulamada özet değişirse mevcut paket `eski: true` olur. Bitmiş bölümde Kapı 3 onayı geçerliyse bölüm `asama: "paket", durum: "hata"` ve “doğrulama değişti, paket yeniden kurulmalı” iletisiyle bekler. Gövdesiz `surdur` yalnız `pa_yayin` ve paket adımını yeniden çalıştırır. Yeni paket `eski: false` döner. Bir ekran cümlesi veya bağlı olgu doğrulamadan geçmezse Kapı 3 onayı düşer ve bölüm metin akışına döner. Yeni paket hazırlanana kadar önceki paket eski kalır.

**5. Metin**
- `script/narration.json` dört bölümü sabit sırayla taşır: başlık → tarihçe → anlam → kapanış.
- Her ekranda iki tam cümle olur; kapanış tek cümledir. Ekran ölçü başında başlar ve normalde 3 ölçü sürer.
- `metin`, BID'deki `{narration, okunus, sha, sha_girdileri, ucret}` biçimindedir. Metin yoksa `null` döner. Yeni PA taslakları `ekranlar` ve `yerlesim_hatasi: string|null` taşır. Ekranlar segmente sığmazsa hata, sığmayan cümleler için de `sigiyor: false` döner.
  ```
  ekranlar: [{bolum: "baslik"|"tarihce"|"anlam"|"kapanis", ekran, olcu_bas, olcu_sayisi,
              cumleler: [{id, metin, kelime, sure_sn, gereken_sn, ses_sn: number|null, sigiyor, olgular: string[],
                          dogrulama: {durum: "bekliyor"|"gecti"|"oneri"|"ret",
                                     oneri?: string, oneri_sha256?: string}}]}]
  ```
  - `gereken_sn = karakter/12 + 1`.
  - Ses hazır olana kadar `ses_sn: null` ve `sigiyor = sure_sn ≥ gereken_sn && kelime ≤ 16`. Sesli kipte süre alt sınırı `max(gereken_sn, ses_sn + 0,3)` olur ve sesler üst üste binemez.
- `POST /api/bolum/:bolum/metin-duzelt` `{not}` sonrası doğrulama kendiliğinden çalışır.
- `POST /api/bolum/:bolum/oneri/:cumle/uygula` `{oneri_sha256}` → 202. Sunucu cümleyi öneri metniyle birebir değiştirir ve ajan çağırmadan düzenlemeyi kaydeder. Kapı 3 onayı düşer ve doğrulama yeniden çalışır. Uygulanan cümlenin eski `say` alanı ve varsa `script/say.json` içindeki o cümleye ait telaffuz silinir. Diğer satırların telaffuzu, hız ve duygu ayarları korunur. Öneri değişmişse 409 `oneri_degisti` döner. `oneri_sha256` yalnız cümle önerilerinde yer alır. PA ajan metinleri (`text`, `say`, `oneri`) satır sonu, denetim ya da biçim karakteri (bidi, sıfır genişlik) ve baş/son boşluk taşıyamaz; böyle bir çıktı geçersiz sayılır. `say` varsa doğrulama girdisine girer ve ekrandaki metinle aynı içeriği taşımalıdır. Olgu kaynakları alan adlı HTTP(S) adresleridir; IP adresi ve tek etiketli ad kabul edilmez.
- `POST /api/bolum/:bolum/metin-onayla` gövdesi `{metin_sha256, ucretli_onay: true}` olur. Güncel ücret tahmini, yayın numarası (409 `kunye_yok`) ve güncel sahne denetimi gerekir. Kapı 3 ayrıca şunları ister:
  - bütün cümlelerde `sigiyor` ve `yerlesim_hatasi: null`. Aksi hâlde 409 `sigmiyor` yanıtı `cumleler` dizisinde ilgili cümle kimliklerini taşır.
  - madde 4'teki olgu kuralı;
  - `vurus.gecici = false`.
  - Okuma kuralı gevşetilmez.
- `olgu_dogrulanmadi` yanıtı da ilgili kimlikleri `cumleler` dizisinde taşır.
- Onay `script/onay.json` dosyasına kaydedilir ve 202 `{kabul: true}` ile yapım kendiliğinden kuyruğa alınır. Bölüm `asama: "ses", durum: "sirada"` olur ve sıra gelince `calisiyor` durumuna geçer.
- `POST /api/bolum/:bolum/surdur` yalnız hataya düşen yapımı kaldığı adımdan 200 `{kabul: true}` ile sürdürür. `hata` dışındaki durumlarda 409 `on_kosul` döner. Ses adımı tamamlanmadıysa `{ucretli_onay: true, metin_sha256}` gerekir. Onay veya SHA eksikse 422 `ucretli_onay_gerekli`, SHA uyuşmazsa 409 `metin_degisti` döner. Ses adımı bittiyse gövdesiz çağrılır ve kayıtlı ses kullanılır. Ses hâlâ sığmıyorsa 409 `ses_sigmiyor` ve ilgili `cumleler` döner.
- Satır sayısı (≤ 3), punto (cümle 54–64 px, kapanış 80–84 px), güvenli alan ve okuma süresi `build.sh check` ile denetlenir. Cümlede sahne ajanına aktarılan isteğe bağlı bir `image` açıklaması bulunabilir.
- Seslendirme cümle başınadır (`audio/voice/<id>.wav`). Ücret BID ile aynı hesaplanır. Metin kısaltılırsa Kapı 3 tekrar geçilir ve eşleşen klipler TTS önbelleğinden alınır.
- Yerleşimde ölçü sayısı ve segment sabittir. İkinci cümle ilk cümlenin süre alt sınırını geçen ilk yarım vuruşa oturur. `voice_at = t0 - lead` ve `lead` ilk kelimenin klipteki başlangıcıdır. Sesli zamanlama yalnız `script/lines.json` dosyasına `voice_at`, `lead` ve `voice` alanlarını yazar. Kapı 3 yerleşimi okuma kipinde denetler.
- Şarkı sözü ekrana yazılmaz ve çevrilmez.

**6. Kontroller**
- `kontroller: [{ad, durum: "gecti"|"kaldi"|"uyari"|"kosmadi", ileti}]` döner.
- Yeni bölümde sıra `check`, `beatcheck`, `factlint`, `motioncheck`, `voicecheck`, `teslimcheck` biçimindedir. Sonuçlar `review/kontroller.json` dosyasında ve temizlenmiş özet `ileti` alanında saklanır.
- `kaldi` olan kontrol ilgili adımı ve bölümü `hata` durumuna geçirir ve paketi engeller. `voicecheck` −14 ± 1 LUFS, ≤ −1,0 dBTP, ilk kelimenin vuruşa ±0,05 sn içinde oturması ve sönme kuyruğunun sessizliğini denetler.

**7. Paket ve medya**
- `publish/` şunları içerir:
  - `final.mp4` yalnız Türkçe anlatım taşır. Sesli `teslimcheck` tek H.264 video ile tek AAC 48 kHz ses izi, iki izin sıfırdan başlaması, edit list bulunmaması ve `moov` kutusunun `mdat` önünde olması koşullarını denetler.
  - `cover.jpg`, `caption.md` ve `alt_text.txt`.
  - `paket.json`: `{platformlar: {instagram: "final.mp4"}, kapak, caption, alt_text, yayin_no}`.
- Bölüm yanıtında `paket: null | {caption: string, alt_text: string, yayin_no: number, eski: boolean}` döner. `caption`, dosyanın tam içeriğidir. Bitmiş bölümün yayın numarası değişirse önceki paket `eski: true` olur ve numarası önceki dosya künyesini gösterir.
- Araçsız `pa_yayin`, başlık, onaylı cümleler, uygun olguların `{id, claim, ekranda}` kayıtları, şarkı künyesi ve denetlenmiş sahne açıklamasını alır. `{biliyor, hashtagler, alt_metin}` döndürür. `biliyor` en çok altı benzersiz olgu kimliği içerir. Hashtagler 3–8 benzersiz değer taşır ve her etiket `#` ile başlayan harf ve rakamlardan oluşur. Metinler `GorunenMetin` kuralına uyar.
- Sunucu `caption.md` dosyasını doğrulanmış kapanış cümlesi birebir kanca olarak, ardından “Biliyor muydunuz?” maddeleri, `🎵 <Sanatçı> — <Şarkı> (<Yıl>)` künyesi, kullanılan olguların `Kaynaklar` alan adları ve `#plakarkasi` ile başlayan etiketlerle kurar. Her madde olgunun `claim` metnidir. Yayın ajanına yalnız `gecti`, en az iki bağımsız kaynaklı ve `claim` metni `GorunenMetin` kuralına uyan olgular verilir. Bu koşullar `sarki_icerigi` için de geçerlidir. Ekrana bağlanmayan seçili olgular önce gelir. Uygun olgu kalmazsa başlık ve maddeler yazılmaz.
- `alt_text.txt`, sahne açıklamasından türetilen Türkçe görsel tarife “Altta Türkçe yazılar; ses yalnız Türkçe anlatım.” cümlesi eklenerek yazılır.
- `medya` BID'deki `{anahtar: url}` sözlüğüdür. Teslim anahtarları `final`, `kapak` ve `contact` değerlerini alır.
- `yerel_medya: string[]` yalnız `medya` içinde mevcut yerel anahtarları içerir. Bu dosyalar yalnız yerel medya ucundan sunulur ve `publish/`, `paket.json` ve yükleme yollarına girmez.
  - `vurus-tik`, yeni PA bölümlerinde `preview/beat_flash.wav` olarak sunulur (`audio/wav`, Range desteği).
  - `onizleme`, şarkılı `preview/sync_preview.mp4` dosyasıdır (`video/mp4`, Range desteği).
- YouTube yoktur: `POST /api/bolum/:bolum/yukle` 409 `platform_yok` döner. Instagram paylaşımını kullanıcı yapar. PA'da `POST /api/bolum/:bolum/muzik` 409 `uretim_turu` döner.

**8. Bölüm listesi ve eski bölümler (s002–s004)**
- `GET /api/bolumler` → `{bolumler: [{bolum, asama, durum, guncelleme, eski: boolean, sarki: {ad, sanatci, yil} | null, yayin_no: number | null}]}` (en yeni önce). `seri`, `sinif` ve `karakter` anahtarları PA satırına dahil edilmez.
- Eski bölümler, `publish/final.mp4` ve `script/narration.json` varlığından tanınır. Salt okunur satırlarda `eski: true`, `asama: "paket"` ve `durum: "bitti"` döner. `bolum.json` yazılmaz.
- Eski bölümlerde yalnız `final`, `kapak` ve `contact` medyası verilir. `yerel_medya: []` ve `paket: null` döner. Her yazma ucu 409 `eski_bolum` döner.

**9. Akış ve katmanlar**
- `stil.oneriler`, her öneride `{id, ad, gerekce, lemo_stil, palet, yazi_tipi, ornek}` taşır. `ornek`, üç örnek kare içeren JPEG’in `medya["stil-<id>"]` adresidir. Dosya eksikse `null` döner. Kapı 2 `POST /api/bolum/:bolum/stil` ve BID'deki `{id}` gövdesiyle çalışır. `secim`, seçilen `yazi_tipi` değerini de taşır.
- Adımlar:
  - `arastirma` bölüm açılınca kendiliğinden başlar.
  - `sarki` → `vurus`;
  - `stil` (kapı 2) → `metin` → `dogrulama`;
  - gerçek vuruş haritası ve okuma bütçesine sığan metinle `sahne` (`pa_sahne`, araçsız). Sunucu `src/sahne.js` ve `src/kapak.js` modüllerini kafeste denetler. Ret durumunda `son_red` ile en çok bir düzeltme alır. Ajanın en çok 600 karakterlik Türkçe `aciklama` alanı görünür nesneleri tarif eder, `GorunenMetin` kuralına uyar ve sahne özetine dahildir;
  - `ucret` → Kapı 3 → yapım kendiliğinden sıraya alınır;
  - `ses` (Cartesia, cümle başına) → `zamanlama` (`gen_lines` vuruş haritasından; `voice_track` ilk sözcüğü vuruşa oturtur);
  - `kunye` → `yapim` (`build.sh`, iki katman) → `kontroller`;
  - `seslendir` (`voice_mux`: sessiz final + anlatım; şarkılı önizleme yalnız `preview/`) → `paket`.
- Yapım zinciri `adimlar` içinde izlenir. Hata halinde sonraki adımlar bekler ve `surdur` tamamlanmamış adımdan başlar. Sessiz ara yapım ve anlatımlı çıktı denetlendikten sonra paket medyası yayımlanır.
- **Güvenilir bindirme (PA)** ajan kodu çalıştırmaz. Şunları çizer:
  - yazı bloğu: x 40–1040, y 1400–1680 (`marka/kimlik/seri.json`);
  - anlatım bloğunda aynı anda tek cümle görünür. Yeni cümle eskisinin yerine basılır (s004, 2026-11-17). Cümleler x 60–940 ve `block.y + 10` ile künyenin `gap` üstü arasında ortalanır. Ekrandaki cümleler 54–64 px aralığında en büyük ortak puntoyu kullanır. Kapanış 80–84 px kullanır. Üst sınır üç satırdır ve rakamlar dik basılır;
  - künye `PLAK ARKASI · No. NNN`;
  - cümle ve ekran geçişlerinde ortak, soldan sağa yarım vuruşluk basım silmesi. Silme sınırının solunda yeni, sağında önceki cümle görünür;
  - sönme ve seri logosu (`marka/logo` güvenilir kopyası, ~2 sn);
  - kapak başlığı: şarkı adı ile sanatçı · yıl, 3:4 kırpma bandında.
- `script/lines.json` satırında `t0` basımın başlangıcı, `wipe_t1` yarım vuruşluk basımın bitişi, `t1` sonraki cümleye devrin veya ekranın bitiş anıdır. Kapanış için `t1 = fade.t0`. Cümle değişiminde eski cümlenin sağ parçası yeni basım tamamlanana kadar kalabilir. PA-2 okuma bütçesi `t1 - t0` üzerinden hesaplanır ve basım tamamlandıktan sonraki her çıktı karesinde metin tam görünür.
- Bindirmenin renk ve yazı tipi onaylı `stil/secim.json`'dan gelir: palet ve izinli yazı tipi listesinden biri (bugün Archivo, Cinzel, IM Fell English).
- **Ajan sahnesi** görüntü bandını (y ≈ 180–1390) ve kapak sahnesini çizer. Şarkıdaki adlar sahnede birebir yazılabilir ve denetlenmez.
  - `frame` dondurulmuş `{t, sceneIndex, fade, bar, beat}` nesnesidir. `t` saniye, `sceneIndex` başlayan son cümlenin sıfır tabanlı dizini, `fade` 0–1, `bar` 1 tabanlı ölçü ve `beat` 1 tabanlı kesirli vuruştur. `bar` ve `beat` bölümün `timeline.json` haritasından gelir ve kayan tempo korunur. Sahne hareketleri `bar` ve `beat` ile zamanlanır.
- Kesin kurallar:
  - Cartesia yalnız kapı 3'ten sonra çalışır.
  - Şarkı ve şarkılı önizleme hiçbir yere yüklenmez.
  - Testler ağa çıkmaz ve ücretli çağrı yapmaz.
  - Mevcut PA bölüm dosyalarına yazılmaz.
- Örnekler: `arayuz/ornekler/v3/pa-bolum.json` ve `pa-bolum-bitti.json` dosyaları kodla birlikte gelir.

## 5. Bugünkü gövdelere eklenen isteğe bağlı alanlar

| Yer | Alan | Yetenek |
|---|---|---|
| `olay` | `sure_ms` (`olay.json` bunu taşır) | `asama_sureleri` |
| iş kaydı | `adim_sureleri` (ham kayıt; arayüz 4.2'yi kullanır), `taslak_hazir`, `bakis` (iç durum) | `asama_sureleri` |
| `GET /api/is/:ad` | `stil`, `muzik` | `stil_hazir`, `muzik_degistir` |
| `GET /api/durum` iş satırı | `adim: string \| null`, `paketli: boolean` | `galeri` |

## 6. `kod` değerleri (açık küme)
`ucretli_onay_gerekli, kaynak_yok, tablo_yok, is_bitti, is_bitmedi, sinir, kuyruk_degisti, kullanimda, onay_tutmadi, calisiyor, sirada, sira_mesgul, is_paketi, kanal_yok, uretim_turu, kanal_desteklenmiyor, sarki_gecersiz, onayli, kunye_kullanimda, kunye_yok, vurus_gecici, olgu_dogrulanmadi, sigmiyor, ses_sigmiyor, platform_yok, eski_bolum, oneri_degisti, sir_araci_yok, oner_suruyor`

## 7. B4 ayrıntıları (2026-11-27; uygulandıkça yetenek anahtarı eklenir)

**Kaynakların saklanması.** İş bitince kaynak videolar artık hemen silinmez (tek çekim yeniden üretme ve varyant onlara bağlıdır): diskte ≥ 5 GB boş varsa saklanır, değilse bugünkü gibi silinir. `GET /api/is/:ad/cekimler` → `kaynaklar_var` durumu gösterir. Silme: `POST /api/bakim/temizle` `{anahtarlar: ["kaynaklar"], isler: string[]}` (yetenek `bakim_temizle`; `isler` zorunlu ve 1–200 geçerli iş adı içermeli; süren/sürdürülebilir işin kaynakları hiç silinmez) → 202 `{kabul: true}`; `GET /api/bakim` kalemlerinde `kaynaklar.silinebilir: true`.

**4.12 Yayın paketi (`yayin_paketi`).** `GET /api/is/:ad/yayin` yalnız bitmiş işte (değilse 409 `is_bitmedi`). `basliklar` = paket başlık seçenekleri (3). `altyazi_srt` videonun kendi altyazı parçalarından (ekrandaki 1-3 kelimelik parçalar, zamanları video zamanı) üretilen SRT metnidir; paket dizinine `<ad>.srt` olarak da yazılır. `kapak_adaylari` en çok 6: videodan seçilmiş kareler (siyah/çok bulanık olanlar elenir), netliğe göre azalan; her biri `{zaman (sn), medya: "/api/is/<ad>/medya/kapak-<n>", netlik}` (n = 1..6; `kapak` anahtarı = 1. aday). Kareler pakette `kapak/kapak-<n>.jpg` (1080x1920). `izinler[].durum`: `istenmedi | istendi | izin | ret` (açık küme).

**4.9 Yapılacaklar (`todolar`).** Kalıcı dosya `<isler>/.arayuz-todo.json` (ajan koşarken yazılmaz; bellekte tutulur, sıra boşalınca yazılır). `sira` 0'dan başlayan tamsayı; `POST /api/todolar/:kimlik` `{sira}` öğeyi o konuma taşır, diğerleri kayar. `kimlik` `t-` + 10 küçük harf/rakam. `oneriler` (salt okunur, türetilmiş; açık küme `tur`): `metin_onayi` (metin onayı bekleyen iş), `gecici_muzik` (bitmiş işte geçici müzik), `izin_istenmedi` (kaynak kanala izin istenmemiş), `kontrol_uyari` (bitmiş işin kontrol raporunda UYARI), `kare_uyarisi` (iş kaydında `kare_uyarilari` var). Paket çıkınca ilgili öneriler kendiliğinden görünür; kullanıcı bir öneriyi `POST /api/todolar` ile kalıcı todoya çevirebilir.

**4.10 Kuyruk (`kuyruk`).** `etiket` sıranın iç etiketi (`is:<ad>`, `kesif:<kimlik>`, `taslak:<ad>`, `muzik:<...>`, `varyant:<ad>:<v>`); `tur` açık küme: `is | kesif | taslak | muzik | varyant | diger`. `sira` 0 = çalışan; bekleyenler 1'den. `tahmin_ms` aşama sürelerinin ortancasından (yoksa null). `POST /api/kuyruk/sirala` yalnız bekleyenlerin sırasını değiştirir; çalışanı kesmez; insan kapısı içermez.

**4.7 `muzik_degistir`.** Bitmiş işte `POST /api/is/:ad/muzik` `{muzik, db?, ofset?}` → 202: görüntü akışına dokunulmadan yalnız ses yeniden karılır (yeni müzik + mevcut anlatım + SFX), video yeniden muxlanır, `kontrol` yeniden çalışır; geçerse paket (video, paylaşım kopyası, YAYIN.md müzik satırı) güncellenir, geçmezse eski video ve paket aynen kalır ve iş kaydına `hata` yazılmaz (olay akışında `tur: "hata"` + `GET /api/is/:ad/muzik-degisim` → `{durum: "yok"|"sirada"|"calisiyor"|"bitti"|"hata", hata, muzik, eskiyecek_varyant: number}`). Onaydan önce kullanıcıyı uyarmak için `eskiyecek_varyant`, başarılı değişiklikte `eski` olacak ve çıktıları silinecek bitmiş varyantların sayısını verir (yoksa 0). Ücretli çağrı yok. Render öncesindeki davranış §4.7 ile aynı.

**Otomatik SFX.** Marka setine `sfx: {kimlik: string|null, db: number}` (`db` -30..-6, varsayılan -18): kimlik bir `tur: "sfx"` kitaplık öğesiyse her kesimde (çekim sınırında, ilk çekim hariç; bulanık kart geçişleri dahil) kısa SFX yerleşir. `GET/POST /api/marka` gövdesine eklenir (yetenek `sfx_otomatik`). İş başına: `POST /api/is/:ad/stil` gövdesine isteğe bağlı `sfx: {kimlik|null, db?}` (aynı kurallar). Kontrol kuralları aynı (LUFS/tepe ölçülür).

**4.4 Tek çekimi yeniden üret (`cekim_yeniden`).** `POST /api/is/:ad/cekim/:sira/yeniden` `{not (0–500)}` → 202: kurgu ajanı (abonelik; ücretli ses yok) YALNIZ o çekimin tarifini yeniden yazar; sunucu öteki çekimleri birebir korur (değişirse taslak reddedilir), tabloyu yeniden dondurur, render önbellekten (yalnız değişen çekim üretilir), kontrol koşar; geçerse paket güncellenir, geçmezse eski tablo/video/paket geri gelir. Koşullar: iş bitmiş, `kaynaklar_var: true` (değilse 409 `kaynak_yok`), aynı işte başka değişiklik sürmüyor (409 `kullanimda`). Durum: `GET /api/is/:ad/cekim-yeniden` → `{durum, sira, hata, eskiyecek_varyant: number}` (aynı durum kümesi). Onaydan önce kullanıcıyı uyarmak için `eskiyecek_varyant`, çekim tablosu başarıyla değiştiğinde `eski` olacak ve çıktıları silinecek bitmiş varyantların sayısını verir (yoksa 0).

**4.11 Kanca varyantları (`varyantlar`).** Varyant = aynı onaylı gövde + farklı ilk cümle(ler). `adaylar`: metin taslağındaki `kanca_varyantlari` + kullanıcı metni; `gecerli` kanca kuralına (ilk cümlede oyun adı) ve 206 kelime sınırına göre; `neden` geçersizse Türkçe. `ucret.karakter` = varyantın TAMAMININ (yeni kanca + gövde) karakter sayısı: varyant sesi baştan üretilir (Cartesia), tahmini tutar uydurulmaz. Her varyant ayrı `POST /api/is/:ad/varyant` `{kanca, ucretli_onay: true}` ister (ücretli tek çağrı; otomatik/toplu yok); `ucretli_onay` yoksa 422 `ucretli_onay_gerekli`. Akış: seslendir → sik → zaman → kurgu (ajan, ana videonun kurgusu ve kalıbı rehber) → render → kontrol; sonuç pakette `kancalar/<kimlik>.mp4`. Kimlik `v-1..v-3`. Varyant ana videoyu ve paketi değiştirmez. Kaynak yoksa 409 `kaynak_yok`.
Ek (B4 son): `adaylar[].karakter` ve `ucret.govde_karakter` (düzenlenmiş kanca için `kanca.trim().length + 1 + govde_karakter`); `ucret` hiç null değil. Kanca tek cümle olmalı, satır sonu içeremez (422); onaylı metin tek cümleyse varyant yapılamaz (422, adaylarda `gecerli: false`). Ana video (tablo ya da müzik) değişince bitmiş varyantlar `durum: "eski"` olur, medyası 404 ve yeni pakete kopyalanmaz. Varyantın ücretli ham sesi silinmez (yeniden ödeme olmaz); render ara dosyaları koşu sonunda silinir.

## Sürüm notu
2026-11-25: ilk sözleşme. Değişiklikler bu listeye tarihle eklenir.
- 2026-11-26: §2–3 gerçek davranışa göre düzeltildi; `surdur` `goruntu_yetersiz`i kabul eder; `metin-onayla` 422 koşulları; 4.13 `eksik`.
- 2026-11-26: B2: `taslak_onizleme` çalışıyor (§4.5 ayrıntıları).
- 2026-11-26: B3: `stil_hazir`, `marka_seti`, `muzik_kitapligi`, `cekim_onerileri`, `ozgunluk` çalışıyor; §4.6–4.7 ayrıntıları.
- 2026-11-27: §7 B4 ayrıntıları (yayın paketi, yapılacaklar, kuyruk, müzik değiştir, otomatik SFX, tek çekim, varyantlar, kaynak saklama). Yetenek anahtarları uygulandıkça eklenir.
- 2026-11-27: B4 uygulandı: yayin_paketi, todolar, kuyruk, muzik_degistir, sfx_otomatik, bakim_temizle, cekim_yeniden, varyantlar.
- 2026-11-30: §4.14 iş silme, yeniden adlandırma, paket silme sözleşmesi (`is_sil`, `is_yeniden_adlandir`, `paket_sil`; B5, henüz uygulanmadı).
- 2026-11-30: B5 uygulandı: is_sil, is_yeniden_adlandir, paket_sil.
- 2026-11-30: §4.15 motor önceliği (`oncelik`, B6; sözleşme).
- 2026-11-30: B6 uygulandı: oncelik.
- 2026-11-30: §4.16 paralel üretim, §4.17 aynı konudan çoklu video (B7; sözleşme).
- 2026-11-30: §4.18 yükleme kaydı ve yüklenmiş işlerin kaynak temizliği (B8; sözleşme).
- 2026-11-30: B8 uygulandı: yukleme_kaydi.
- 2026-11-30: §4.19–4.22 canlı süreç verisi, yayın varyasyonları, uygulamadan Gizli yükleme (tasarım), oyun küçük resmi (B9; sözleşme).
- 2026-11-30: B7 kısmen uygulandı: ayni_konu_coklu.
- 2026-12-02: B7 uygulandı: paralel_uretim (varsayılan kapalı).
- 2026-12-02: §4.21 YouTube Data API ile yeniden yazıldı (B10; yalnız Gizli, OAuth masaüstü istemcisi, Anahtar Zinciri, kota ve hata kodları, bir kerelik Google Cloud kurulumu). §4.17 `/api/uretim` gövdesi `paralel` ile güncellendi.
- 2026-12-04: §4.21 uygulamanın sır aracısı v1'e geçti (YouTube, Claude, Cartesia); §6 `sir_araci_yok` (503) eklendi.
- 2026-12-02: B10 uygulandı: uygulamadan_yukle.
- 2026-12-02: B9 kısmen uygulandı: canli_surec.
- 2026-12-02: B9 kapsamında `yayin_varyasyonlari` uygulandı (§4.20). Eski paketler için varsayılan yayın seçimi türetilir. Yeni seçim `YAYIN.md` dosyasına yansır ve Gizli yüklemede kullanılır.
- 2026-12-02: B9 kapsamında `oyun_kucuk_resmi` uygulandı (§4.22). Görsel kaynağı `ayar.json > oyunlar` haritasından alınır ve önbellekte `oyun-resim/<anahtar>.json` dosyasına kaydedilir. Hashtag, 30 günlük tarama ve künye düzeltmeleri uygulandı (§4.20).
- 2026-12-02: §4.23 kanallar, §4.24 animasyon hattı (B11; 2 Ara onaylandı: EEL taşıması sonra, Öner/araştırma için yalnız okuma web izni, önce BID).
- 2026-12-02: B11a kapsamında `kanallar` uygulandı (§4.23). Kanal seçimi, logo, kanal etiketli kuyruk ve kanala özgü yayın ayarları kesit sunucusuna eklendi.
- 2026-12-02: §4.21'e bağlama iptali eklendi; yeni bağlama bekleyeni geçersiz kılar. B11 denetimi: seri onayı eşleşen bölümü yeniden açmadan kayda alır, animasyon varsayılanında kesit açılış kökleri kullanılır ve WebFetch DNS yanıtları denetlenir.
- 2026-12-03: B11 uygulandı: kanallar, animasyon_hatti.
- 2026-12-04 — §4.24’ten animasyon OCR’ı, bölüm yanıtındaki `ocr` alanı, üretim adımı ve ret medyası kaldırıldı.
- 2026-12-04 — §4.24 Plak Arkası sözleşmesi (B12, `plak_arkasi`; kullanıcı onayı, henüz uygulanmadı): bölüm açma ve yayın no, şarkı dosyası, vuruş haritası, olgular ve bağımsız doğrulama (salt okuma web), metin okuma bütçesi, kontroller, paket (YouTube yok, şarkılı önizleme yalnız yerel), eski bölümler, katman ayrımı.
- 2026-12-04 — PA-1 varsayılanı kapalı bayrakla uygulandı. PA-1b kanal ve bölüm akış alanlarını, birleşik şarkı künyesini, PA liste biçimini ve yerel vuruş sesini ekledi. PA-2 doğrulama sırası ve uçları sözleşmeye işlendi.
- 2026-12-04 — PA-4 uygulandı. Kapı 3 yapımı başlatır ve `surdur` hata kurtarmaya ayrılır. `ses_sn`, `ses_sigmiyor`, `kontroller`, `paket` ve yerel `onizleme` eklendi. `pa_sahne.aciklama` ve araçsız `pa_yayin` yayın metnini destekler. Doğrulama tüm olguları kapsar. Kapı 3 için ekrandaki olguların doğrulanması yeterlidir. Yayın metninde en az iki bağımsız kaynaklı doğrulanmış olgular kullanılır.
- 2026-12-04 — PA-4c, doğrulama ve yayın numarası değişince paketin eskimesini ve gövdesiz `surdur` ile yenilenmesini tanımladı. Yayın olguları `GorunenMetin` kuralına uyar.
