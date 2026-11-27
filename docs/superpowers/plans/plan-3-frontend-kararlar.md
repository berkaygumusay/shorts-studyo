# Plan 3 frontend: tasarım, plan, kararlar

Dal `plan-3-frontend`, taban e0e0d6b. Bağlayıcı: `docs/superpowers/specs/2026-11-25-plan-3-superapp.md`.

## Tasarım yönü: "karanlık kurgu odası"

Uygulama renksizdir; rengi yalnız videonun karesi verir. Konu: dikey Shorts kurgusu. İmza öğesi **oynatma çizgisi (playhead)**:
2 pt parlak gümüş dikey çizgi. Kenarda seçili satırı, adım şeridinde bulunulan yeri, ilerlemede ucu gösterir; kullanıcı gezindiğinde
kayar. Başka süs yok (parıltı, gradyan zemin, cam yığını yok). İkinci dil: gerçek 9:16 ve 16:9 kare kutuları.

Renk (nötr, mavi tonsuz): tuval `#000000`; yüzey1 `#0C0C0D`; yüzey2 `#151516`; yüzey3 (hover/seçili) `#1F1F21`; çizgi beyaz %9,
belirgin çizgi beyaz %16; gümüş parlak `#F5F5F6`, açık `#D6D6D9`, orta `#A3A3A8`, soluk `#85858B` (siyahta ≥ 4.5:1); hata `#E5484D`.

Yazı: yalnız SF Pro (görüntü başlıkları `.width(.expanded)` semibold; sistem yazısı, indirme yok), metin belgesi New York, günlük SF Mono.
Ölçek: görüntü 30/expanded, başlık1 22/expanded, başlık2 17 semibold, gövde 14, ikincil 13, küçük 12 (en küçük). Sayılar `.monospacedDigit()`.
Cümle düzeni; TÜMÜ BÜYÜK başlık, "A · B · C" zinciri, süs numarası yok.

Boşluk 4/8/12/16/24/32/48. Köşe: kontrol 8, kart 12, kahraman alan 16, rozet kapsül, kare görsel 8. Yükseklik: düğme büyük 44 / orta 34 /
küçük 28; arama kahraman 60, üst çubuk araması 32. Gölge yalnız yüzen katmanda (⌘K, toast).
Hareket: 0,12 sn hover, 0,22 sn yay seçim/playhead; girişte kendiliğinden animasyon yok; reduce motion'da yalnız solma. Reduce transparency'de
malzeme yerine düz yüzey.

Düğme aileleri: **birincil** (parlak gümüş dolgu, siyah yazı; ekranda en çok bir), **ikincil** (yüzey2 + çizgi), **sessiz** (zeminsiz, hover'da
yüzey), **tehlike** (kırmızı yazı, yalnız gerçek yıkıcı/hata), **simge** (kare). Beş hâl: olağan, hover, basılı, odak (2 pt dış halka), devre dışı.

Düzen: kenar 232 pt (Ana sayfa, Yeni video, sonra süren/bekleyen kayıtlar ve videolar) · üst çubuk 52 pt (konum, sağda 260 pt ⌘K alanı, işlem yeri) ·
içerik en çok 1280 pt, ortalı, kenar payı 32 (dar pencerede 24).

```
Ana sayfa                                       Konu (≥1200)
┌────┬──────────────────────────────┐   ┌────┬──────────────────────┬───────────┐
│    │ Hangi oyunun videosu?        │   │    │ adım şeridi          │ 16:9 kare │
│ k  │ [🔍 oyun adı …        Bul ]  │   │ k  │ süz: hepsi|seçilebilir sırala    │
│ e  │  son oyunlar (çip)           │   │ e  │ ┌─16:9─┐ ┌─16:9─┐    │ kanıt     │
│ n  │ Senden bekleyen | Süren iş   │   │ n  │ │      │ │      │    │ kaynaklar │
│ a  │  kare+ad+ne bekliyor  ilerl. │   │ a  │ └──────┘ └──────┘    │           │
│ r  │ Son videolar  ▯▯▯▯▯ (9:16)   │   │ r  │ başlık, kanıt gücü   │ [Bu konuyla devam]
└────┴──────────────────────────────┘   └────┴──────────────────────┴───────────┘
```
Dar pencerede (<1100) yan ayrıntı alt çubuğa iner; "Bu konuyla devam" her zaman görünür.

