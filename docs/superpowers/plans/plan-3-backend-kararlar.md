# Plan 3 backend — kararlar

Sözleşme: `docs/api-v3.md`. Spec: `../specs/2026-11-25-plan-3-superapp.md`. Dal `plan-3-backend`, taban `e0e0d6b`.

## B1
- Ruling: sözleşme ve örnek JSON'ları yönetici yazdı (belge, kod değil); kodu Sonnet yazar, Opus denetler — frontend bekliyordu.
- Ruling: v3'te yalnız GET/POST (silme `…/sil` POST'u) — mevcut X-Arayuz/kilit katmanı aynen geçerli kalır.
- Ruling: bugünkü sıralı kümeler (asama, durum, adım, olay.tur) kapalı — Swift istemcisi bilinmeyen değeri çözemez; yeni bilgi isteğe bağlı alanla gelir.
- Ruling: müzik içe alma yol kabul etmez, yalnız `gelen_dizin` içindeki çıplak dosya adı — sunucuya keyfi yol okutulmaz.
- Ruling: ücretli v3 uçları `ucretli_onay: true` ister; kanca varyantında kullanıcının gönderdiği metnin kendisi onaydır.
- Ruling: `yetenekler.ozellikler` yalnız o commit'te çalışan özellikleri taşır.
- Açık (B4): iş bitince kaynaklar silinir; varyant/tek çekim yeniden üretme için kesit arşivi gerekir. Disk etkisi ölçülüp karar verilecek.
- Ruling: kurgu kuralları (çekim ≤ 4, seri, %55, ≥ 2 kaynak, bant genişliği, kaynak sonu, koordinat, müzik ofseti, birleştirme ≤ 3 kelime) cekimleriKur'da ret, kontrol.py aynen kalır — tam render ve ajan turu boşa gitmez; kontrol.py hâlâ son söz.
- Ruling: metin onayında ilk cümle kuralı ve 190 kelime sınırı (422) — ücretli sesten önce; kanca.ts bin/oyun.py ile parite testli.
- Ruling: bin/kontrol.py'de YALNIZ rapor hücresi yazımı değişti (tek satır, `|`→`¦`); ölçüm, karar, çıkış kodu aynı (tests/test_kontrol_oyun.py parite testi; altın beklentiler değişmedi).
- Ruling: hiz<1 çekimin donan sonu düzeltildi (`-t` girdi seçeneği) — bigfoot'ta yalnız son çekimin son 15 karesi değişti (PSNR ile doğrulandı); diğer kareler aynı.
- Ruling: topla ağ/bilinmeyen hatada çıkış 3 (iş `hata`, sürdürülebilir); kalıcı (private/removed…) hata görüntü yetersiz.
- Ruling: öksüz seslendir açılışta öldürülmez, en çok 200 sn beklenir (sıranın ilk işi) — ödenmiş sesi korur.
- Ruling: GTA takma adlarına yalnız 4 sabit yazım eklenir (Grand Theft Auto VI/6, GTA VI/6).
- Bulgu: ilk tam test koşusundaki tek düşüş motor.test iptal testiydi (pid dosyası boş okunup süreç sızdı, pid 26813, 2 sa yaşadı; öldürüldü). afterEach grup öldürme + sahte betiklerin kendiliğinden çıkışı eklendi.
- Ertelenen (B2+): flas `guc` en büyük değerle çarpılıyor; altyazi_parcala son parça bas>son olabiliyor; kontrol.py ayar.json kurgu eşiklerini okumuyor (kural değişikliği gerektirmez, bilgi); `kaynak_pay_azami` vb. ölü ayar; motor.sh paket --tarih geçmiyor.

## B1 düzeltme turu (ana oturum denetimi)
- Geri alındı: GTA takma adlarına ad/kısa ad yazımı eklemek (bin/oyun.py, kanca.ts) — kontrol.py kanca kuralını gevşetiyordu. **Kullanıcıya öneri:** `oyun.ad` "Grand Theft Auto VI" yazılan GTA işinde ilk cümlede tam bu yazım bugün kuralı geçmez; kabul edilsin mi? (Kabul edilirse yalnız sabit 4 yazım: Grand Theft Auto VI/6, GTA VI/6.)
- Ruling: motor komut süre sınırı boşta kalma süresine göre (çıktı geldikçe uzar) + geniş mutlak tavan; topla dökümü/kareleri yeniden kullanır.
- Ruling: ön kapı retleri ayrı bütçe (`on_kapi_turu` ≤ 3), kontrol turu yemez; kontrol.py/kur.py karşılığı olmayan denetimler uyarı; z<1 kırpılır; kelime sınırı = hedef_wps × 59.
- Ruling: kurgu_bak hatası eskisi gibi iş `hata` (sessiz paketleme yok).
- Ruling: motor süreç kaydını süreç başına ayırmak (küçük madde) yapılmadı — kayıtlı motor komutları tek sırada birer birer koşar, kimlik/onayla kayıt dışı; çakışma yolu yok.
- Kod yazımı bu turdan itibaren Codex (gpt-6.2-sol, high); denetim Opus.

