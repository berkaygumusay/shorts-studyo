> 2026-11-30'da SliverStudio'dan taşındı; kurallar birebir. Kaynaktaki farklı sürümlere ait tarifler ve karar geçmişi korunmuştur.
>
> Taşıma notu: Ortak Cartesia komutu `python3 animasyon/araclar/tts_cartesia.py <bölüm> --voice <id> --lang tr`, bölümün `script/onay.json` kaydını ses üretiminden önce doğrular. Kaydın metin özeti, `script/narration.json` ve varsa `script/say.json` girdilerine bağlıdır. [Onay kaydı](../../hatlar/animasyon.md#json-girdileri)

> **2026-12-04 sapma (Shorts Stüdyo, kullanıcı onayı):** Stüdyo'da üretilen yeni bölümlerde §2'deki künye, §7'deki yazı bloğu ve rakel, §2'deki kapanış logosu ve kapak başlığı güvenilir bindirmede ortak kodla çizilir. Renk ve yazı tipi onaylı stil paletinden ve izinli yazı tipi listesinden gelir; stile özgü blok malzemesi yoktur. Ajan yalnız sahneyi çizer. Ayrıntı: `docs/api-v3.md` §4.24 Plak Arkası ve `kararlar.md` (2026-12-04). Aşağıdaki kurallar başka her konuda geçerlidir.

# Güncel video üretim kılavuzu — "Plak Arkası" (@plak.arkasi) (v1, 2026-11-16)

Bu dosya, seri için bugüne kadar alınan bütün üretim kararlarını tek yerde toplar. Yeni bir bölüme başlamadan önce baştan sona okunur. Adım adım sıra için SliverStudio kaynak belgesi `workflow/sarki-bolumu.md` (salt okunur), ayrıntılı kurallar için aşağıdaki bağlantılar kullanılır. Kılavuz ile başka bir belge çelişirse **bu kılavuz ve en yeni tarihli karar** geçerlidir; çelişki görülürse eski belge düzeltilir.

Referans bölüm: `kanallar/plak-arkasi/bolumler/s003-hotel-california/` (v6). Hesabın tek odağı bu seridir. Eski bilgi videoları ve belgeleri SliverStudio’nun `arsiv/` dizinindedir (yalnız kayıt).

---

## 0. Genel kurallar: Hotel California'dan öğrenilenler (her bölümde geçerli, 2026-11-16)
Kullanıcı HC'de bunları tek tek düzeltti; aynı hata başka bölümde tekrarlanmaz. Brief bu listeyi agent'a aynen verir, ana oturum teslimde madde madde kontrol eder.
| # | Kural | Neden (HC'de ne oldu) |
|---|---|---|
| G1 | **Anlatım tek bir hikâye çizgisi izler:** başlık → tarihçe → şarkının hikâyesi → anlamı → kapanış. Konudan konuya atlanmaz. | v1: anlam → yapılış → hikâye → ödül arasında gidip geliyordu ("daldan dala atlıyor"). |
| G2 | **Gerçek cümle, sıcak dil:** her cümlenin yüklemi var; künye/etiket/manşet dili yok ("Müzik: Felder.", "1977'de ABD'de 1 numara." gibi). Anlatır gibi, merak ettiren. Ekran başına birbirine bağlanan iki tam cümle, ≤ 16 kelime. | v6 cümleleri "manşet gibi, duygusuz ve yapay". |
| G3 | **Yazı altta sabit blokta** (x 40–1040, y 1400–1680, her ekranda aynı yer, opak koyu zemin; punto cümle başına: 54–64 px arasında o cümlenin satırlarının blok genişliğine sığdığı en büyük punto, hiçbir zaman < 50 px; künye boşluğu kuralı her cümleye uygulanır — 2026-11-17 toplu render'dan beri, önce tek punto 52–54 px). Görüntünün ana öğeleri bloğun üstünde (y ≈ 180–1390) kesintisiz; y 180'in üstünde önemli bir şey olmaz (Instagram'ın üst arayüzü). Yazı x 940'ın sağına geçmez (sağdaki beğen/yorum/paylaş sütunu y ≈ 1200'den aşağı, x ≥ ≈ 958); bloğun zemini o sütunun altına uzanabilir. | v6 şeridi "görselleştirmenin ortasına düşüyor"du; telefonda detay ~16 px kalıyordu. 2026-11-17: Reels önizlemesinde blok fazla yukarıda, görüntü alanı küçük kaldı → blok 164 px indi (eski y 1236–1516). |
| G4 | **Bloğun altı sakin:** y > 1680'de (Instagram'ın kullanıcı adı/açıklama satırlarının altı) büyük parlak şekil, önemli öğe, parça parça kesilmiş nesne (kemer, güneş) bırakılmaz; düz zemin ya da hafif doku. | v7: kapakta geniş parlak yol konisi, çan sahnesinde kemer/güneş parçası. |
| G5 | **Sonda döngü yok, sönme var:** kapanış satırı okunduktan sonra ekran yavaşça koyu zemine söner; sönmenin bittiği vuruşta (`fade.to`) seri logosu ½ vuruşta belirir ve **~2 sn tam görünür kalır** (2026-11-18: film son ölçüsünden sonra `narration.json fade.tail_beats` tam vuruş uzar — tempoya göre seçilir, tam görünür süre ~1,8–2,2 sn; s002–s004'te 2 vuruş; plağın parıltısı kaymaya devam eder, logo donmaz). Sönmede parlak bir öğe en son kapanıp göze batmaz; sönmeden hemen önce başlıksız/boş ara kare kalmaz. | Kullanıcı kararı; v7'de alttaki parlak yol şeritleri en son kapanıyordu. 2026-11-18 telefon testi: logo ~0,4 sn tam görünüyordu, kullanıcı daha uzun kalsın dedi. |
| G6 | **Anlatım sığmazsa film bir iki ölçü uzar**, metin manşete çevrilmez. Okuma kuralı gevşetilmez. | v6'da sığdırmak için cümleler kısaltılınca manşet dili çıktı. |
| G7 | **Okuma süresi senaryo aşamasında hesaplanır** (`gen_lines` bütçe raporu) ve film kodu ondan sonra yazılır. | v6'da 17 cümlenin 67 sn istediği render'dan sonra fark edildi. |
| G8 | **Zamanlar sesten ölçülür:** kullanıcının ya da internetin verdiği söz zaman damgaları ses dosyasıyla karşılaştırılmadan kullanılmaz. | Bohemian için verilen damgalar dosyayla örtüşmedi (dosyada ilk ses 2,05 sn, balad ~51 sn). |
| G9 | **Teslim kodlaması** referans `build.sh`'teki gibi: BT.709 sınırlı aralık, hassas swscale bayrakları, edit list yok, **B-kare yok (`-bf 0`)**, renk etiketi + yalnız anlatım sesi + blackdetect (sönme penceresi hariç) + freezedetect denetimi. Ses AAC olarak **önce ayrı (ADTS) kodlanır, sonra kopyalanarak** videoyla birleştirilir (`animasyon/araclar/pa/voice_mux.sh`). `build.sh` denetler: video `start_time` = 0 ve ilk kareler 0, 1/30, 2/30, 3/30 (A/V koruması); `voice_mux.sh` başlangıcı 0 olmayan videoyu ve mux sonrası kayan zaman damgalarını reddeder. | Araştırmada bulundu; bayraksız dönüşüm renkleri 1–3 ton kaydırıyordu. 2026-11-17 (ölçüldü): edit list olmadan x264 B-kareleri ilk görüntüyü 2 kare (0,0667 sn) geç gösteriyordu; AAC mux içinde kodlanınca da muxer kareleri +21,3 ms kaydırıyordu → görüntü sesin gerisindeydi. |
| G10 | **Kontrol açığı kapatılmaz, kontrol gevşetilmez:** `pass:true` yalnız güvenli alandan muaf; bir öğe başka şeyin altında kalıp görünmüyorsa film `TEXTS`'te onu bildirmez. Agent bir kontrolü değiştirirse NOTES'ta yazar, ana oturum gözden geçirir. | textcheck `pass` metinleri çakışmadan da muaf tutuyordu. |
| G11 | **Şarkı sözü ne ekranda ne dosyada:** `marks.json` yalnız imge kimliği + saniye. Şarkının sözsüz girişi yoksa anlatım vokalin üstünde akar; söz yine yazılmaz. | Kural; Bohemian a cappella başlıyor. |
| G12 | **Bitirmeden önce:** film tam hızda izlenir (ya da 0,2 sn şeritlerle gözden geçirilir), şarkılı önizleme yerelde üretilir; ayrı agent bağımsız fact-check yapar. | HC'de bu adımlar birkaç tur atlandı. |
| G13 | **Yazı okunduğu kadar kalır.** Blokta aynı anda tek cümle durur; okuma süresi dolunca bir sonraki cümle onun yerine gelir (ekran sonunu beklemez). Okuma süresi = harf (boşluksuz) / 15 + 1,5 sn, tamamen basıldıktan sonra (`readcheck` kuralı; tek kaynak). Ekranda kalma ≤ okuma süresi × 1,3 (bir sonraki vuruşa yuvarlanır). Cümleler arasında yazısız ölü boşluk bırakılmaz. `gen_lines` SHORT ve LONGHOLD ile denetler. | Kullanıcı: "yazılar ekrana geldikten sonra çok uzun süre kalıyor". Ölçüm: 1. cümleler gereğinin 1,3–2,2 katı (13,6 sn'ye kadar) ekrandaydı. |
| G14 | **Her cümleye kendi görüntüsü, her ölçüye bir olay.** Cümle değişince kadraj ya da sahne de değişir (60 sn'lik filmde ≥ 10–12 farklı görüntü). Bir kadrajın içinde en geç her ölçüde (~3,3 sn) görünür bir olay olur (giriş, hareket, ışık, kamera). Aynı afiş/sahne iki ölçüden uzun tekrar edilmez. `animasyon/araclar/pa/motioncheck.py` denetler: durağan aralık ≤ 3,5 sn, durağan pay ≤ %20, 7 sn önceki kareden ≥ %20 fark. | Kullanıcı: "aynı sahne çok uzun süre ekranda, çok daha fazla animasyon yapılabilecekken sayısı azalıyor". Ölçüm: Bohemian %45 durağan, 61 sn'de 5 görüntü; HC %23, 9 görüntü. |
| G15 | **Seslendirme (s004'ten).** Her cümle ayrı seslendirilir: `python3 animasyon/araclar/tts_cartesia.py <bölüm> --voice <id> --lang tr` → `audio/voice/<id>.wav`, `dur.json`, `words.json` (önbellekli; aynı metin ikinci kez ücretlenmez). Okunan metin onaylı metindir; ekrandaki sayı/kısaltma okunuşu farklıysa satıra `say` yazılır ("1971" → "bin dokuz yüz yetmiş bir"). Cümle sesiyle aynı vuruşta gelir; ekranda max(ses + 0,3 sn, G13 okuma süresi) kalır; sonraki cümle bir sonraki vuruşta. Sesler arasında üst üste binme yok. `final.mp4` yalnız anlatım sesini taşır (müzik/şarkı/efekt yok); şarkıyla önizleme yalnız yerelde (`preview/`). Ses değiştirmek = bütün bölümü yeniden seslendirmek (bölüm içinde tek ses). | Kullanıcı kararı 2026-11-17: Cartesia'nın en yeni Sonic modeli (3.6, Türkçe `tr`). |

## 1. Belge haritası
| Konu | Dosya |
|---|---|
| Adım adım akış (14 adım, kim ne yapar) | SliverStudio kaynak belgesi `workflow/sarki-bolumu.md` (salt okunur) |
| Seri kuralları (telif, ses, senkron) | `kanallar/plak-arkasi/marka/kimlik/SARKI-HIKAYELERI.md` |
| Anlatı şablonu v3 (başlık → tarihçe → anlam → kapanış) | `kanallar/plak-arkasi/marka/kimlik/ANLATI-SABLONU.md` |
| Şarkı başına tema/tür analizi ve stil seçimi | `kanallar/plak-arkasi/marka/kimlik/sarki-analizleri.md` |
| Seri künyesi ölçüleri (tek kaynak) | `kanallar/plak-arkasi/marka/kimlik/seri.json` |
| Giriş afişleri (her şarkının açılış karesi) | `kanallar/plak-arkasi/marka/kimlik/giris/<şarkı>/` |
| Vuruş haritası aracı | `animasyon/araclar/pa/songsync.py` (ses venv'i, [araç kullanımı](../../../animasyon/araclar/pa/README.md)) |
| Üretim agent'ı brief şablonu | [Üretim ajanı brifi](#üretim-ajanı-brifi) + bu kılavuzun §9'u |
| Model/reçete deneyi | SliverStudio kaynak belgesi `research/opus-kalite-playbook.md` (salt okunur) |
| Öğrenilenler | [Öğrenilenler](#öğrenilenler) (SliverStudio `learnings.md` özeti) |

## 2. Seri kimliği
- **Her şarkının kendi çizim stili ve paleti vardır.** Ortak sabit şablon yok; stil, şarkının tür ve temasından seçilir (biçim = içerik). Mevcut seçimler:
  - Hotel California → `silkscreen-poster`
  - Bohemian Rhapsody → `art-deco`
  - Yesterday → `watercolor`
- **Giriş afişi:** her şarkı için önce bir giriş sayfası (tek kare afiş) yapılır. Videonun açılış karesi bu afiştir; kapak aynı sahneden ayrı çizilir (aşağıda). Afişin kodu bölüm klasörüne kopyalanır ve bölümün başlangıç kodu olur.
- **Ortak künye:** "PLAK ARKASI · No. 00X", **yazı bloğunun içinde, alt kenarında** (ortalı, küçük ve sönük harf aralıklı büyük harf; cümlelerle arasında boşluk kalır). Üstte künye şeridi yok, görüntünün üstü açık (kullanıcı kararı 2026-11-17: üstteki şerit görüntüyü kapatıyordu). Ölçüler `kanallar/plak-arkasi/marka/kimlik/seri.json`'dan okunur (render sunucusu yalnız bölüm klasörünü sunduğu için `gen_lines.mjs` dosyayı `script/series.json` olarak kopyalar). Her stil künyeyi kendi mürekkebiyle basar, yeri ve boyutu sabittir.
- **Kapak (2026-11-18):** film karesi değildir, ayrı çizilir: `src/cover.js` (`index.html?cover=1`, tek başına `sh build.sh cover`). Sahne, stil, renk ve yazı tipleri filmin açılışıyla aynıdır; **yazı bloğu, çerçevesi ve künye kapakta olmaz**, sahne blok yerine karenin dibine kadar gerçekten devam eder (kodla: zemin, yol, sahne önü, duvar, merdiven; dikey esnetme, kopyala-yapıştır, düz dolgu, görsel kırpıp büyütme yok). Şarkı adı filmin açılışındakinden ~%10 büyüktür, sanatçı · yıl orantılı büyür; yazı yanlardan ≥ 60 px içeride kalır (kâğıt kenarlı afişte kâğıt kenarından). Instagram profil ızgarası 3:4 kırpar (y 240–1680): başlığın tamamı bu bantta, üstten ≥ ~50 px payla okunur, ana imge bandı doldurur, bandın altında yarım kalan önemli nesne olmaz. Kapakta altyazı, yeni metin, sayı ya da şarkı sözü yoktur. **Filmin ilk karesi kapak için değiştirilmez.**
- **Kapanış (v7, kullanıcı kararı; logo 2026-11-17, süre 2026-11-18):** döngü yok. Kapanış cümlesinden sonra ekran yavaşça koyu zemine söner; sönmenin bittiği vuruşta (`fade.to`) koyu zemin üstünde seri logosu (plak + PLAK ARKASI yazısı) ½ vuruşta belirir ve **~2 sn tam görünür kalır** (`narration.json fade.tail_beats`, s002–s004'te 2 vuruş); film onunla biter (G5, §11).

## 3. İçerik, telif ve ses kuralları
- Şarkıdaki yerler, nesneler ve adlar birebir gösterilir (tabelada gerçekten HOTEL CALIFORNIA yazar). Yayın sorumluluğu kullanıcıdadır.
- **Şarkı sözü ekrana yazılmaz, Türkçeye çevrilmez.** İmgeler kendi cümlelerimizle anılır ("aynalar, şampanya").
- **Müzik üretilmez.** s004'ten itibaren `publish/final.mp4`'teki tek ses Türkçe anlatım sesidir (Cartesia Sonic 3.6, `animasyon/araclar/tts_cartesia.py`); şarkı, müzik, efekt yok (ffprobe ile doğrulanır). s002/s003'e de 2026-11-17'de eklendi (görüntü değişmeden; `animasyon/araclar/pa/voice_mux.sh`). Kullanıcı şarkıyı Instagram'da kendi kütüphanesinden ekler ve iki sesin seviyesini orada ayarlar.
- **Ses dosyası:** kullanıcı verir (Instagram'daki kayıtla aynı sürüm, aynı süre). `kanallar/plak-arkasi/bolumler/<ep>/audio/` altında yalnız analiz ve yerel önizleme için durur; `.gitignore`'da, hiçbir yere yüklenmez. Korsan/dönüştürücü sitelerden indirilmez. Söz zaman damgaları kullanıcıdan ya da LRCLIB'den alınır; dosyalara söz metni değil, yalnız imge kimliği + saniye yazılır (`audio/marks.json`).
- Şarkılı önizleme yalnız `preview/` altında tutulur, `publish/`'e girmez.
- Instagram'a yayın yalnız kullanıcının açık onayıyla.

## 4. Anlatım (video senaryosu)
Kaynak: `kanallar/plak-arkasi/marka/kimlik/ANLATI-SABLONU.md` (v2.1 + v6 yerleşimi). Seslendirme açık (2026-11-17, s004'ten): her cümle ayrı seslendirilir (`audio/voice/<id>.wav`, `dur.json`, `words.json`); yazı ekranda altyazı olarak kalır. Ayrıntı: §0 G15.

**Dört bölüm, sabit sıra**
1. **Başlık:** merak uyandıran giriş, ilk 2 sn'de ekranda ("Bu şarkı, Kaliforniya'ya yazılmış bir güzelleme değil.").
2. **Tarihçe:** kısa künye, tam cümlelerle ("Eagles, Hotel California'yı 1976'da yayımladı."); en fazla bir ekran. Yazar adları `caption.md`'ye.
3. **Anlam:** önce şarkının hikâyesi kendi cümlelerimizle (kim, nerede, ne oluyor), sonra ne anlattığı; son anlam ekranı sanatçının kendi yorumudur. Arkada bu imgeler görselleştirilir.
4. **Kapanış:** tek satır, düşündüren kısa son ("Girmek kolay. Ya çıkmak?"); ardından sönme ve seri logosu (~2 sn tam görünür, G5).

**Ekran yapısı**
- Ekran = aynı görüntünün sürdüğü süre, normalde 3 ölçü (~9,8 sn; en uzun metinli ekran 4). Her ekranda **iki tam cümle**, birbirine bağlanan (paragraf gibi akar). Manşet/etiket dili yok, her cümlenin yüklemi var (kullanıcı geri bildirimi: v6 cümleleri "manşet gibi, duygusuz ve yapay").
- **Yerleşim (v7; blok yeri 2026-11-17):** altta sabit yazı bloğu (y 1400–1680, bütün ekranlarda aynı yer). 1. cümle üst yarıda, 2. cümle okunduktan sonra alt yarıda; ikisi ekran sonuna kadar kalır. Görüntü bloğun üstünde (y ≈ 180–1390) kesintisiz (kullanıcı: v6 şeridi "görselleştirmenin ortasına düşüyor"); sahneler bu yüksek alanı gerçekten doldurur (zemin/yapı aşağı uzar, ana nesne büyür), eski çizim yalnız kaydırılmaz.
- Cümle ile o anki görüntünün birebir eşleşmesi gerekmez; yalnız anlam bölümünde arka plan anlatılanı gösterir.

**Metin kuralları**
- Cümle ≤ 16 kelime, ekranda ≤ 3 satır (54 px; 76 harfi aşan cümle 2 satıra sığmaz — kullanıcı kararı 2026-11-17, s004).
- **Okuma süresi:** her satır, tamamen basıldıktan sonra ≥ karakter/12 + 1 sn ekranda kalır (`readcheck`; `gen_lines` aynı kuralı `READ_MARGIN=1.0` ile uygular). Sığmazsa önce detay kısaltılır, sonra bağlayıcı; okuma kuralı gevşetilmez.
- Sayılar yalnız tarihçede (yıl, liste sırası). Ek bilgiler (ödül, demo adı, kayıt ayrıntısı) `publish/caption.md`'ye "Biliyor muydunuz?" maddeleri olarak gider.
- Her cümlenin `facts` alanı dolu. Şarkının kendi içeriği için kaynak şarkının kendisidir (`kind: "song_content"`). Yorum, tarih, künye için ≥ 2 bağımsız kaynak; tek kaynaklı bilgi ekrana girmez (istisna yapılırsa `facts.json` notunda yazılır).
- Alıntı bir kişiye ancak kaynaklar aynı kişiyi gösteriyorsa atfedilir; kaynaklar ayrışıyorsa "grup" denir, yıl yazılmaz (ör. "yüksek hayatın yorumu").
- **Bağımsız fact-check:** araştırmayı yapan agent'tan ayrı bir agent her ekran cümlesini yeniden doğrular ve ifade önerir; senaryo onaydan önce bu adımdan geçer.

## 5. Zamanlama ve şarkı senkronu
- **Tek zaman kaynağı `timeline.json`.** Kod saniye yazmaz; her şey (ölçü, vuruş, kesir) ile okunur. Harita değişince `sh build.sh` her şeyi yeniden zamanlar.
- **Gerçek vuruş haritası zorunlu** (geçici sabit BPM yalnız ses dosyası yokken, `"provisional": true` ve kullanıcıya söylenerek):
  ```bash
  nice -n 15 <ses-venv>/bin/python animasyon/araclar/pa/songsync.py kanallar/plak-arkasi/bolumler/<ep> --marks audio/marks.json --bars 16 --flash 70
  ```
  Taşıma notu: Önceki ses venv'i bu worktree'de bulunmuyor. `<ses-venv>`, `librosa`, `numpy` ve `soundfile` içeren yerel sanal ortamın yoludur.

  Çıktı: `beats[]` (kayan tempo korunur), `downbeats[]` (4/4; faz bas enerjisiyle seçilir, akor değişimiyle doğrulanır), `song_start`, `vocal_in`, `lyric_marks[]`, `preview/beat_flash.wav` (her vuruşta tık).
- **Segment: şarkının sözsüz girişi.** Anlatım vokal girmeden biter (Hotel California: 16 ölçü, 0–52,06 sn, vokal 51,6 sn). Videonun 0. saniyesi bir ölçü başıdır; kullanıcı Instagram'da şarkıyı en baştan başlatır.
- Her hareket ve her satırın başı/sonu bir vuruş ya da yarım vuruşa oturur: `python3 animasyon/araclar/pa/beatcheck.py EP --map timeline.json --sub 2` exit 0.
- Ekran değişimleri ölçü başlarında; ekranın 3. ölçüsünün başında görüntüde bir olay olur (kamera adımı, ışık, kayıt kayması) ki ekran sonu boş kalmasın.
- Instagram'daki kayma ölçülene kadar hareketler ±0,1 sn'ye toleranslıdır (tek karelik sert kesimlere anlam yüklenmez).

## 6. Görsel kurallar
- Stilin `STYLE.md` kuralları `STYLE_CHECK.md`'de kontrol edilebilir maddelere çevrilir; bilerek esnetilen kural orada yazılır (ör. silkscreen'de %85 üst baskı şeritler).
- **Biçim = içerik:** sahne metaforu ortamın kendisiyle kurulur (Hotel California: çıkış kapısının açılış afişinin baskısı olması = döngü = "çıkış yok").
- Her sahnenin ana nesnesi yazı bloğunun üstünde durur (y ≈ 180–1390; ayakları/tabanı bloğun içine kesilmez). Sağ alt köşede (x ≥ ~958, y ≥ ~1200) yüz ya da ana nesne bırakılmaz: Instagram'ın düğme sütunu orada. Başlık ekranında altyazı gökyüzüne, başlığın altına basılır; afişin kapısı ve güneşi açık kalır.
- Telefon testi: her kare 375 px genişlikte okunmalı; nesneler ilk bakışta tanınmalı (ayna sahnesi dersi: kırpılmamış masa + çerçeveli tavan aynasında ters yansıma, yansıma bir vuruş geç).
- Format 1080×1920, 30 fps; güvenli alan x 60–940, y 180–1700 (2026-11-17'den beri; eski y 260–1500). Instagram örtüsü (film pikseli): üst arayüz y ≈ 0–171; sağ düğme sütunu y ≈ 1200'den aşağı, x ≥ ≈ 958; kullanıcı adı/ses/açıklama satırları y ≈ 1745'ten aşağı.

## 7. Yazı bloğu (v7) ve eski altyazı şeridi (v6)
**v7 (geçerli):** opak koyu mürekkep blok (PAL.near), x 40–1040, y 1400–1680 (2026-11-17'den beri; önce y 1236–1516), bütün ekranlarda aynı yer; künye taban çizgisi y 1654 (`seri.json`: inset 26, gap 14). Blokta aynı anda tek cümle (G13), ortalı, ≤ 2 satır (s004'te ≤ 3). **Punto (2026-11-17):** her cümle 54–64 px arasında kendi satırlarının sığdığı en büyük puntoyu alır (ör. s002: 10 cümle 64 px, uzun satırlı s2a 54 px; s003: 64/58/56/54); asla < 50 px; künye boşluğu (gap 14) her cümleye uygulanır. s004 (IM Fell, 3 satır) tek punto 55 px; cümle içindeki rakamlar dik (lining) basılır — IM Fell'de yalnız eski stil rakam olduğu için rakamlar Cinzel'le. Kapanış satırı 80–84 px. Her cümle kendi yarısında bir rakel çekişiyle basılır; ekran değişiminde tek rakel bütün bloğu geçer. Sönme: sayfa yatay mürekkep şeritleriyle (basamaklı, gradyansız) koyu zemine kapanır; ardından seri logosu belirir ve ~2 sn tam görünür kalır (G5).

**v6 (eski, `script/v6/`):**
- **Üst şerit:** ana cümle, 58 px (başlık ekranında 50, döngüde 84), vurgu kelimesi şeftali.
- **Alt şerit:** tek cümle; detay kâğıt rengi 46 px (başlıkta 42), bağlayıcı şeftali etiket 50 px (başlıkta 44, döngüde 56).
- **Değişim:** bağlayıcının vuruşunda küçük bir rakel alt şeridi yarım vuruşta soldan sağa geçer: önünde eski cümle, arkasında yeni. Ekran değişiminde tek rakel bütün yığını geçer.
- Şeritler %85 üst baskı mürekkebi: alttaki resim seçilir, kontrast ≥ 7,5:1.
- `TEXTS(t)` tam olarak görünen metni bildirir (readcheck/textcheck buna dayanır).
- **Sert kısıt:** bir satırın bitişi, onu değiştiren baskının başlangıcına eşit olmalı (sonraki alt cümle, sonraki ekran ya da kapanış başlığı); değilse film yüklenirken hata verir. `narration.json` düzenlenirken buna dikkat edilir.

## 8. Kontroller (teslimden önce hepsi exit 0)
```bash
node kanallar/plak-arkasi/bolumler/<ep>/tools/gen_lines.mjs
node animasyon/araclar/pa/textcheck.mjs kanallar/plak-arkasi/bolumler/<ep>
python3 animasyon/araclar/pa/beatcheck.py kanallar/plak-arkasi/bolumler/<ep> --map timeline.json --sub 2
python3 animasyon/araclar/pa/factlint.py kanallar/plak-arkasi/bolumler/<ep>
python3 animasyon/araclar/pa/motioncheck.py kanallar/plak-arkasi/bolumler/<ep>          # render'dan sonra (build.sh içinde)
# animasyon/lemo-opuscar içinden:
node core/render/readcheck.mjs ../../kanallar/plak-arkasi/bolumler/<ep> --size 1080x1920
```
- `gen_lines.mjs` ayrıca **taslak okuma bütçesi** yazar: her ekran için süre, üst cümlenin ve art arda gelen alt cümlelerin gerektirdiği süre (`← SIĞMIYOR` uyarısı) ve toplam. Film kodundan önce, senaryo yazılırken çalıştırılır.
- `textcheck`: güvenli alan x 60–940, y 180–1700; künye `seri.json` bloğunun (y 1400–1680) içinde. `motioncheck`: anahtar nesne bandı y 180–1390 (eski render'larla kıyas için `--y0 330 --y1 1220`). `pass:true` (tabela gibi okunması beklenmeyen) metinler yalnız güvenli alandan muaftır, **çakışmadan muaf değildir**. Altında kaldığı için görünmeyen bir metni film `TEXTS`'te bildirmez (HC: kapaktaki tabela alt şeridin altında). Ayrıca metin alanı oranını raporlar (HC: ortalama %6,6, en yüksek %11,2; "çoğunlukla metin" Reels daha az gösteriliyor).
- `build.sh` render sonrası denetler: blackdetect = 0; sessiz kodlamada ses kanalı yok, `voice_mux.sh` sonrası tam bir anlatım izi (`voicecheck`); renk etiketleri `yuv420p,tv,bt709,bt709,bt709`; edit list yok; A/V koruması (video `start_time` 0, ilk pts 0, 1/30, 2/30, 3/30; `-bf 0`, ADTS önce); `freezedetect` (≥ 2 sn durağanlık, yalnız uyarı). İlk/son kare farkı küçük olmalı (elle).
- **Bir kontrol başarısız olunca kontrol değil, video düzeltilir.** Agent bir kontrolü değiştirirse ana oturum ayrıca gözden geçirir (learnings 003).
- Ana oturum, agent "geçti" dese bile bütün kontrolleri kendisi yeniden çalıştırır ve kontak sayfasına bakar.

## 9. Üretim düzeni (kim ne yapar)
- **Ana oturum:** analiz, şarkı senkronu, senaryo metni, fact-check yönetimi, brief, doğrulama, kullanıcıyla iletişim. Video kodunu kendisi yazmaz (küçük veri/uyum yamaları hariç).
- **Üretim agent'ı:** ayrı, temiz bağlamlı, high efor. Varsayılan reçete Opus-B (deney: Opus-B 7, Fable 6, Opus-C 6 — tek değerlendirici). Hotel California bölümünü kullanıcı isteğiyle Fable üretti; kullanıcı Fable sürümünü beğendi.
- **Brief'e mutlaka yazılanlar:** bölüm klasörü dışına yazma yasağı (seri.json gibi açıkça izin verilen tek dosya hariç); başka bölümlerin kodu açılmaz; metin/zaman verisinin değiştirilmemesi gerekiyorsa açıkça söylenir; kontroller; yük sınırları; rapor biçimi ("çalıştırmadığın kontrolü geçti deme").
- Agent'lar oturumlar arasında devam ettirilemeyebilir; yeni agent'a her zaman kendi başına yeten tam brief verilir ve önceki agent'ın `NOTES.md`'si okutulur.
- **Bağımsız fact-check agent'ı** (daha ucuz model yeterli): yalnız okur, dosya düzenlemez; açtığı sayfaları listeler.

## 10. Bilgisayar yükü
- Ağır komutlar `nice -n 15`; render `--workers 2`; ffmpeg `-threads 2`; aynı anda tek render.
- Render sırasındaki ffmpeg'lerin sınırı `LEMO_FF_THREADS=2` ortam değişkeniyle verilir (`build.sh` ayarlar). Bu, motorda tek satırlık yerel bir yamadır (`animasyon/lemo-opuscar/core/render/video.mjs`); değişken yoksa motor eskisi gibi davranır. Motor güncellenirse yama yeniden uygulanmalı.
- İterasyon still ve şeritlerle yapılır; tur başına en fazla 2–3 tam render.
- Disk doluluğu yüksek (~%90): ağır modeller (kaynak ayırma, konuşma tanıma) kurulmaz; söz zamanları LRCLIB/kullanıcıdan alınır.

## 11. Teslim paketi
- `publish/final.mp4` (yalnız Türkçe anlatım sesi — tek AAC 48 kHz izi, müzik/şarkı yok, G15; sınırlı aralık BT.709 etiketli, 2 sn kapalı GOP, B-kare yok, edit list yok, video ve ses 0'dan başlar, moov başta, CRF 17, ≤ 16 Mb/sn; Meta Reels özelliği). Sonda koyu zemin üstünde seri logosu (`kanallar/plak-arkasi/marka/logo/logo.js` kopyası + bölümün `src/endlogo.js`'i): `fade.to` vuruşunda ½ vuruşta belirir, ~2 sn tam görünür kalır, film onunla biter (filmin uzunluğu = `timeline.json dur` + `narration.json fade.tail_beats` vuruş → `script/lines.json dur`; ses izi bu uzunluğa sessizlikle doldurulur). Dönüşümde swscale `accurate_rnd+full_chroma_int+full_chroma_inp` bayrakları şarttır: bayraksız dönüşüm renkleri 1–3 ton kaydırıyor (ölçüldü). `publish/cover.jpg` (film karesi değil, `src/cover.js` ile ayrı çizilir; §2), `publish/caption.md` (hook + "Biliyor muydunuz?" + Kaynaklar + hashtag), `alt_text.txt`.
- `preview/sync_preview.mp4` (şarkılı, yalnız yerel; `build.sh` ses dosyası varsa üretir).
- `review/contact.jpg` (12 kare), ilgili şeritler (`swap_*.jpg`, `strip_*.jpg`).
- `NOTES.md` (her tur en üste yeni bölüm), `STYLE_CHECK.md`, `CREDITS`, `build.sh` (tek komutla her şeyi yeniden üretir; `sh build.sh check` render'sız kontroller).
- Önceki metin/zaman sürümleri `script/v*/` altında saklanır.

## 12. Yayın ve sonrası
1. Kullanıcı şarkılı önizlemeyi izler/dinler.
2. **Reels editöründe senkron testi:** `final.mp4` (yalnız anlatım sesi) yüklenir, şarkı en baştan eklenir, yayınlamadan önizlenir; kayma varsa bildirilir, `timeline.json` kaydırılıp yeniden render edilir.
3. Yayın yalnız açık onayla.
4. 48 saat sonra metrikler `learnings.md`'ye yazılır; sonraki bölümün senaryo adımı bunu okur.

Taşıma notu: SliverStudio'daki `learnings.md` salt okunur kaynak dosyasıdır. Yeni metrik dosyasının yolu bilinmiyor.

## 13. Bilinen açıklar (sıradaki işler)
- Bohemian Rhapsody ve Yesterday giriş afişleri henüz `seri.json`'dan okumuyor (künye 27 px).
- `songsync.py` bölümleri (kıta/nakarat) otomatik bulmuyor; `vocal_in` ve imge zamanları `marks.json`'dan geliyor.
- Hotel California döngü ekranında kapanış yazıları silinirken HOTEL yeniden basımı ~0,4 sn aynı anda ekranda (farklı yerlerde; geometrik çakışma değil, dikkat dağıtma sorunu). İstenirse başlık basımı yarım vuruş geciktirilir.
- Yeni kodlama (BT.709, edit list yok) Instagram'da henüz denenmedi; renk farkı telefonda karşılaştırılmalı.
- (v6) Ekran değişiminde alt şerit bir vuruş boş kalıyor; detay yazısı telefonda ~16 px. v7 bloğunda punto büyütülüyor.
- Reels editöründe başlangıç noktası hassasiyeti ve şarkının hesapta seçilebilirliği henüz denenmedi.

## 14. Karar geçmişi
| Tarih | Karar |
|---|---|
| 2026-11-11 | Varsayılan üretim reçetesi Opus-B (ayrı agent, high efor, süreç adımları). |
| 2026-11-15 | Seri: şarkıdaki adlar birebir gösterilir; video sessiz, şarkıyı kullanıcı ekler; zamanlama gerçek vuruş haritasına göre. |
| 2026-11-17 | Seslendirme açıldı (kullanıcı kararı): Cartesia Sonic 3.6, Türkçe, ses Taylan; s004'ten başladı, aynı gün s002/s003'e de eklendi (sesler mevcut cümle sürelerine sığdı, yeniden render gerekmedi). Video yalnız anlatım sesini taşır, şarkı Instagram'da eklenir. G15. |
| 2026-11-17 | Hesap adı "Plak Arkası", kullanıcı adı `@plak.arkasi` (kullanıcı kararı; "Şarkıların Hikâyeleri" adlı hesaplar dolu). Künye "PLAK ARKASI · No. 00X", etiket `#plakarkasi`. Metin kaynakları güncellendi; s002/s003/s004 `final.mp4` ve kapakları eski künyeyi taşır, sonraki düzeltme render'ıyla birlikte yeniden üretilecek. |
| 2026-11-17 | Logo seçildi (kullanıcı): kodla çizilmiş kırmızı etiketli plak, etikette "PLAK / ARKASI" (`kanallar/plak-arkasi/marka/logo/`). Video sonundaki boş ~1 sn'ye bölümün koyu zemini üstünde belirir; profil fotoğrafı aynı çizimden. GPT denemeleri kıyas içindi, kullanılmadı. |
| 2026-11-17 | Instagram önizlemesine göre blok y 1400–1680'e indi, görsel alanı y 180–1390; kullanıcı onayı. Güvenli alan y 180–1700 (yazı x ≤ 940: sağ düğme sütunu). `seri.json`, `textcheck`, `motioncheck`, s002–s004 kodu (sahneler yeni alana göre yeniden kuruldu, zamanlama aynı); videolar sonraki toplu render'da güncellenecek. |
| 2026-11-17 | Künye üst şeritten yazı bloğunun içine, alt kenara taşındı (kullanıcı kararı: üstteki şerit görüntüyü kapatıyordu; bloğun altı Instagram arayüzünün altında kalacağı için blok içi seçildi). `seri.json` ve s002–s004 kodu buna göre; videolar sonraki toplu render'da güncellenecek. |
| 2026-11-17 | Toplu yeniden render (s002–s004): yeni blok yerleşimi (y 1400–1680) ve blok içi künye, son vuruşta seri logosu (plak R 300, cy 790; `fade.to` vuruşunda ½ vuruşta belirir; wordmark ve @handle TEXTS'te `pass:true`), A/V düzeltmesi (`-bf 0` + AAC önce ADTS, `start_time`/pts koruması; eski dosyalarda görüntü 2 kare gerideydi), punto cümle başına 54–64 px en büyük sığan, s004 rakamları dik (Cinzel), s003'te tam sayfa çekişlerin rakel bıçağı kaldırıldı (karede ince çizgi gibi görünüyordu; mürekkep cephesi kalır). Yalnız anlatım sesi. |
| 2026-11-18 | Instagram önizlemesinde (s004) yeni blok doğrulandı: blok kullanıcı adının ~50 px üstünde biter; en uzun satırın sonu ile sağ düğme sütunu (paylaş simgesi) arası ~25 px. Kullanıcı kararı: satır sınırı x 940'ta kalır, daraltılmaz. | Telefon önizlemesi ölçüldü. |
| 2026-11-18 | Kullanıcı (telefon testi: senkron iyi, logo doğru): **logo daha uzun kalsın.** s002–s004 son ölçüden sonra 2 vuruş uzadı (`narration.json fade.tail_beats: 2`); logo ~2 sn tam görünür (s002 2,12 · s003 2,04 · s004 2,03 sn), parıltı kaymaya devam eder. Sönme ve ondan önceki her şey aynı; ses izi yeni uzunluğa sessizlikle dolduruldu. G5, §11, BRAND.md madde 5. |
| 2026-11-18 | Kullanıcı kararı: **künye numarası yayın sırasını izler; klasör kodu üretim kimliğidir** ve değişmez. No. 001 Hotel California (`s003-hotel-california`), No. 002 Bohemian Rhapsody (`s002-bohemian-rhapsody`), No. 003 Stairway to Heaven (`s004-stairway-to-heaven`). s003 ve s004 yalnız künye satırı değişerek yeniden render edildi; s002 dokunulmadı. |
| 2026-11-18 | Kullanıcı kararı: **kapak artık ayrı çizilir** (`src/cover.js`, `index.html?cover=1`, `sh build.sh cover`). Yazı bloğu ve künye kapakta yok, sahne karenin dibine kadar devam eder, başlık ~%10 büyük (s002, s003, s004 ×1,10; piksel ölçümü). Filmin ilk karesi ve `final.mp4` değişmez. §2, §11. |
| 2026-11-15 | Her şarkıya ayrı çizim stili ve giriş afişi. |
| 2026-11-15 | Her bölümde ekranda okunan bir anlatım senaryosu (`narration.json`). |
| 2026-11-15 | Anlatı şablonu: başlık → tarihçe → anlam → döngü; ekran başına ana + detay + bağlayıcı; görüntü–cümle eşleşmesi zorunlu değil. |
| 2026-11-16 | Şarkı senkronu adımı (`songsync.py`); ses dosyası kullanıcıdan, korsan indirme yok. |
| 2026-11-16 | Anlatım şarkının sözsüz girişine sığdırılır (HC: 16 ölçü, 52 sn). |
| 2026-11-16 | v5 düzeltmeleri: üst baskı şeritler, başlık ekranında gökyüzüne altyazı, okunur ayna sahnesi, 3. ölçüde görsel olay, künye 30 px (`seri.json`). |
| 2026-11-16 | Proje yalnız şarkı serisine odaklandı: eski bölümler arşive/çöpe, marka belgeleri yeniden yazıldı, bölüm klasörü `s003-hotel-california` oldu. |
| 2026-11-16 | v6: ana cümle üstte başlık gibi kalır; detay ve bağlayıcı alt şeritte yer değiştirir; süreler dengelenir; okuma payı readcheck kuralına eşitlendi. |
| 2026-11-16 | Motor araştırması sonrası küçük düzeltmeler: teslim kodlaması Meta özelliğine uyduruldu, `textcheck` pass kuralı daraltıldı + metin alanı oranı, taslak okuma bütçesi, freezedetect, render ffmpeg'ine iş parçacığı sınırı (motor yaması). |
| 2026-11-16 | v7 kararları (kullanıcı): yazılar altta sabit blokta; ekran başına iki tam, sıcak cümle (≤ 16 kelime); film 18 ölçüye uzar (kapanış vokalin altında); döngü yerine sönme + logo alanı. Anlatı şablonu v3. |
| 2026-11-16 | HC derslerinden genel kurallar G1–G14 (§0); her bölümün brief'ine aynen girer. |
| 2026-11-16 | G13–G14 (kullanıcı geri bildirimi, ölçümle doğrulandı): yazı okunduğu kadar kalır, blokta tek cümle; her cümleye kendi görüntüsü, her ölçüye bir olay; `animasyon/araclar/pa/motioncheck.py`. Okuma kuralı tek kaynağa indi: harf/15 + 1,5 sn. |

## Öğrenilenler

SliverStudio `learnings.md` özeti.

- **Arşiv dönemi (2026-11-11/12).** Kara delik pilotunda kaynaksız ara sayılar ve telefonda küçük veya taşan yazı denetimde yakalandı. Fırtına Divanı ve SERAP kliplerinde özgünlük notu, görüntü olaylarını ses başlangıçlarına bağlama ve yayından önce dinleme öne çıktı. İnce woodcut taraması sıkıştırmayı zorlaştırdı. SERAP'ta bir denetim değiştirilince ana oturumun denetim değişikliklerini ayrıca gözden geçirmesi gerektiği kaydedildi. Tekil karelerle ilerlemek tam render sayısını düşürdü.
- **Üretim deneyi (2026-11-11).** Temiz bağlam ve yüksek eforla yürütülen Opus-B, kör değerlendirmede 7 aldı. Fable ve referans kodlu Opus-C 6 aldı. Eleştirmen önerileri sahneyi kalabalıklaştırabildi.
- **Hotel California (2026-11-15/16).** Anlatı sıçramaları sabit bir sırayla giderildi. İlk taslağın 17 cümlesi 67 sn istiyordu. Gerçek vuruş haritası tahmini 74 BPM'den sonda yaklaşık 0,2 sn ayrıldı. v7 geri bildirimleri G1–G12'ye dönüştü.
- **Bohemian Rhapsody (2026-11-16).** Metin, kullanıcı onayı ve bağımsız doğrulamadan sonra üretime girdi. A cappella girişte `animasyon/araclar/pa/songsync.py --anybeat` ile ilk vuruş t=0 oldu ve anlatım vokalin üstünde aktı. Şarkı zaman damgaları sesle örtüşmedi. `factlint.py`, `research/facts.json` kökünde düz liste bekler.
- **G13–G14 (2026-11-16).** Cümle başına bir görüntü ve tek cümlelik blokla tutuş, okuma süresinin 1,03–1,14 katına indi. Durağan pay Bohemian'da %45'ten %0'a, Hotel California'da %23'ten %2'ye düştü. 54 px tek cümlenin blokta küçük kalması açık konuydu. Remote Control'un 30 MB sınırı için yerel 720p `preview/sync_preview_small.mp4` kullanıldı.
- **Stairway to Heaven (2026-11-17).** Şarkının tamamı analiz edilince rubato girişin tahmini 85 BPM çıktı, kullanılan giriş yaklaşık 72 BPM'di. Hızlanan şarkılarda `animasyon/araclar/pa/songsync.py --until <sn>` ile kullanılan kesit analiz edilir. Orta/yan kanal oranı 53,0 sn'de vokal girişini gösterdi. 76–85 harflik cümleler 54 px'te iki satıra sığmayınca üç satır üst sınırı belirlendi.
- **Ses ve açıklama (2026-11-17).** Stairway'de Taylan klipleri okuma bütçesinden kısa kaldı. Kullanıcının beğendiği normal hızlı kapanışta 500 ms durak ve `contemplative` duygu kullanıldı, çekim önbelleğe alındı. Ekran metninden çıkarılmış kaynaksız ifadeler açıklamada tekrar edince açıklamanın da bağımsız doğrulanması gerektiği görüldü.
- **Rafa kaldırılan şarkı deneyi (2026-11-17).** Stairway'de şarkı kısımları arasında geçişler, tempo farkı ve vokalin anlatımla çakışması yüzünden sertti. Kullanıcı denemeyi beğenmedi. Instagram'da uygulama denenmedi. Yerel kayıt `kanallar/plak-arkasi/bolumler/s004-stairway-to-heaven/preview/deney/`.
- Yayından 48 saat sonra kanca türü, stil, süre ve metrikler kaydedilir (§12).

## Üretim ajanı brifi

Agent tool: `subagent_type: general-purpose`, `effort: high`, model: varsayılan Opus (kullanıcı isterse Fable). `<EP>`, `<STYLE>`, `<ŞARKI>` değerlerini doldur. Metin İngilizce kalabilir. (Bilgi-videosu dönemi şablonu: SliverStudio arşivindeki `arsiv/belgeler/production-brief.md`.)

---

You are producing a short vertical Instagram Reels video entirely in code (lemo-opuscar engine) for the series "Plak Arkası" (Instagram @plak.arkasi; old working name "Şarkıların Hikâyeleri"). Aim for the highest design quality: hook, form-follows-content, style fidelity, phone legibility, accuracy, motion, rhythm.

### Project
- Root: the Shorts Stüdyo repository. Read first: AGENTS.md, beyin/kanallar/plak-arkasi/kanal.md, this guide (beyin/kanallar/plak-arkasi/uretim-kilavuzu.md, all current decisions), kanallar/plak-arkasi/marka/TECHNIQUES.md, kanallar/plak-arkasi/marka/kimlik/ANLATI-SABLONU.md, kanallar/plak-arkasi/marka/kimlik/sarki-analizleri.md (§ for <ŞARKI>), and the Öğrenilenler section of this guide. **This guide’s §0 (general rules G1–G15) is mandatory; the main session checks each one at delivery.**
- Engine LIB = animasyon/lemo-opuscar (run render tools inside it). Read DIRECTOR.md, TECHNIQUE.md, core/README.md, styles/<STYLE>/STYLE.md + DEMO.md.
- Output: kanallar/plak-arkasi/bolumler/<EP>/ only. Reference for structure and reusable technique: kanallar/plak-arkasi/bolumler/s003-hotel-california (v7) — build.sh (encode + checks), the episode’s tools/gen_lines.mjs (schema s1/s2, reading budget, SHORT/LONG/EARLY/END), src/timeline.js, and in src/film.js the bottom text block, its squeegee prints, TEXTS(t) and the closing fade; src/logo.js + src/endlogo.js (end logo). Voice schedule and voice track: kanallar/plak-arkasi/bolumler/s004-stairway-to-heaven — src/schedule.js and the voice block of its build.sh (the episode-local tools/voice_track.py and tools/voicecheck.py, also available as shared PA tools under animasyon/araclar/pa/). Port that technique into the episode's own style (ink, paper, motion of the medium); do not copy the story or drawings.

### Inputs already in `<EP>`
timeline.json (REAL beat map: beats, downbeats, song_start, vocal_in), script/narration.json (approved text and bar/beat timing — do not change text; timing only if stated), script/say.json (spoken form where it differs from the screen text, e.g. years in words), audio/voice/ when present (`<id>.wav`, dur.json, words.json from `python3 animasyon/araclar/tts_cartesia.py <bölüm> --voice <id> --lang tr` with `script/onay.json` approval; G15), research/facts.json (fact-checked), intro poster code in src/ (opening frame; the cover is drawn separately from the same scene, src/cover.js), fonts/.

### Hard rules
publish/final.mp4 carries ONLY the Turkish narration voice (G15: one AAC stream, each sentence's first word on its beat; no music, no song, no SFX — the song only in local previews under preview/); no lyrics on screen; all times from timeline (bar, beat) — no seconds in code; 1080×1920, 30 fps, safe area x 60–940, y 180–1700 (no text right of x 940: Instagram's action column); cover = not a film frame: src/cover.js (index.html?cover=1, `sh build.sh cover`), same scene with no text block and no series header, the scene carried on to the foot of the frame, title ~10 % larger than the opening, readable in the 3:4 band (y 240–1680; guide §2); the film's first frame stays as it is; series header "PLAK ARKASI · No. 00X" inside the text block at its bottom edge (no top strip; measures from kanallar/plak-arkasi/marka/kimlik/seri.json, copied to script/series.json by gen_lines.mjs); text in the fixed bottom block (guide §7 v7: x 40–1040, y 1400–1680, one sentence at a time; it arrives on its beat with its voice and stays max(voice + 0.3 s, G13 reading time) (G15); 54–64 px per sentence, never < 50 px); key objects in y ≈ 180–1390 (scenes composed for that tall area; nothing important above y 180 or in the lower-right corner x ≥ 958, y ≥ 1200); area below the block (y > 1680) calm (G4); no loop — after the closing line the screen fades slowly to the dark ground; at fade.to the series logo (record + PLAK ARKASI) appears in ½ beat and stays fully visible ~2 s: the film runs narration.json fade.tail_beats beats past timeline.json dur (film length = script/lines.json dur) (G5, guide §11).

### Process (record in NOTES.md)
1. STYLE_CHECK.md from STYLE.md (verifiable rules; note any rule bent on purpose).
2. Concept: per screen, 3 metaphors performed by the medium itself; pick one with a reason.
3. Three style frames (opening, signature, ending), compared with the style poster and the intro poster at 375 px. If the brief says storyboard_review: true, STOP here and report.
4. Build. 5. Checks (guide §8, incl. animasyon/araclar/pa/motioncheck.py after the render and animasyon/araclar/pa/voicecheck.py on publish/final.mp4), all exit 0; never change a check to pass. 6. Two self-critique rounds (contact sheet + 0.2 s strips; ≥5 fixes each). 7. Deliver per guide §11 via build.sh.

### Load
nice -n 15, --workers 2, ffmpeg -threads 2, one render at a time, at most 3 full renders.

### Report back
Deliverable paths, each check's actual result, signature shot in two sentences, self-scores, known issues. Do not claim a check passed unless you ran it.