Özgünlük gözden geçirmesi: ilk taslaktaki kart ızgarası + ışıltılı kahraman + rozet çipleri şablondu. Değişen: playhead tek imza; bölümler
kutusuz (boşluk ve hizayla ayrılır), kart yalnız görüntülü nesnede; bekleyen/süren öğeler satır; ekranda tek birincil düğme.

## Kararlar
- Alt ajanlar: Sonnet kodlar, Opus denetler; soru sorulmadığı için brainstorm/plan onayı yerine bu belge geçer (geri alınabilir).
- Sabit HStack kabuk korunur (`NavigationSplitView` yok): kenar malzemesi ekran dışı çizimde yakalanmıyor; kayıp: sistem daraltması.
  <1000 değil 900 en az genişlik korunur. Spec'in "standart SplitView" önerisine bilinçli istisna.
- Ana sayfadaki büyük alan oyun aramasıdır; ⌘K üst çubukta küçük ve ayrı görünür. Yeni video ekranı da aynı büyük alanı kullanır.
- "Son oyunlar" yalnız `/api/durum` kayıtlarından türetilir; uydurma öneri yok.
- Ana sayfa yalnız var olan uçlardan: `durum`, `paketler`, `is/:ad` (yalnız süren iş), kanca karesi (`medya`/`paketMedya`). Sahte satır/düğme yok.
- "Galeri · Plan 3" satırı kaldırılır; galeri F3'te ucu varsa gelir.
- Ana sayfadaki "senden bekleyen" yalnız gezinir; hiçbir kapıyı geçmez. Konu kapısı yalnız "Bu konuyla devam" tıklaması.
- Önizleme görselleri kodla çizilen sentetik karelerdir; gerçek paketten/ağdan hiçbir şey kopyalanmaz.
- F2 ekranları (metin, üretim, bitti, paket) bu aşamada yeniden tasarlanmaz; eski `Tema` adları takma ad olarak yaşar, görünüm bozulmaz.

## F1 sonu (2026-11-26) — rapor
Commit aralığı `e0e0d6b..7277847` (21 commit). Swift: 588 test / 55 suite geçti (başlangıç 458). Önizleme ve testler ekransız (`EkransizPencere`; ölçümde ekranda 0 pencere).
Yapılan: tasarım sistemi (Tasarim/: metal birincil, beş düğme ailesi, kahraman arama, görsel kart, rozet/çip/segment, oynatma çizgisi, toast, boş/yükleniyor), kabuk (kenar bölümleri, zaman cetveli, gruplu ⌘K), ana sayfa (kahraman, eylemli bekleyen kartları, canlı iş kartı, 9:16 raf, boş hâl), oyun/oyun seçimi/tür/tarama, konu seçimi (görselli ızgara, süzgeç, sıralama, ayrıntı paneli).
Ek kararlar:
- Kodlama Sonnet → Codex'e geçti (kullanıcı kararı, 2026-11-26); T4a sonrası bütün kod Codex, derleme/test/çizim/commit oturumda, denetim Opus.
- Kaydırma çubuğu sistemin `NSScroller.preferredScrollerStyle`'ını izler (fare bağlı/"Her zaman" tercihinde kalıcı çubuk, sağ kenar hizası kayar; sistem tercihi önce). UserDefaults/CFPreferences güvenlik kuralı gevşetilmedi.
- Keşif başlatıcısı kendi ekranının rotasına bağlı (`BaslaticiEkrani`).
- Konu kapısı: "Bu konuyla devam" yalnız incelenen = seçili konu VE ayrıntı (kaynaklar) görünürken açık; seçilemeyen konu incelenebilir ama seçilemez. Panel içerik ≥ 940 pt'de yanda, dar pencerede "Ayrıntı" açılmadan devam kapalı.
- İşi başlamış `konu_bekliyor` keşfi "Geçmiş keşifler"e düşer ("konu seçildi").
Olaylar: kodlayıcının toplu önizleme betiği ekranda pencere açtı (durduruldu, ekransız çizimle kalıcı çözüldü); bir kodlayıcı yük testi için sahipsiz `yes` süreçleri bıraktı (ana oturum kapattı; yapay yük yasaklandı).
Doğrulanmayan: uygulama hiç canlı açılmadı (duman --dene yasak) — Tab/odak, VoiceOver, Ayarlar (`openSettings`), macOS 26 cam, gerçek kaydırma, hover animasyonu, gerçek `i.ytimg.com` küçük resimleri. Son T3 tur 2 + T4/T5 denetimi dar tutuldu (yüksek riskli noktalar).
Önce/sonra: `.superpowers/plan3-sonra/once-sonra-{ana,yeni,tur,konu}.png`; son PNG'ler `.superpowers/plan3-sonra/f1-son/` (1000/1280/1728).