## B2 (hız)
- Ölçüm ortamı: bigfoot kopyası, `nice`; makine başka oturumlarca yüklüydü (yük ortalaması 3–30), duvar süreleri oynak; CPU (user) birlikte verildi.
- Render (montaj/kur.py): çekim başına parça + `ara/cekim/` önbelleği + `--taslak`. Soğuk tam render yük altında eskiyle aynı (eski 45–52 sn, 3 işçi 47–52 sn; x264 CPU sınırlı, paralellik duvar süresini kısaltmıyor). Önbellek: değişmeyen yeniden render 36 → 5,3 sn; tek çekim değişince 11,8 sn. Taslak (540x960, 15 fps) 14,4 sn (aynı yükte tam render 62 sn). Görüntü eskiyle ortalama 47 dB PSNR; kontrol 0.
- Ruling: soğuk render'da paralellik ölçülebilir kazanç vermedi; parça bölmesi önbellek için gerekli olduğundan tutuldu, varsayılan 3 işçi (CPU toplamı ~%10-15 artar). `MOTOR_KUR_ISCI` ile ayarlanır.
- topla: yerel işler paralel + tek whisper çağrısı (tek model) + içerik özetli önbellek (`MOTOR_ONBELLEK`, vars. ~/Library/Caches/shorts-studyo/motor). 3 video (108+144+730 sn): soğuk 445 → 352 sn (yeni koşuda yük 23–32 iken), aynı videolarla ikinci iş 1,1 sn. Çıktılar aynı (kare içerikleri aynı; döküm metni %99 aynı — whisper'ın kendi oynaklığı).
- Hata bulundu ve düzeltildi: motor.sh whisper'ı Python sürümü vermeden çağırıyordu; uv 3.14'ü seçiyor, ctranslate2 tekeri yok → çevrimdışı `zaman` adımı ve topla dökümü (sessizce) düşüyordu. Artık `--python ">=3.10,<3.14"` (`GTA6_WHISPER_PYTHON` ile değişir); topla döküm hatasını UYARI basar.
- Cartesia kelime zamanı: bayrak `seslendir.cartesia.kelime_zamani` (vars. false). Eşleme doğruluğu bigfoot'ta ölçüldü (kaynak zamanları whisper ile taklit edildi): 110/110 kelime, sapma ortanca 11 ms, p90 31 ms; `zaman` adımı 13,3 → 0,03 sn. Gerçek Cartesia SSE yanıtı alınmadı (ücretli): olay sırası, birikimli/artımlı timestamps ve kanal sayısı doğrulanmadı → bayrak kapalı kalır; açmak için bir gerçek deneme gerekir (kullanıcı onayı).
- mlx-whisper: kurulu değil (uv önbelleğinde yok), indirme yasak → eklenmedi (ölçülemeyen hızlandırma yapılmaz).
- Yapılmayan: topla meta tekrarını kaldırma (yt-dlp -j + indirme; ağ olmadan ölçülemez).
- Ruling: yarım kalan Cartesia SSE akışının ödenmiş kısmi sesi `ham.eksik.mp3`'e yazılır, ham.mp3/meta değişmez, komut 1 döner; yeniden ücretli deneme yalnız `--force` (insan) ile. Bayrak kapalıyken bu yol hiç çalışmaz.
- Taslak koşusu `taslak:<ad>` etiketiyle tek sırada; iş kaydını değiştirmez; `durdur` iş koşusu yoksa taslağı iptal eder; kurcalanmış işte 422.
- B2 son durum: TS 920 (yük altında altin/is-akisi-uretim'de zamana duyarlı 3 test düştü, ayrı koşuda 125/125), pytest 384+1 atlandı; Opus: kritik yok, son tur bulguları kapatıldı.

## B3
- Cartesia tek ücretli deneme (kullanıcı onayı ana oturum üzerinden, 26 Kas): 1 SSE çağrısı, 105 karakter (21 kelime), sonic-3.6, geçici kök. Akış eksiksiz (done geldi, hata yok); 21 kelime zamanı; mp3 kayması 0. Whisper'a göre sapma: ham seste ortanca 60 ms, en kötü 200 ms (20/21 kelime eşleşti); `sik` eşlemesinden sonra ortanca 60 ms, en kötü 311 ms. Not: "a" gibi kısa kelimelerde start=end (sıfır süre) geliyor. Öneri (açılmadı): bayrak varsayılan açılabilir — ~13 sn whisper turu kalkar, sapma altyazı için yeterli (≈2 kare); risk: yalnız tek kısa örnek, sıfır süreli kelimeler. Karar ana oturumun/kullanıcının.
- Kanca kuralı: kullanıcı ana oturuma bıraktı (26 Kas), ana oturum kararı: ilk cümlede oyunun resmi tam adı da kabul edilir (GTA 6 için sabit "Grand Theft Auto VI"; diğer oyunlarda is.json > oyun.ad). Başka takma ad genişlemesi yok; büyük/küçük harf duyarlı; kontrol.py'nin diğer kuralları aynı.
- Kullanıcı kararı (26 Kas, ana oturum aracılığıyla): Cartesia kelime zamanı bayrağı varsayılan KAPALI kalır ("Kapalı kalsın").
- Siyah/bulanık tekrarı: bulanık tespiti siyah örnekleri dışarıda bırakır (cd1fe1e içinde, test_kare_analiz).
- B3 kanıtları: stil hazır ayarları aynı karede dört farklı görünüm (klasik/temiz/sinema/vurgulu); döngü kapanışında son kare ile ilk kare ortalama mutlak farkı 44,0 → 7,5; kare analizi bigfoot kaynaklarında siyah/donuk bölümleri doğru buldu (gözle doğrulandı; video sonu "Thanks for watching" kartı donuk), 730 sn 60 fps video 36 sn.
- Ruling: kalıp seçimi üçlü birleşim düzeyinde (27 birleşim) en az kullanılan; analiz bulguları ajana "kaçın, gözle doğrula" sezgisi olarak verilir (kesin kural değil); özgünlükte geçici müzik ve klasik stil ortak sayılmaz.
- Ertelenen (B4): `muzik_degistir` (bitmiş işte yalnız ses yeniden karma); otomatik SFX yerleşimi (kitaplıkta `tur: sfx` var, yerleşim yok); döngüde ilk karenin altyazısı son saniyede üst üste biner (bilinen, küçük).
- B3 son durum: TS 956/956, denetle temiz, pytest 434 + 1 atlandı; Opus dar denetim 1 kritik + 4 önemli + 2 orta → hepsi düzeltildi (yeniden denetim koşulmadı; düzeltmeler testli).

## B4
- Kaynaklar iş bitince disk ≥ 5 GB ise saklanır (tek çekim ve varyant için); bakım ucu siler.
- Varyant: ayrı iş dizini `isler/<ad>-v-N` (is.json yok), ajansız deterministik yeniden zamanlama (gövde kelimeleri eşlenir); ücretli ses yalnız `POST /varyant` + `ucretli_onay: true` ile, tek kez; ham ses saklanır. Ana video değişince varyantlar `eski`.
- Yan koşular (taslak, müzik değişimi, tek çekim, varyant) iş kaydının asama/durumunu değiştirmez; müzik değişimi ve tek çekim niyet dosyasıyla açılışta kurtarılır.
- Ortam olayı (27 Kas): `~/.cache/uv` bilinmeyen bir nedenle boşaldı; ana oturum onayıyla yalnız projenin paketleri PyPI'den geri indirildi (uv önbelleği 704 MB; whisper modeli yeniden inmedi).
- B4 son durum: TS 1037/1037, denetle temiz, pytest 443 + 1 atlandı. Opus 2 dar denetim; bulgular düzeltildi (son tur yeniden denetlenmedi, testli).
- Önerilen, onay bekliyor (27 Kas): `POST /api/is/:ad/varyant/:kimlik/yenile` — eski ya da hatalı varyantı AYNI kimlikle, saklı ham sesi (ses önbelleği isabeti, ücretsiz) kullanarak yeniden zamanlama + render + kontrol ile yeniden üretir; ücretli çağrı yapmaz (ses önbelleği tutmazsa 409 ve yeni ücretli varyant gerekir). Bugün eski varyantlar 3 hakkına sayılıyor ve yeni varyant yeniden ücretli. Ana oturum ya da kullanıcı onay verince yapılacak.

## B5: iş silme ve yeniden adlandırma (30 Kas)
- Yeniden adlandırma yalnız `is.json > baslik`'ı değiştirir. Klasör, iş adı, paket kimliği ve rotalar aynı kalır (ana oturum kararı). Böylece yollar, medya bağlantıları ve paketler kırılmaz. Paket dosyaları (YAYIN.md) güncellenmez.
- `islenen.jsonl` satırı silinmez. Bu satır yalnız paket çıkınca yazılır, yani bitmiş bir konuyu gösterir. Satır kalırsa konu taramada yeniden önerilmez ve yüklenmiş bir videonun kopyası istemeden üretilmez. Konuyu yeniden açmak ayrı ve bilinçli bir işlem olmalıdır (bugün yok).
- Keşif kaydı silinmez. Keşif birden çok adayı ve kaynak doğrulamasını taşır; bir iş silinince öteki adaylar ve geçmiş kaybolmamalı.
- Silinmeyenler: müzik kitaplığı ve YouTube'daki videolar. Önizleme yalnız yerel kopyaların silindiğini söyler.
- Silme sıraya girer, ama sıra başka bir koşuyu yürütüyorsa beklemez: 409 `sira_mesgul` döner. Silme korunan köklere yazar ve ajan koşarken yapılamaz. Beklerse HTTP yanıtı dakikalarca asılı kalırdı.
- Yeniden başlatılabilirlik: önce günlük (`.silme-<ad>.json`) yazılır, hedefler `.silinen-*` adına taşınıp silinir, açılışta kalanlar tamamlanır. Hedef bağ ise ya da beklenen kökün doğrudan çocuğu değilse silinmez (bakım temizliğiyle aynı güvenlik).
