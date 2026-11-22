# Plan 2a — kararlar ve ertelenenler

Plan 2a yürütülürken ana oturumun kullanıcı adına verdiği kararlar (Ruling), Plan 2b/2c/3'e devredilenler ve küçük bulgular. Kaynak: yürütme defteri.

```
Ruling: worktree yok (Plan 1 ile aynı gerekçe: isler/bigfoot git dışı, regresyon ölçütü).
Ruling: üretim sürerken keşif yapılamaz (tek sıra) — kapıların yanlış alarmını önler; kullanıcıya bildirildi — yanlışsa Plan 2c'de keşfe ayrı okuma-yazma kilidi.
Ruling: tarayıcı girişi tek kullanımlık adres + HttpOnly çerez — yerel süreçler belirteci okuyamasın.
Ruling: N. görevin denetimi ile (N+1). görevin geliştirmesi, dosyaları ayrıksa aynı anda yürür; düzeltme turları yazan başka ajan yokken yapılır — duvar saati yarıya iner — yanlışsa: bir düzeltme turu sonraki görevin tabanını değiştirir, o görevin denetimi bunu görür.
Task 1: complete (commits 39a5e4f..263450a, review clean)
Task 1: minor (deferred): tara.py küme kanal sayımı kimlik+ad karışık küme (dogrula ile farklı kural); göreli MOTOR_ISLER kur'da kanca döngüsünü kaçırır (sunucu mutlak yol verir); onay-anı tiklanabilir testi değişiklik olmadan da geçiyor; tara v'de tüm ayrıntı JSON'ı tutuluyor.
Task 2: complete (commits 263450a..924e9cd + 0d15072, review clean)
Task 2: minor (deferred): harf testi büyük-küçük duyarlı dosya sisteminde sessizce atlanır; üç test yalnız "isler" alt dizgesini arıyor.
T3 review r1: Needs fixes (2 Important). Ruling: adım bitti/hata'ya yalnız suruyor'dan geçer (plan boşluğu: kapılar yalnız →suruyor'da çalışıyordu) — maliyet: akış her adımı önce suruyor yapmak zorunda (zaten yapacak).
Ruling (T3 r2): kapılar →bitti'de de denetlenir; bekliyor'a geri dönüş yalnız suruyor'dan, bitti/hata'dan yalnız sifirla; sifirla sonraki adımları da sıfırlar — yeniden denetçi açık buldu (kontrol sıfırlanırken paket bitebiliyordu); T11/T12 buna dayanacak — maliyet: küçük ikinci tur. T5 uygulayıcısı bitince gönderilecek.
Task 4: minor (deferred): kaynaklariSil'de denetle-sonra-sil yarışı (yerel erişim ister); isler kökü sembolik bağken test yok.
Task 5: complete (commits d34e43f..5bb4684, review clean)
Ruling: T5 minor 1 (sahte ajan test kipinde gerçek depoya yazamasın) ve minor 2 (konular/video_idler .min(1), zaman negatif olmasın) → Task 6 dağıtımına ayrı commit olarak eklenir — sahte ajan, test kipi korumasını aşan tek yazıcı.
Task 5: minor (deferred): taslak testi iç içe ayar anahtarlarını ve "aynı kaynaktan ≤4 sn" kuralını denetlemiyor; yanlış adlı senaryo dosyası sessizce atlanır.
Task 3: complete (commits 924e9cd..25ba65f + d34e43f + 278e966, review clean)
Task 3: minor (deferred): sifirla bilinmeyen adımda sessizce yalnız temizlik'i sıfırlar; sha alanları temizlenirse (b)/(c) durumları yalnız çağıranın düzgün tutmasına bağlı → T11/T12'de metne geri dönüşte sha'lar sifirla'dan ÖNCE temizlenmez, birlikte yazılır (planda var).
Task 4: complete (commits 0d15072..fe7ce2f + 8f580eb + 30708e0, review clean)
Task 4: minor (deferred): iptal testleri başarısızlıkta yardımcı süreçleri temizlemiyor (inatci.sh sonsuz döngü kalabilir); iptal, süreç grubundan kaçan torun boruyu açık tutarsa sınırsız bekler.
Ruling: __pycache__/node_modules/site-packages artık atlanmaz, stat imzasıyla (içerik özeti olmadan) izlenir; imza = size,mtime,ctime,ino,mode,nlink; korunan liste: arayuz/ tümü, .venv/ tümü, .git/config, install.sh, ajan-kur.sh eklendi; izinli yol altında her sembolik/sert bağ ihlaldir — maliyet: kullanıcı ajan çalışırken elle pytest koşarsa yanlış alarm (kabul).
Ruling (T10-T12'ye taşınır): ajan koşusu sırasında sunucunun kendi yazdığı canlı dosyalar (işin olaylar.jsonl'ı, keşfin <kimlik>.olaylar.jsonl'ı) korumali()'ya izinli olarak verilir — aksi halde olay günlüğü yanlış alarm üretir — maliyet: ajan olay günlüğünü kirletebilir (yalnız görüntü).
Ruling: izin listesindeki DEĞERLER de doğrulanır (aralıklar, birlestir eşdeğerlik kuralı, sayac/flas şeması, paket metni sınırları); dondurulan dosyalar 0444 — maliyet: meşru ama aralık dışı bir kurgu reddedilir, ajan düzeltir.
Plan 2b/2c'ye not: katman panel metni ve sayac metni ajan yazımı ekran yazısıdır, kullanıcı onayından geçmez ve kontrol'ün ≤3 kelime kuralından muaftır → metin onayı ekranında ya da üretim sonrası gösterilmeli.
Ruling: daha önce onaylanmış kimliğe düşen konu karta girmez ("daha önce onaylandı") — aynı konuyu iki kez üretmek v1'de yok; onaylanmamış mevcut kayıt yeniden kullanılır — maliyet: kullanıcı aynı konuyu yeniden üretmek isterse elle kuyruğu temizlemesi gerekir (Plan 3'e todo).
Task 9: complete (commits 61f0b73..c19478a + 7faea6b, review clean)
Task 9: minor (deferred): "is zaten iptal edilmiş sinyal alabilir, önce sinyal.aborted denetle" sözleşmesi kaynakta yazılı değil → T10/T11 dağıtımına yazılır.
Task 6: complete (commits 30708e0..624a4cf + 851cd20 + 94dd738, review: yalnız Minor kaldı)
Task 8: complete (commits 3122b13..61f0b73 + c4d6b82 + 137a8ed, review clean)
Task 8: minor (deferred): yeni test yalnız ytDlpKaynagi'yi sınıyor, adaylariKur etkisi dolaylı; kara liste yalnız başlıkta (açıklama çekilmiyor).
Ruling (T11/T12/T13'e taşınır): sunucu, bir ajan koşusu sürerken korunan köklere (isler/, kesif/, kuyruk/, inceleme/, islenen) hiçbir şey yazmaz; HTTP isteğinden doğan kayıtlar bellekte tutulur ve sıradaki iş başlarken yazılır; okuma uçları bellek→disk okur.
Plan 2b'ye not: gerçek ajanın calismaDizini depo kökü olmamalı (depo içi her yazma sunucuyu kilitler); HTTP/listeleme katmanı kesifOku yerine KesifAkisi.oku kullanır.
Task 7: complete (commits 624a4cf..3122b13 + 6beef0a + f1d4114 + db909e1, review clean; 767 düşmanca taslak varyantından 682'si reddedildi, kabul edilen 85'in anahtar kümesi temel küme)
Ruling: mevcut işin dizini DIŞINDA bir yolu kapsayan her kapı ihlali sunucuyu kilitler (Butunluk.kilitle eklenir); yalnız kendi dizini → iş kurcalandi, sürdür/onay/düzelt reddedilir — maliyet: başka işe dokunan ajan tüm sunucuyu durdurur, kullanıcı yeniden başlatır.
Ruling: sürdür, onay bitmemiş işte yalnız motor kaydı zaten onaylandi ise devam eder; değilse konu yeniden seçilir (konuSec eski işi değiştirir); onayla'dan hemen önce motor kaydında hazir+tiklanabilir yeniden denetlenir; metniOnayla taslakSha alır (kullanıcının gördüğü taslak) — T13'e taşınır.
Task 10: complete (commits 137a8ed..7995eb0 + bde585b, review clean)
Ruling: kilit her sıra koşusunun başında, onayla/metniDondur/üretim kuyruğa alınmadan hemen önce denetlenir; sürdür ve üretim girişi onaylı metni sha ile yeniden doğrular; koşu anında taslak sha'sı yeniden karşılaştırılır.
Task 11: complete (commits db909e1..5a391da + 5 fix commits, review clean; ata dizin değiştirme saldırısı 5 varyantta kilitlendi)
Ruling: kurgu koşusunda taslak/metin.json baytları önce/sonra karşılaştırılır, fark = iş düzeyi kapı ihlali; 3 tur başarısızlıktan sonra Sürdür = "kurguyu yeniden dene" (tur sayacı sıfırlanır, seslendirme tekrarlanmaz).
Ruling: /api/* HEAD → 405; tek örnek kilidi <isler>/.arayuz.kilit (O_EXCL, pid); Sec-Fetch-Site yalnız same-origin/none; her POST'ta X-Arayuz: 1 başlığı zorunlu (T14 ve Plan 2c istemcisi gönderir).
Plan 2b'ye taşınan (denetçinin açık tespiti): aynı kullanıcıyla çalışan kabuk ajanını HTTP katmanı durduramaz (terminal geçmişinden belirteci okuyabilir, tarayıcı çerezine erişebilir, kendi örneğini başlatabilir). Gerçek ajan bir kum havuzunda çalışmalı: 127.0.0.1'e ağ yok, motor.sh/npm/node çalıştıramaz, terminal/tarayıcı profili/süreç denetimi yok.
Task 12: complete (commits ec9ccbc..20ff0ff + a9f267a + acecb1a, review: yalnız Minor)
Task 13: complete (review clean; gerçek süreçlerle 10×10 taze, 10×10 ölü-pid, 5×10 bayat kırıcı → her turda tam 1 kazanan)
Ruling: montaj/kur.py'deki tek satırlık düzeltme (cikti/ dizinini oluştur) kabul — gerçek motor hatası, kural/eşik değişmiyor; sunucunun yazdığı ayar.cikti yolu yeni işte dizinsiz kalıyordu — maliyet yok.
Ruling: T14 görev denetimi ile tüm dalın son denetimi aynı anda yürür; ikisinin bulguları tek düzeltme dalgasında toplanır — ikisi de salt okunur; zaman kazancı — yanlışsa: T14'e özgü bulgu son dalgaya girer, ayrı tur gerekmez.
Task 14: complete (commits 6d497d9..2f2a2b9, review clean — yalnız Minor)
Task 14: minor (→ son dalga): uçtan uca adım sırası arrayContaining ile (sıra denetlenmiyor); ihlal nedeni bin/kontrol.py olarak sabitlenmemiş; 423 yalnız bir uçta denetleniyor; bekleme toplamı test zaman aşımını aşıyor; kur.py düzeltmesine pytest yok; gerçek depoyu izleyen test1 eşzamanlı düzenlemeye kırılgan (bilinçli).
Final review: With fixes (6 Important, ~10 Minor). Tek düzeltme dalgası → final-review-fixes.md (base 2f2a2b9), A–F commit grupları.
Ruling: her ajan ihlali (keşif dahil) sunucuyu kilitler; kilit <isler>/.arayuz.kilitli dosyasıyla kalıcı, açılış onu görünce reddeder (insan siler); başka işin dizinindeki ihlal o işi kurcalandi yapar — maliyet: yanlış alarmda insan dosyayı silmek zorunda.
Ruling: onaylanacak ve indirilecek kayıt, tıklanan kartın video kimlikleriyle aynı olmalı (kart_videolari).
Ruling: araç ikilileri (bash, python3, uv, ffmpeg, ffprobe, yt-dlp, node, npm, npx), PATH dizinlerinin listesi ve depo kökünün listesi + kök dosyaları bütünlük kapısına eklenir.
Ruling: metin-onayla 202 döner (Plan 2c sözleşmesi); motor satır akışı Plan 2c'ye.
Final fix wave DONE_WITH_CONCERNS: e1d9e52..c3b6c86 (6 commit). vitest 467 (×2), pytest 127, kontrol bigfoot 0, anlık görüntü 25–33 ms. Endişe: F6 ilk sürümü gerçek isler/bigfoot/cikti/bigfoot.mp4'e sert bağ açtı, kaldırıldı (içerik ve mtime aynı, ctime değişti).
Final fix wave re-review: Clean (A1–F8 hepsi addressed, 6 kısıt tutuyor).
Final minor (→ Plan 2b/2c): kök dosyalar (README vb.) içerik korumalı — ajan çalışırken elle düzenlemek kalıcı kilit; ~/.local/bin ve /opt/homebrew/bin listeleri korumalı — ajan çalışırken brew/uv tool install kalıcı kilit; kilit iletileri hâlâ "yeniden başlat" diyor (işaret dosyasının silinmesi gerekir); işaret dosyası existsSync ile denetleniyor (lstat daha sıkı).
```
