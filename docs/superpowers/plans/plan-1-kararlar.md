# Plan 1 — kararlar ve ertelenenler

Plan 1 yürütülürken ana oturumun kullanıcı adına verdiği kararlar (Ruling) ve Plan 2/3'e devredilen küçük bulgular. Kaynak: yürütme defteri.

```
Ruling: worktree yok, ana checkout'ta `arayuz` dalı — isler/bigfoot git dışı ve regresyon ölçütü ona bağlı; kullanıcı dalı onayladı — yanlışsa: dal silinir, main'e dokunulmadı.
T1 impl DONE: 9afdcbc,5adb7ae,1b681ab. Ruling: T1 denetim aralığı 5adb7ae..1b681ab — ilk iki commit önceden var olan Cartesia işi ve belgeler, görev kodu değil — yanlışsa son dal denetimi yakalar.
Task 1: complete (commits c0c0f46..1b681ab, review clean). ⚠️ maddeleri elle doğrulandı (başlangıç dosyası var, ONAY.md commit'lerde yok).
Parked (Minor, T1 denetimi): (m1) noktalı adda çift boşluk ilk cümleyi böler; (m2) kuyruk_dizini kimlik önekini doğrulamıyor (`../x--y`); (m3) oyun sözlük değilse AttributeError; (m4) kisa(ad) yükleme anında denetlenmiyor; (m5) bant_gecer kesme işareti eşdeğerliği yok; (m6) kuyruk_koku/MOTOR_KUYRUK testi yok.
Ruling: m2,m3,m4,m6 → Task 3 dağıtımına eklenir (kuyruk_dizini orada kullanılıyor, yol kuran işlev) ; m1,m5 → Task 5 dağıtımına (kontrol orada kullanıyor) — küçük, ayrı tur açmaya değmez — yanlışsa son denetim yakalar.
T2 review r1: Needs fixes (2 Important). Ruling: varsayılan dışı oyun --tur olmadan SystemExit — GTA sorgularıyla yanlış oyun kuyruğu dolmasın; spec türleri katalogdan zorunlu kılıyor — yanlışsa tek satır geri alınır. Fix round 1 → implementer resumed.
Task 2: complete (commits 1b681ab..8b92f31, review clean)
Task 2: minor (deferred): DOLGU'da GTA'ya özel sözcükler (leonida, vice, city, jason, lucia, rockstar) her oyunda eleniyor; sorgulari_uret docstring güncel değil; "GTA VI" takma adıyla --oyun verilirse varsayılan sayılmıyor.
T3 review r1: Needs fixes (1 Important: topla testi boş kanıt). Ruling: denetçinin Minor'ü "tarama satırı hedef kuyrukla denetlenmiyor" Important'a yükseltildi — planın Review Focus #4'ünü (oyunlar karışmaz) delen tek yol — maliyeti: küçük bir denetim + test.
Task 3: minor (deferred): yanlış --oyun boş klasör bırakır; goster yolu MOTOR_KUYRUK'ta yanlış etiket; yalıtım testi tek yönlü.
Task 3: complete (commits 8b92f31..c486598, review clean)
Task 3: minor (deferred): hatalı --ek-kaynak boş kuyruk klasörü bırakabilir; test gerçek isler/x yokluğuna dayanıyor (benzersiz ad daha iyi).
Task 4: minor (deferred): save yarıda kalırsa kısmi dosya; eski kontrol/tmp/ temizlenmiyor.
Task 4: complete (commits c486598..ae7b469, review clean)
Task 4: minor (deferred): --zamanlar'da tüm kareler başarısızsa ffmpeg hata metni kayboluyor; `%%` içeren --cikti reddediliyor.
T5 impl DONE_WITH_CONCERNS: e5b6b04, 91c6a41 (base ae7b469). Endişe: 40 karakterlik kısa ad 48 px tabanda sığmıyor → açık hata yolu. Ruling: bant tek satır kalır; kisa_ad kısa olmak zorunda (≈≤20 karakter), bunu Plan 2'de 1. aşama ajanı üretir ve sunucu doğrular — iki satırlı bant kapsam dışı — yanlışsa Plan 3'te eklenir.
T5 review r1: Needs fixes. Ruling (plan-mandated bulgu): 48 px taban kaldırılır, küçülme döngüsü ae7b469'daki haline döner; taşma hatası yalnız ayar.oyun varken — spec "ayar.oyun yoksa GTA 6 gibi davranır" planın 48 px sayısından üstündür — maliyet: oyunlu işlerde 36 px'e kadar küçük bant. Ruling: bant_gecer harf duyarlı (base `"GTA 6" in ub` ile aynı sonuç) — "kural gevşemez".
Task 5: minor (deferred): hatalı ayar.oyun kontrol'de traceback; kıvrık/düz kesme farkında vurgu rengi kayboluyor; ilk cümlede 2+ boşluk artık kabul (m1'in bilinen sonucu).
Task 5: complete (commits ae7b469..ff13143, review clean)
Task 5: minor (deferred): taşma hata metni elle yazılmış ust_baslik.metin durumunu anmıyor; oyunsuz GTA testi yalnız exit 0'a bakıyor.
Task 6: complete (commits ff13143..6dc037a, review clean)
Task 6: minor (deferred): paket-bilgi kaynak sırası sözlük sırasına bağlı (sorted değil); bozuk muzik.json paket.py'yi çökertir (gecici_muzik ile farklı ele alış); bozuk ffprobe çıktısında traceback; anlatım yokken gecici_muzik testi yok; MOTOR_INCELEME="" gerçek dizine düşer.
T7 review r1: Needs fixes (1 Important: kuyruk dizini/kimlik öneki belgelerde kisa_ad'dan diye yazılmış; kod tam adın kısaltmasını kullanıyor — yanıltıcı ifade benim dağıtımımdan geldi). Ruling: motor.sh muzik-gecici ek argümanları iletsin (tek satır) — belgelenen --uzerine-yaz başka türlü çalışmıyor. Minor 1-9 bu turda düzeltilir (belge, ucuz).
Task 7: complete (commits 6dc037a..698558e, review clean)
Task 7: minor (deferred): README kanca kuralı kisa_ad/takma ad/harf duyarlılığını anmıyor; "sunucunun" sözcüğü "Sunucu kipi" ile karışabilir.
Ruling: T8 yalnız bir sonuç notu commit etti; ayrı görev denetimi açılmaz, diff son dal denetimine dahil — kod değişikliği yok — yanlışsa son denetim yakalar.
Task 8: complete (commits 698558e..0dab887, final review'a devredildi)
Plan 2'ye taşınan bulgular (kod hatası değil, makine kümelemesinin sınırı): adayların çoğu liste videosu/gürültü; tek "hazir" aday iki farklı liste videosunun eşleşmesi; aynı gizem (Spider Web) iki kümeye bölünmüş; yanlış oyun videoları (RDR1, Undead Nightmare). → Konu aşamasında ajanın kümeleri birleştirip ayıklaması zorunlu, makine çıktısı doğrudan karta dönüşemez.
Task 8: minor (deferred): ONAY.md'deki onay satırı `motor/motor.sh onayla` yazıyor (önceden var).
Final review: With fixes (4 Important, 7 Minor). Tek düzeltme dalgası → findings: final-review-fixes.md (base 0dab887).
Ruling (Important 2): işin oyunu için yetki sırası is.json > cekimler.json ayar.oyun > varsayılan — is.json'ı topla/sunucu yazar, cekimler.json'ı kurgu ajanı; kapı ajanın dosyasından söz almasın — maliyeti: elle hazırlanan işte is.json yanlışsa onu düzeltmek gerekir.
Ruling (Minor 2 / m1): ad deseni `\s?`'e geri döner (base ile aynı); çift boşluklu ad kapalı yönde düşer — "kural gevşemez" spec maddesi m1'den üstün.
Ruling: GTA yazımları (gta-vi, grand-theft-auto-vi…) varsayılana eşlenir — Plan 2 1. aşama kanonik ad döndürecek; ikinci bir GTA kuyruğu oluşmasın.
Final fix wave DONE_WITH_CONCERNS: 0fd2fb2,1004a11,c049af9,9febc43 (base 0dab887). 114 test; kontrol bigfoot 0; kontrol.py tek satır.
Final fix wave re-review: Clean (18/18 addressed, 6/6 kısıt tutuyor).
Final: minor (deferred → Plan 2): eski özetsiz muzik.json artık muzik_gecici:false raporlar; onaylandi kayıtlarında tiklanabilir yok (eksik = false say); bozuk is.json traceback verir; ajan GTA is.json'ını ayar.oyun'a kopyalarsa GTA işi de sıkı bant taşma hatasına girer.
```