## F2 sonu (2026-11-26) — rapor
Commit aralığı `9105d95..HEAD` (7 kod commit'i). Swift: 611 test geçti (F1 sonu 588). Kod Codex, derleme/test/çizim/commit oturum, dar Opus denetimi (kritik yok; 2 önemli kapandı).
Yapılan: v3 okuma çekirdeği (`YetenekliOkuma`; aşama süreleri, yapısal kontrol, çekimler; yetenek yoksa istek yok, 404 gizli), metin stüdyosu (tek editör, süre ölçeri, iddia/kanıt ve kanca kartları, sabit onay çubuğu; onay davranışı aynen, "bilinmiyor" uyarısı okudum etiketinde), üretim (canlı kart, gerçek geçen/kalan süre yalnız veriyle, aşama zaman çizgisi, günlük çekmecesi), stüdyo/bitti (9:16 oynatıcı, güvenli alan bindirmesi, kare kare; Yayın/Kontrol/Çekimler/Kareler sekmeleri; salt okunur, pano yerel).
Kararlar:
- Kaydırma çubuğuna AppKit müdahalesi kaldırıldı (F1 T4a kararı geri alındı): içeriği kırpıyordu. SwiftUI ScrollView sistem tercihini izler; kalıcı çubukta içerik çubuk kadar daralır.
- `bakim` yeteneği F2 ekranlarına girmedi (Ayarlar/bakım F3'te).
- Spec'teki "cümle ↔ iddia vurgusu", varyantlar, müzik değiştir, altyazı/stil hazır ayarı, yeniden kurgula: sunucu yetenekleri (B3/B4) yok → gösterilmedi.
- Güvenli alan oranları (üst %12, alt %22, sağ %15) yaklaşıktır ve öyle etiketlenir.
Doğrulanmayan: canlı uygulama açılmadı (oynatıcı, kare adımı, pano, VoiceOver, odak); önizlemede video yerine yer tutucu.
Önce/sonra: `.superpowers/plan3-sonra/once-sonra-{metin,uretim,bitti}.png`; son PNG'ler `.superpowers/plan3-sonra/f2-son/`.

## F3 sonu (2026-11-26) — rapor
Commit aralığı `3dcfbfd..HEAD` (5 kod commit'i). Swift: 631 test geçti (F2 sonu 611). Kod Codex; derleme/test/çizim/commit oturum; Opus yalnız erişilebilirlik/odak kod denetimi yaptı (ekran kodu denetimi atlanıp PNG'lerle gözle bakıldı).
Yapılan: galeri (`Rota.galeri`; bugünkü `durum` + `paketler`'den türetilir: arama Türkçe harf/aksan duyarsız, kaynak/oyun süzgeci, sıralama, seçim kipi, 2–3 video yan yana karşılaştırma; karşılaştırmada oynatıcı + yalnız var olan ölçümler: yapısal kontrol, üretim süresi), kenarda "Galeri" satırı ve ⌘K komutu, Ayarlar kartlarla yeni dilde + Bakım bölümü (disk boş, uygulamanın kullandığı, kalemler, işler; salt okunur), erişilebilirlik düzeltmeleri (palet/rapor sonrası odak dönüşü, hata/kilit/yükleniyor duyuruları, tehlike düğmesi kontrastı, rafta odak kaydırması, ızgaralarda odak bölümü, açılır listede reduce motion, kart kontrastı).
Kararlar:
- Galeri için sunucu ucu yok → mevcut verilerden türetildi; sunucu `galeri` yeteneği gelince (B4) arama/ölçüm sunucuya taşınabilir.
- Bakımda temizleme yok (`bakim_temizle` yeteneği yok): silme/"yakında" düğmesi eklenmedi; "Güvenle silinebilir" yalnız bilgi rozeti.
- Todo, müzik/stil kitaplıkları, varyantlar, kuyruk: hiç eklenmedi (F4).
- Karşılaştırmada "uydurma skor" yok; ölçüm yoksa "Ölçüm yok".
Doğrulanmayan: canlı uygulama açılmadı — odak dönüşü, Tab ile raf kaydırması, `focusSection`, VoiceOver duyuruları ve karşılaştırmadaki üç oynatıcının aynı anda yüklenmesi (bellek) denenmedi; denetçinin notu: macOS'ta Tab düğmelere yalnız Sistem Ayarları > Klavye ile gezinme açıkken ulaşır.
PNG: `.superpowers/plan3-sonra/f3/` (galeri, galeri-secim, karsilastir, galeri-bos, ayarlar) ve `f3-son/` (gerileme kontağı).

## F4a sonu (2026-11-26) — rapor
Commit aralığı `8553323..HEAD` (7 kod commit'i). Swift: 669 test geçti (F3 sonu 631). Sözleşme: backend `e2b2b5e` api-v3 §4.6–4.7 "Ayrıntı (B3)"; belirsizlikler backend oturumuna soruldu (altyazı `boyut`/`agirlik`/`etkin_renk`, `acilis` kalıpları, db/ofset aralıkları, render öncesi kuralı, `tur: muzik|sfx`, `stil: null`). Kod Codex (son turlar hızlı kipte), derleme/test/çizim/commit oturum, dar Opus denetimi (kritik yok; 1 önemli kapandı).
Yapılan: stil/marka/müzik okuma ve yazma çekirdeği (yeteneğe bağlı; render öncesi kuralları istemcide de), Kitaplık ekranı (kenar + ⌘K, yalnız yetenekle): stil önizlemeleri (stilin kendi renkleriyle örnek altyazı), marka seti formu (kısmi kaydetme, açılış kalıbı, renk doğrulama; ColorPicker yok), müzik kitaplığı (dinle, gelen klasöründen kitaplığa al, satır içi onaylı sil; kullanımdaki parça silinemez; sfx rozeti). İşe stil ve müzik seçimi kartı (metin stüdyosu ve render öncesi üretim): istek yalnız "Uygula" tıklamasıyla; müzik adımı bitmişse satır içi onay; bitmiş videoda salt okunur rozetler.
Kararlar:
- `muzik_degistir` (bitmiş videoda yeniden karma) sunucuda yok → bitmiş işte müzik/stil değiştirme hiç sunulmadı; "paketlenmiş videoya dokunan" onay bu yüzden gerekmedi (render öncesi müzik adımı tekrarına satır içi onay var).
- Denetimin "koşan işte stil kapalı olsun" önerisi uygulanmadı: backend "`is_bitti` dışında 409 yok" dedi; istemci sunucu kuralını izler.
- Dosya kopyalama/indirme yok: kullanıcı müziği Finder'da gelen klasörüne koyar.
- Lisans örnekleri "örn." önekli ve sönük (uydurma lisans izlenimi olmasın).
Doğrulanmayan: canlı uygulama açılmadı — müzik dinleme (wav, çerez), marka kaydetme ve işe seçim istekleri gerçek sunucuyla denenmedi.
PNG: `.superpowers/plan3-sonra/f4a/` (stiller, marka, muzik, muzik-bos, metin-muzik-onay, bitti).

## F4b sonu (2026-11-27) — rapor
Commit aralığı `04c9cd8..HEAD` (6 kod commit'i). Swift: 721 test geçti (F4a sonu 669 + null uyumu). Sözleşme backend `e2a5dde` (api-v3 §7) ve uçlar `0ed6dd6` (yayin_paketi, todolar, kuyruk); muzik_degistir, cekim_yeniden, varyantlar sunucuda sonraki commit'lerde — yetenek gelene dek gizli. Kod Codex (hızlı kip), derleme/test/çizim/commit oturum, dar Opus denetimi (kritik yok; 2 önemli + 3 küçük kapandı).
Yapılan:
- B4 çekirdeği: yayın paketi, yapılacaklar, kuyruk, varyantlar, çekim yeniden ve müzik değişimi durum uçları; yeteneğe bağlı okumalar; oturumlar (TekIstek; ücretli `ucretli_onay` yalnız `varyantUret`te).
- Yapılacaklar ekranı (ekle, bitti, düzenle, taşı, satır içi onaylı sil, öneriyi listeye ekle, tamamlananlar) ve Kuyruk ekranı (çalışan + sıradakiler, yukarı/aşağı sıralama; kapı yok, çıkarma yok); kenarda sayaçlı satırlar ve ⌘K komutları.
- Stüdyo: Yayın paketi (başlık seçenekleri + kopyala, kapak adayları + Finder, SRT kopyala/Finder, kaynak izinleri), Varyantlar sekmesi (her aday ayrı "Varyant üret" → satır içi ücret onayı → "Ücretli üret"; tutar uydurulmaz), bitmiş videoda "Müziği değiştir" (seçim + satır içi onay; durum izleme), Çekimlerde "Yeniden üret" (not + açıklama; durum şeridi).
Kararlar:
- Yayın için yazma ucu yok → başlık/kapak seçimi yalnız istemcide (kopyalama ve Finder).
- Varyant onayında karakter sayısı aday başına sunucudan gelmedikçe "bilinmiyor" yazılır (`ucret.karakter` tek değer ve aday başına doğru değil); backend'den `adaylar[].karakter` istendi.
- Otomatik SFX (`sfx_otomatik`) ve bakım temizleme kapsam dışı bırakıldı (istenmedi).
- Yer tutucu kök nedeni: macOS'ta `TextField` başlığı yer tutucu olarak çiziliyor ve `prompt` rengi uygulanmıyor → başlık boş, yer tutucu bindirme (`alan(yerTutucu:bos:)`), erişilebilirlik adı korunur.
- Kenarda ölü "Galeri · Plan 3" satırı kalmamıştı (F1'de kaldırılmıştı).
Doğrulanmayan: canlı uygulama/sunucu ile hiçbir B4 isteği denenmedi; müzik değişimi, çekim yeniden ve varyant uçları sunucuda henüz yetenek olarak yok.
PNG: `.superpowers/plan3-sonra/f4b/` ve `f4b-son/`.

## F4c sonu (2026-11-27) — rapor
Commit aralığı `9cdc456..HEAD` (3 kod commit'i). Swift: 738 test geçti. Backend: 3720873 (müzik değiştir, SFX, bakım temizliği), fc3bb55 + c6c1c90 (tek çekim, varyantlar, `adaylar[].karakter`, `ucret.govde_karakter`). Kod Codex (hızlı), derleme/test/çizim/commit oturum, dar Opus denetimi (kritik yok; 2 önemli + 3 küçük kapandı).
Yapılan: varyant karakter sayısı aday başına ve düzenlenmiş kanca için (sunucuyla aynı: JS trim + kod noktası sayısı + 1 + gövde; alan yoksa "bilinmiyor"); otomatik SFX (marka formu ve işe özel seçim; yetenek `sfx_otomatik`); bakım temizliği (yetenek `bakim_temizle`; satır içi onayda silinecek yollar `isler/<iş>/kaynak|ara/`, boyut ve sonuç uyarısı; işler açıkça gönderilir; silmeyi sunucu yapar); T3 uyumu (uç-uç karşılaştırma, kuyruk türleri, `durdur` uyarısı ve `varyant_calisiyor`); bitmiş iş ekranında sıradaki yan koşuları iptal (satır içi onaylı, neyin iptal edileceği listeli; çalışan varyant durmaz).
Kararlar: Ayarlar kaynak testindeki "silme düğmesi yok" kuralı yeteneğe bağlı sunucu temizliği için bilinçli güncellendi (istemci dosya silmez; `removeItem`/`FileManager` yasağı kalır). Karakter sayımı ilk brifteki UTF-16 yerine sunucunun gerçek uygulamasına (kod noktası) uyduruldu. "Sıradaki koşuları iptal et" Codex'in önerdiği ek; denetimden geçirilip onaylı hâle getirilerek tutuldu.
Doğrulanmayan: canlı sunucuyla hiçbir B4 isteği denenmedi.
