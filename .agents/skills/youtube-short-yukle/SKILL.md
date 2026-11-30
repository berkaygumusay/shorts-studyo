---
name: youtube-short-yukle
description: 'Use when the user asks to upload a prepared Easter Egg Lab video or Short to YouTube Studio in Chrome, such as "videoyu yükle", "Short’u Studio’ya yükle", or "upload the video as private".'
---

# YouTube Studio’da Gizli Short yükleme

Kullanıcının belirli, hazır bir videoyu yükleme isteği, o videoyu Easter Egg Lab kanalına **Gizli** olarak yüklemek için yeterlidir. Rutin yükleme onayını tekrar isteme. "Yayına hazır mı?" gibi bir inceleme isteği yalnızca durum değerlendirmesi başlatır.

## Videoyu ve kanalı eşleştir

- Kullanıcının seçtiği sürümü kullan. Son onaylı sürüm birden fazla pakette varsa verilen yolu veya en güncel onaylı düzenlemeyi esas al. Varsayılan dosya, paketin `paket-bilgi.json > video` alanındaki ana MP4’tür. `-paylas.mp4` daha küçük paylaşım kopyasıdır.
- Paketin `YAYIN.md` dosyasından başlığı, açıklamayı ve kaynakları, `KONTROL.md` dosyasından teknik sonucu oku. Özgün başlık seçimi verilmediyse paketteki isabetli öneriyi seç. Açıklamaya doğrulanmış metni, klip künyelerini ve uygulanabilir müzik atıflarını gir.
- Tercihi belli olan ayarlarla ilerle. Dosya veya hedef kanal belirsizse, teknik kontrol başarısızsa ya da yayın metninde çözülemeyen bir eksik varsa önce o eksikliği çöz. Teknik düzeltmeden sonra kontrolü yeniden çalıştır. Düzeltme kullanıcının seçtiği ana videoyu değiştiriyorsa yeni sürümün onayı gerekir. Kullanıcı girdisi gerçekten gerekiyorsa yalnızca eksik kararı sor. Kaynak atfını izin veya lisans olarak kaydetme.
- Chrome’da oturum açık **Easter Egg Lab**, `@easteregg_lab` kanalını doğrula. Studio kanal kimliği `UCosHxddbFF6ubTdq7Wsq8Ew`. Hedef ekran [Studio İçerik](https://studio.youtube.com/channel/UCosHxddbFF6ubTdq7Wsq8Ew/content).

## Chrome’da yükle

1. **Oluştur → Video yükle → Dosya seç** yolunu kullan. Herhangi bir aşamada tarayıcı politikası işlem anında şart kabulü gerektiriyorsa kabul adımından önce dur ve gereken kullanıcı onayını al. Araç kullanıcının bizzat işlem yapmasını gerektirirse kontrolü devret.
2. Dosya seçicide tam yolu doğrula. macOS’ta **⌘⇧G** ile paket klasörüne git, doğru MP4’ü seç ve dosya adıyla klasörü kontrol ettikten sonra **Aç**’a bas. Yol girişi yapıştırmayı almıyorsa erişilebilirlik aracındaki düzenlenebilir yol alanını kullan.
3. **Ayrıntılar** bölümüne başlık ve açıklamayı gir. Kanalın tarayıcı varsayılanları video dili **İngilizce**, kategori **Oyun** ve görünürlük **Gizli**. Gerekli kitle ve içerik beyanlarını videonun gerçek içeriği ve kullanıcının talimatına göre doldur. Ayrı altyazı dosyası veya kapak istenmişse paketteki dosyayı ve Studio’nun sunduğu seçeneği kullan.
4. **Kontroller** bölümünde Studio sonucunu oku. Kısıtlama çıkarsa onu raporla. **Görünürlük** ekranındaki seçim farklıysa **Gizli**’ye geçir. Seçimi doğrulayıp **Kaydet**’e bas. Bu akış videoyu herkese açma, planlama, paylaşma veya yorum gönderme işlemlerini kapsamaz.
5. **İçerik → Shorts videoları** (uzun videoda **Videolar**) listesinden doğru başlığı ve **Gizli** durumunu doğrula. Kullanıcıya Studio bağlantısını ve işleme veya telif kontrolünün gerçek durumunu ver. Studio kontrolü, kaynakların kullanım hakkını doğrulamaz.
6. Studio’da **Gizli** durumu doğrulandıktan sonra depo kökünden `bin/yukleme_kaydet.py --paket <paket klasörünün adı> --video-id <Studio'daki video kimliği> --kanal <yüklenen kanalın @etiketi>` komutunu çalıştır. Video kimliği belirsizse komutu çalıştırma; kullanıcıya bildir.

## Kesinti olduğunda

Dosyayı seçmek bir Studio taslağı oluşturabilir. Kesinti sonrasında yeni yükleme başlatmadan önce aynı başlık, özgün dosya adı veya bilinen video kimliğiyle taslak ve içerik listesini kontrol et. Kesin eşleşen taslağı sürdür. Bu yüklemenin kaydı tamamlanmışsa ayrıntıları doğrula. Görünürlüğü farklıysa Gizli olarak kaydedip tekrar doğrula. Eşleşme belirsizse incelemeye devam et. Bir kopyanın oluşmadığı doğrulanırsa yeniden dene.

Doğrulanan yükleme `ayar.json > yukleme.kayit` dosyasında zaten kayıtlıysa yeniden yazma. Aynı paket için son satır geçerlidir; yinelenen kayıt zararsız ama gereksizdir.
