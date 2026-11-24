# Plan 2c — kararlar ve ertelenenler

Plan 2c (ekranlar) yürütülürken ana oturumun kullanıcı adına verdiği kararlar ve sonraki planlara devredilen bulgular. Kaynak: yürütme defteri (silindi; git geçmişi kayıttır). Dal `arayuz`, plan aralığı `38cb2ac..e0d99a5`.

## Sonuç

13 görev; her görev Sonnet ile yazıldı, Opus ile denetlendi (görev 7–11 ve 13'te 1–2 düzeltme turu). Son dal denetimi (Opus): kritik yok, 1 önemli + 6 küçük → tek düzeltme dalgası (`e0d99a5`), yeniden denetim temiz.
Son doğrulama (ana oturum): 655 TS testi, 129 Python testi geçti; `denetle` temiz; `./motor.sh kontrol bigfoot` 0; istemci derlemesi güncel; gerçek klasörlerde değişiklik yok.
Tarayıcı denemesi (ana oturum, geçici kökler, sahte ajan): oyun adı → tür → konu → metin onayı → üretim → paket; video oynadı (readyState 4), kare/kanca görselleri yüklendi, konsolda CSP ihlali yok.

## Kullanıcı adına verilen kararlar

- Plan yazımında: `bilinmiyor` iddia varsa "Onayla ve üret" ekranda ayrıca onay ister; metin yeniden yazılırken iş Üretim ekranında görünür ve düzenleme korunur; kenar listesinde tüm keşifler kalır; motor satırı sınırlayıcısı zamanlayıcısızdır (patlamanın son "N satır atlandı" satırı işin sonraki satırıyla yazılır).
- Tarayıcıda uçtan uca tıklamayı ana oturum yaptı (alt ajanların tarayıcı aracı yok). Yanlışsa: yalnız doğrulama yinelenir.
- Motor satırı olayları yalnız sıradaki motor adımlarında yazılır, ajan koşusu sırasında asla (bütünlük kapısı). Denetimde doğrulandı.
- Yalnız TS'ye dokunan görevlerde Python/Bigfoot her görevde değil, motor.sh'a dokunan görevlerde ve sonda çalıştırıldı. Yanlışsa: geç fark edilen kırılma (sonda temiz çıktı).
- Alt ajan commit'leri kendi modelinin Co-Authored-By satırını taşıyabilir.
- **Uyarı kabulü sunucuda da sınanır (plan dışı küçük sunucu değişikliği):** `uyarilari_kabul` yalnız yeni denetimin işaretlediği cümleler kayıttaki, kullanıcıya gösterilmiş uyarıların alt kümesiyse geçer; değilse iş yeni uyarılarla metin onayına döner. Gerekçe: kullanıcı görmediği bir uyarıyı kabul etmiş sayılmamalı. Yanlışsa: fazladan bir onay turu.
- Denetçi onaylı ek: `./motor.sh arayuz`, çalışan bir sunucu varken istemciyi yeniden derlemez (derleme `arayuz/`'a yazar → çalışan sunucunun kapısı kalıcı kilitlenirdi).
- Tür adı başlıklarda `/api/turler` kataloğundan gelir; bulunamazsa anahtar gösterilir.

## Plan 2b'ye devredilenler (gerçek ajan)

- Her olay yazımı `olaylar.jsonl`'ı baştan okuyor (sıra hesabı) → uzun render'da O(n²). Son sıra yol başına önbelleğe alınmalı.
- Kabul turunda `metin_denetle` yeniden koşuyor; gerçek ajan belirlenimsizse kabul yakınsamayabilir. Uyarıların üretildiği metnin sha'sı saklanmalı, eşleşen kabulde yeniden denetim atlanmalı.
- 2a'dan süren: ajan kum havuzu, kök dosya/araç yolu korumalarının bedeli (bkz. `plan-2a-kararlar.md`).

## Bekleyebilecek küçük bulgular

- Medya: açtıktan sonra fd ino/dev ile üst dizini yeniden doğrulama (TOCTOU daraltma); ELOOP/EACCES → 422; Range/0 bayt/FIFO testleri.
- İş ekleri: ekran yazıları toplam sınırı UTF-16 değil bayt; başlık dizisi toplam sınırı; okumadan önce boyut denetimi; çok baytlı ve şemaya uymayan paket.json testleri.
- İstemci: SSE 404/429'da 30 sn'de bir sonsuz yeniden deneme; kilit perdesinin arkası `inert` değil; takılan gövdede "sunucu hatası (200)"; ilk yüklemede taslak yoksa sahte çakışma paneli (kapalı başarısız); düzenleme deposu onaydan sonra temizlenmiyor; adım işaretleri `::first-letter` ile renklenmeyebilir; görsel `onError` yok; başlıkta süre yok; taslaktaki "N konu" alt başlığı yok.
- Araçlar: `guncel-mi` yalnız index.html varlığına bakıyor; motor.sh kilit ayrıştırması `kilitAl` ile tam eş değil; aynı anda iki başlatma yarışı (README uyarısı); duman sunucusunda yığın izi ve `u.kapat` yok; `main()` SIGHUP/ikinci sinyal işlemiyor.
- Testler: yük altında zamanlamaya duyarlı birkaç test (butunluk.test:174, durum.test:393, motor.test:333/377, sunucu.test:965, uctan-uca "tam yol") ara sıra düşebiliyor; tek başına geçiyorlar.
