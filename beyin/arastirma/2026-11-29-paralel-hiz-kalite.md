# Paralel üretim, hız, kalite ve sistem yükü — araştırma ve öneriler

Tarih: 2026-11-29/30 · Kapsam: kullanıcının yedi sorusu · Kod değişikliği yok (yalnız ölçüm).
Ölçüm ortamı: M4, 10 çekirdek, 16 GB. Gerçek `isler/`'e yazılmadı; ağır ölçümler Vice City işinin
scratchpad kopyasında, `nice` ile yapıldı (kopya silindi). Makine başka oturumlarca yüklüydü (yük ortalaması 3–17); duvar
süreleri ±%20 oynar, CPU (user+sys) daha güvenilirdir. Ücretli çağrı ve gerçek ajan çalıştırılmadı.
Kanıt kareleri (git dışı): `arsiv/arastirma-2026-11-29/` (`2002-vice-01.jpg`, `saw-jigsaw-01.jpg`, `seytani-kurban-01.jpg`:
her 0,5 sn'de bir kare, zaman damgalı; `vice-yakin.png`, `vice-7.0.png`, `vice-39.3.png` vb.).

İşaretler: **[ölçüm]** bu araştırmada ölçüldü · **[B2 ölçümü]** 26 Kas'ta aynı makinede ölçülmüştü · **[tahmin]** hesap/çıkarım.

---

## 1. Taban çizgisi: bir videonun süresi ve yükü

### 1a. Aşama süreleri (üç bitmiş iş, `is.json > adim_sureleri`) [ölçüm]

İnsan bekleme (konu ve metin onayı) hariç; ajan aşamaları Claude üzerinde (yerel CPU'yu az kullanır).

| Aşama | Vice City | Saw / Hyde | Capri |
|---|---|---|---|
| `topla` (indirme + kare + sahne + analiz + döküm) | 441 sn | 201 sn (+5 hatalı koşu) | 866 sn |
| `metin` (ajan) | 42 | 55 | 43 |
| seslendir + sik + zaman + müzik | 22 | 25 | 78 |
| `kurgu` (ajan; ilk + düzeltme turları) | 279 (2 çağrı) | 527 (5) | 950 (8) |
| `kur` (render; tüm turlar) | 59 (2) | 123 (5) | 188 (8) |
| `kontrol` (tüm turlar) | 55 (2) | 79 (5) | 122 (8) |
| `paket` | 15 | 9 | 11 |
| **Toplam (insan beklemesi hariç)** | **~15 dk** | **~17 dk** | **~38 dk** |

Gözlemler:
- Süreyi en çok **ajan kurgu turları** (Saw %52, Capri %42) ve **`topla`** (Capri %38, Vice %48) belirliyor.
- Capri ve Saw'da 3–5 kurgu→render→kontrol turu döndü. Her tur ~200 sn ajan + ~35 sn render + ~25 sn kontrol.
- İlk render 28–47 sn; sonraki turlarda değişmeyen çekimler önbellekten geldiği için bazıları 3,7–7,7 sn.

### 1b. Kaynak tüketimi (Vice City kopyası) [ölçüm]

| İş | Duvar | CPU (user+sys) | En yüksek bellek |
|---|---|---|---|
| `kur` soğuk (önbelleksiz render) | 41,6 sn | 270 sn | 445 MB |
| `kur` sıcak (tüm çekimler önbellekte) | 4,2 sn | 5 sn | 367 MB |
| `kontrol` | 9,9 sn | 43 sn | 131 MB |
| `paket` (paylaşım kopyası dahil) | 11,5 sn | 92 sn | 482 MB |
| `taslak` (540x960 önizleme) | 14,6 sn | 97 sn | 367 MB |
| Kaynak başına kare sayfası (667 sn, 60 fps kaynak) | 22,5 sn | 169 sn | 136 MB |
| Kaynak başına kare analizi (aynı kaynak) | 23,5 sn | 180 sn | 125 MB |
| Kaynak başına sahne taraması (aynı kaynak) | 34–37 sn | 210 sn | 130 MB |
| Whisper dökümü, 730 sn'lik kaynak [B2 ölçümü] | 121 sn | ~1005 sn | bilinmiyor |
| `zaman` (anlatım, ~31 sn) [B2 ölçümü] | 13 sn | ~59 sn | bilinmiyor |

Disk: iş başına 324–550 MB (`kaynak/` payı Vice %74, Saw %55; Capri'nin kaynağı silinmiş, 62 MB), paket 48–74 MB [ölçüm].

**Bir videonun yük taban çizgisi [tahmin, ölçümlerden ölçeklendi]:** Vice City'nin üç kaynağı toplam 1321 sn görüntü.
- Yerel analiz: kaynak saniyesi başına ~0,84 CPU-sn → ~1100 CPU-sn.
- Whisper: ~1,38 CPU-sn/sn → ~1800 CPU-sn.
- Render zinciri (kur + kontrol + paket): ~400 CPU-sn/tur.

**Toplam ≈ 3300 CPU-sn ≈ 55 CPU-dakika** (10 çekirdekte ~5,5 dk tam makine). Bunun **~%88'i `topla`** (kaynak analizi + whisper); render küçük pay. Yani "bir video üretiminin yükü" asıl olarak kaynak dökümü ve analizinden geliyor.

Ek bulgular:
- **Öncelik yok:** motor komutları (render, whisper, ffmpeg) normal öncelikte koşuyor; `arayuz/src/motor.ts` ve `motor.sh`'de `nice`/`taskpolicy` yok [ölçüm: kod araması]. Render sırasında bilgisayar ağırlaşıyor.
- **Aynı kaynak üç kez çözülüyor:** kare sayfası, kare analizi ve sahne taraması aynı 1080p/60fps kaynağı üç ayrı ffmpeg süreciyle baştan çözüyor (~560 CPU-sn, 667 sn'lik kaynak) [ölçüm].
- **Ortam:** `~/.cache/uv`'den faster-whisper 29 Kasım'da yine kayboldu (önbellek 751 MB, paket yok). Çevrimdışıyken `zaman` adımı ve döküm düşer; çevrimiçi üretimde yeniden indirilir (gecikme). Nedeni bilinmiyor (27 Kasım'da da önbellek boşalmıştı).

---

## 2. Hız (soru 2)

| # | Öneri | Beklenen kazanç | Risk / maliyet | Büyüklük |
|---|---|---|---|---|
| H1 | **Döküm için önce YouTube'un kendi altyazısı** (`yt-dlp --write-auto-subs --skip-download`, kelime zamanlı VTT). Altyazı yoksa ya da dili uymuyorsa whisper yedek olarak kalır. | Whisper 3 kaynakta ~220 sn duvar ve ~1800 CPU-sn [B2 ölçümü, ölçekli] → ~0. Video başına CPU'nun ~%55'i [tahmin]. | Otomatik altyazı kalitesi whisper'dan düşük olabilir (ajan yalnız bağlam için kullanıyor); ağ çağrısı (aynı yt-dlp). | S |
| H2 | **Tek geçişte çözme + donanım çözücü:** kare sayfası, kare analizi ve sahne taraması tek ffmpeg sürecinde (`split`), `-hwaccel videotoolbox`. | Ölçülen: VT çözücüyle sahne taraması CPU 210 → 44 sn (**-%80**), aynı 19 sahne. Tek geçişle ~560 → ~120 CPU-sn/kaynak [tahmin]. | VT çözme duvar süresinde yavaş (34 → 72 sn); tek geçiş toplam duvar ~eşit [tahmin]. Kare sayfası çıktısı bayt düzeyinde değişebilir (görsel aynı). | M |
| H3 | **x264 `veryfast`** (crf 17 aynı) teslim render'ında. | Ölçülen kodlama: CPU 151 → 63 sn (**-%58**), dosya 51,4 → 50,1 MB, SSIM 0,993 (medium'a göre). Soğuk render ~270 → ~180 CPU-sn [tahmin]. | Kalite farkı ölçümle küçük; YouTube yeniden kodluyor. | S |
| H4 | **Kurgu tur sayısını azalt:** son bakışın ve kontrolün sık istediği düzeltmeleri (karanlık sahne, boş işaret, okunmayan panel; bkz. §3) ön kapıya ve kurgu istemine taşı. | Capri 8, Saw 5 kurgu çağrısı; her düzeltme turu ~50–230 sn ajan + ~60 sn render/kontrol. 1–2 tur azalırsa iş başına 2–5 dk [tahmin]. | İstem/ön kapı değişikliği; yanlış pozitif uyarı. | M |
| H5 | `paket`'te paylaşım kopyasını `slow` yerine `medium` ile kodla. | `paket` 92 CPU-sn'nin çoğu [tahmin: ~%40 azalır]. | Paylaşım kopyası (720p) küçük kalite farkı. | S |
| H6 | faster-whisper'ı uv önbelleğine bağımlı olmaktan çıkar (kalıcı `.venv` ya da `uv tool`). | Kaybolan önbellek yüzünden düşen/geciken `zaman` adımı olmaz. | Disk ~300 MB [tahmin]. | S |

---

## 3. Kalite: kare kare inceleme (soru 3)

Üç paket videosu (`inceleme/2026-11-27-*`) 0,5 sn arayla incelendi. Ölçümler: `blackdetect` ve `freezedetect` çalıştırıldı ama çıktı kırpıldığı için sonuçları doğrulanmadı (**doğrulanmadı**; yeniden koşulmalı). Ses -14,8 / -14,2 / -14,2 LUFS, tepe -1,4 / -1,8 / -1,9 dBTP (hepsi kural içinde) [ölçüm]. Karanlık kare oranı (10 fps örnek, ortalama parlaklık Y < 35): Vice %0, Saw %2, Capri %8; Capri'nin ilk saniyesindeki 10 örneğin 3'ü karanlık [ölçüm].

| # | Bulgu | Nerede (video @ sn) | Kanıt | Öneri | Büyüklük |
|---|---|---|---|---|---|
| K1 | **Adım sayacı "STEP STEP 1: TOWER"**: stil öneki `STEP ` ajanın "STEP 1: …" metnine ekleniyor (kesin hata) | Vice 6,5–43; Capri 4,5–44,7 | `vice-yakin.png` (üst), `cekimler.json > ayar.sayac[].metin = "STEP 1: TOWER"` | `kur.py` metin önekle başlıyorsa öneki ekleme; ya da `cekimleriKur` "STEP " önekini sayaç metninden atsın + istem | S |
| K2 | **"GTA VI" iki altyazı parçasına bölünüyor** ("TRAP IN GTA" / "VI") | Vice 1,5–2,5; Saw 2,0–2,5 | kare sayfaları | Oyun adı, kısa ad ve takma adlar `altyazi.birlestir`'e sunucu tarafından otomatik eklensin | S |
| K3 | **Kaynağa gömülü oyun altyazısı + küfür** ("Holy shit… Am I back?") videoda görünüyor | Vice 37,5–40,0 | `vice-yakin.png` (alt), `vice-39.3.png` | Döküm metninde (`dokum/*.txt`) küfür listesi taraması → kurgu ajanına "bu aralıktan kaçın" ve kontrolde UYARI; ajan istemine "gömülü altyazı/kaba söz içeren kareleri kullanma" | S–M |
| K4 | **Karanlık açılış ve uzun karanlık bölümler**; `blackdetect` sonucu doğrulanmadı, bindirmeler eşiği örtebilir [tahmin] | Capri 0–1 (ilk kare), 10,5–12,5, 24–25,5, 31,5–33; Saw 20–21 | kare sayfaları; Y<35 oranı | Kontrole UYARI ölçümü: "karanlık kare oranı" ve "ilk 1 sn ortalama parlaklık"; kare analizinde "siyah" eşiği 18 → ~35 olsun ya da ayrı "karanlık" sınıfı; ilk çekim için parlaklık ön kapı uyarısı | M |
| K5 | **İşaret dairesi boş yeri gösteriyor** (kaynak koordinatı sabit, kamera/özne hareket ediyor) | Saw 3,0–4,5 (gökyüzü) | `saw-jigsaw-01.jpg` | Son bakış (`kurgu_bak`) istemine "her işaretin içinde konu nesnesi var mı" maddesi; işaret için kare analizinden hareket varsa kısa süre (≤ 1 sn) önerisi | M |
| K6 | **Panel yazısı okunmuyor ya da altyazıyı tekrar ediyor** | Capri 12,5–13,5 (günlük kartı çok küçük); Capri 43,5–44,7 (panel = altyazı aynı cümle) | kare sayfası | Panel satırı en küçük punto (ör. 30 px) ön kapısı; panel metni o anki altyazıyla aynıysa uyarı | S |
| K7 | **Aynı görüntü iki kez** (neon yıldızlar) | Vice 3,0–4,0 ve 34–37 | kare sayfası | Özgünlük ölçümüne "yinelenen kaynak aralığı" (aynı kaynak + kt aralığı çakışması) eklensin; kasıtlıysa sorun değil | S |
| K8 | **Kaynak HUD yazısı kenarda kesik** ("TRIEVE GEAR") | Saw 39,5 | kare sayfası | Kare analizi `katman` bu kaynaklarda boş döndü: HUD tespiti için kenar bantlarına (alt/sol %15) bakan ek denetim | M |
| K9 | **Renk tekdüzeliği:** ~22 sn boyunca tek tonlu kırmızı kaynak | Saw 9,5–31,5 | kare sayfası | Özgünlük/kalite ölçümüne renk çeşitliliği (renk histogramı farkı) [tahmin: faydası belirsiz] | M |
| K10 | **Döngü kapanışı kullanılmadı** (son kare açılışa bağlanmıyor) | üçü | kare sayfaları | Marka setinde varsayılan `dongu: {sure: 0.5}` önerisi (B3'te ölçülen: son-ilk kare farkı 44 → 7,5) | S |

Düzgün olanlar: üst bant, künye ve altyazı hiçbir karede birbirini örtmüyor; altyazı ≤ 3 kelime; ses kuralları ve donma yok; kanca ilk cümlede oyun adı.

---

## 4. Aynı anda birden çok video ve aynı konudan birden çok video (sorular 1, 4, 5)

### Bugün neden tek tek?
- Sunucunun **tek yazma sırası** (`sira.ts`) her şeyi (ajan, indirme, render) sırayla yürütür.
- **Bütünlük kapısı:** ajan çalışırken korunan kökler (`isler/`, kod, ayar) değişirse sunucu kilitlenir. Ajan başka bir işin dizinine dokunursa kilit kalıcıdır. Bu yüzden ajan koşarken başka bir işin motor yazımı bugün kilit tetikler.
- **Aynı konu:** aynı adaya ikinci iş açılmıyor ("bu konu için iş zaten var"); bitmiş konu `islenen.jsonl` ile taramadan düşüyor.

### Önerilen tasarım (güvenceleri koruyarak)

| # | Öneri | Kazanç | Risk | Büyüklük |
|---|---|---|---|---|
| P1 | **Üç şerit:** (a) ajan şeridi: en çok 1 Claude ajanı; (b) ağır motor şeridi: en çok 1 (render, whisper, analiz); (c) ağ şeridi: indirmeler (yt-dlp, düşük CPU). | Bir iş ajanı beklerken diğerinin indirmesi ve render'ı ilerler. İki konu için toplam süre ~1,6× tek iş yerine 2× [tahmin; ajan ve `topla` paylaşımına göre]. | Karmaşıklık; sıra mantığı ve sürdürme. | L |
| P2 | **Bütünlük kapısı değişmeden paralellik:** motor işleri ajan koşarken korunan köklere değil, **kapı dışı bir hazırlık alanına** (ör. `~/Library/Caches/shorts-studyo/hazirlik/<iş>/`) yazar. Sonuçlar ajan koşusu yokken kısa bir "taşıma penceresinde" `isler/<iş>/`'e atomik taşınır. | Kilit modeli aynı kalır: ajan çalışırken `isler/`'e yine kimse yazmaz. | Disk (taşıma sırasında çift kopya kısa süre); taşımada çakışma. | M–L |
| P3 | **İnsan kapıları aynen:** her konu kartı ayrı "Bu konuyla devam" tıklaması; her metin ayrı "Onayla ve üret". Toplu onay ya da kuyruk sıralamasıyla kapı atlama YOK. Ücretli ses yalnız o işin metin onayından sonra. | Güvence korunur. | — | — |
| P4 | **Aynı konudan çoklu video (on/off ayar):** `ayar.json > uretim.ayni_konu_en_cok` (varsayılan 1 = kapalı; açıkken 2–3). İkinci iş aynı adaydan açılır. **Paylaşılanlar:** kaynaklar, döküm, kare sayfaları, analiz (`topla` içerik önbelleği; ikinci iş ölçülen B2 değeriyle ~1 sn). **Ayrışanlar:** metin (ajana önceki işin onaylı metni "tekrarlama" diye ve zorunlu farklı bir **açı** verilir: nasıl bulunur / lore-teori / kanıt incelemesi), kurgu kalıbı üçlüsü (27 birleşimden kullanılmamışı), müzik, ilk 3 sn. | İkinci video için `topla` ~0 (önbellek) [B2 ölçümü]; yalnız ajan + ses + render (~8–15 dk) [tahmin]. | **YouTube "tekrarlı / özgün olmayan içerik" riski** (`beyin/04-kanal.md`): aynı görüntüden iki video. | M |
| P5 | **Tekrar korumaları (P4 için ön kapı):** iki işin kullandığı kaynak aralıklarının çakışması ≤ %50 (kt aralıkları ölçülür); kanca ve ilk 3 sn farklı; özgünlük ucu benzerlik uyarısı; yayın aralığı önerisi (aynı konunun ikinci videosu en az birkaç gün sonra; kullanıcı kararı). | Riski ölçülebilir kılar. | Kural fazla sıkıysa ikinci video çıkmaz. | M |
| P6 | **Varyant ile yeni video ayrımı:** kanca varyantı (aynı gövde, farklı açılış; mevcut) A/B testi içindir; P4 ise farklı metinli ayrı video. Arayüzde ayrı düğmeler. | Kafa karışıklığı azalır. | — | S |

Soru 5 (hem çoklu konu hem aynı konudan çoklu): P1 + P4 birlikte. Şerit sınırları değişmez (en çok 1 ajan, 1 ağır motor); fazlası kuyrukta bekler.

---

## 5. Sistem yükü (soru 6)

Taban çizgisi: video başına ~55 CPU-dakika, ~%88'i `topla` [tahmin, §1b]. En yüksek bellek ~0,8 GB (x264). Disk iş başına 0,3–0,55 GB.

| # | Öneri | Beklenen etki | Risk / maliyet | Büyüklük |
|---|---|---|---|---|
| Y1 | H1 (YouTube altyazısı) | Video başına CPU'nun ~%55'i [tahmin] | §2 | S |
| Y2 | H2 (tek geçiş + VT çözücü) | `topla` analiz CPU'su ~-%75–80 [ölçüm: sahne -%80; tek geçiş tahmin] | Duvar süresi biraz artabilir | M |
| Y3 | H3 (x264 veryfast) | Render CPU ~-%35 [tahmin; kodlama -%58 ölçüm] | Küçük kalite farkı | S |
| Y4 | **Eşzamanlılık sınırı** (P1: 1 ajan + 1 ağır motor) | Paralel üretimde CPU iki katına çıkmaz | — | (P1 içinde) |
| Y5 | **"Sessiz kip" ayarı:** motor süreçlerini macOS arka plan önceliğinde koştur (`taskpolicy -c background`; işler verimli çekirdeklere kayar). Varsayılan en azından `nice`. | Ölçülen: render 45 → 147 sn (**3,3× yavaş**), CPU zamanı da arttı (user+sys 544 sn; verimli çekirdekler yavaş). Ön plan uygulamaları performans çekirdeklerini serbest bulur [tahmin: tepki iyileşir, ölçülmedi]. | Üretim belirgin yavaşlar: yalnız "arka planda üret" seçeneği olarak. `nice` boş makinede kodlamayı yavaşlatmadan önceliği düşürür [tahmin; ölçümlerin hepsi `nice` ile yapıldı, `nice`'sız karşılaştırma yok]. | S |
| Y6 | **Disk:** kaynak saklama eşiği (bugün ≥ 5 GB boş) korunur; bitmiş ve yayınlanmış işlerde kaynak + render önbelleği bakım ekranından tek tıkla temizlenir; `inceleme/muzikli-kopyalar` (180 MB) gibi elle kopyalar raporlanır. | İş başına ~0,4 GB geri kazanılır [ölçüm: kaynak payı]. | Kaynak silinince tek çekim/varyant yapılamaz (mevcut kural). | S |
| Y7 | faster-whisper'ı kalıcı ortama al (H6) | Önbellek kaybında yeniden indirme/çevrimdışı hata yok | Disk | S |

---

## 6. Benzer ek iyileştirmeler (soru 7)

- **Kaynak kesitini indirme:** yalnız gerekli aralığı indirmek (`yt-dlp --download-sections`) indirme ve analiz yükünü azaltır. Ama ajan easter egg anını kaynakların tamamından buluyor, o yüzden ancak döküm/altyazıdan an bulunduktan sonra uygulanabilir [tahmin, M].
- **Ajan modeli/bütçesi:** düzeltme turlarında (`kurgu_duzelt`) daha hızlı model seçimi zaten ayarlanabilir (`/api/ajan/modeller`). Tur sayısını azaltmak (H4) daha etkili [tahmin].
- **Taslak önizlemeyi metin onayından sonra otomatik:** insan ilk renderi beklemeden taslak görür. Taslak 14,6 sn ve 97 CPU-sn [ölçüm]. Ücret yok, render yükü ekler.
- **Kapak karesi seçimine karanlık eleme** (K4 ölçüsüyle). Kapak adayları zaten siyah/bulanık eliyor; eşik K4 ile hizalansın.
- **Üretim bildirimi:** uzun işlerde bitiş ya da kapı bekleme bildirimi (yerel), kullanıcı beklemesini kısaltır [tahmin].
- **Ön kapıda "görsel tekrar" ve "karanlık açılış"** ölçümleri (K4, K7) özgünlük ekranına da yazılsın.

---

## 7. Önerilen sıra

1. **Hemen, küçük ve kesin:** K1 (STEP STEP), K2 (GTA VI bölünmesi), H6/Y7 (whisper ortamı), Y5'in `nice` kısmı.
2. **Yükü en çok azaltan:** H1 (YouTube altyazısı) → H2 (tek geçiş + VT) → H3 (x264 veryfast) → H5.
3. **Kalite ön kapıları:** K4 (karanlık), K3 (küfür/gömülü altyazı), K6 (panel), K5 (işaret), K10 (döngü varsayılanı); ardından H4 (tur azaltma) ölçülür.
4. **Paralel üretim:** P2 (hazırlık alanı) → P1 (şeritler) → P4 + P5 (aynı konudan çoklu, açık/kapalı) → P6.

## 8. Kullanıcıya sorulacak kararlar

1. **YouTube otomatik altyazısını döküm kaynağı olarak kullanalım mı?** Whisper yalnız yedek kalır. (Yük ~%55 azalır; döküm kalitesi biraz düşebilir.)
2. **Teslim render'ında x264 `veryfast`'a geçelim mi?** (Ölçülen CPU -%58, kalite farkı çok küçük.)
3. **"Sessiz kip" (arka plan önceliği) olsun mu, varsayılan ne olsun?** Seçenekler: varsayılan `nice` + isteğe bağlı sessiz kip (3,3× yavaş) / hep normal.
4. **Paralel üretimde sınırlar:** aynı anda en çok 1 ajan + 1 ağır motor uygun mu? (Claude kullanımı ve CPU için önerilen.)
5. **Aynı konudan birden çok video:** varsayılan kapalı; açıkken en çok kaç (2 mi 3 mü)? Kaynak aralığı çakışma sınırı %50 uygun mu? Aynı konunun ikinci videosu için yayın aralığı önerisi olsun mu?
6. **Paralellik için bütünlük kapısı:** "hazırlık alanı + taşıma penceresi" (güvenlik modeli aynı) tasarımı onaylanıyor mu? Kapı izin listesini genişletmek gibi alternatifler güvenliği zayıflatır, önerilmez.
7. **Kalite:** kaynakta gömülü küfürlü altyazı (K3) kesin ret mi olsun, yoksa uyarı mı? Döngü kapanışı (K10) varsayılan açılsın mı?
8. **Disk:** yayınlanmış işlerin kaynakları kendiliğinden temizlensin mi, yoksa yalnız bakım ekranından elle mi?

## 9. Kullanıcının kararları (2026-11-30)

1. YouTube otomatik altyazısı döküm kaynağı olsun, Whisper yedek: **evet**.
2. Teslim render'ı x264 `veryfast`: **evet**.
3. Öncelik: varsayılan `nice` + isteğe bağlı sessiz kip (Ayarlar): **evet**.
4. Paralel üretim sınırı: aynı anda **1 ajan + 1 ağır motor**.
5. Aynı konudan çoklu video: **en çok 3**, varsayılan kapalı. Amaç kopyaları yüklemek değil, **en iyisini seçmek**. Bu yüzden ayrışma kuralları en iyiyi bulmaya hizmet etmeli; yayın aralığı önerisi gerekmez.
6. Hazırlık alanı + taşıma penceresi tasarımı: **onaylandı**.
7. Kaynakta gömülü küfürlü altyazı: **kesin ret**. Döngü kapanışı: **varsayılan açık**.
8. YouTube'a yüklenmiş işlerin kaynakları: **kendiliğinden silinsin** (paket kalır).
