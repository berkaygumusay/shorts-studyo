# UI geri bildirimi (kullanıcı, 2026-11-29)

Ekran görüntüleri: `arsiv/ui-inceleme-2026-11-29/NN-*.png` (örnek verili `--onizleme`, 1440×900).
Bu liste ekran ekran kullanıcıya sorularak toplandı; en sonda yapılacaklar listesi var.

## Genel (her yerde)
- Kenar çubuğundaki işlere "…" menüsü: yeniden adlandır, sil (sistemdeki her dosya; onay sorulur). Ayrı görev olarak frontend + backend'e verildi.
- Oyun kutuları ("RDR2", "TotK" gibi harfli kutular) yerine oyunun küçük resmi; internetten alınabilir, olmazsa Codex ile üretilir. Her yerdeki oyun kutusu için.

## 1 — Ana sayfa
1. "Tamamlanmayanlar" bölümü kaldırılsın.
2. Videoların ve sırada bekleyenlerin üzerine tıklayınca "…" menüsü çıksın; orada olması gereken genel eylemler eklensin.
3. Sırada bekleyenlerin üstüne gelince "Devam ettir" düğmesi çıksın; tıklayınca o işin ekranına geçilsin.
4. Bitmiş işlerin videosu ana sayfadaki küçük kutuda da oynatılabilsin.
5. Sol çubuk açılır kapanır olsun; bir düğmeyle sabitlenip sürekli açık kalabilsin.

## 2 — Yeni video (oyun arama)
- Çok boş.
1. Kartlar kötü görünüyor.
2. O sırada yapılan iş güzel gösterilmiyor; arkada neler olduğunu düz log gibi değil, güzel bir gösterimle görmek istiyor.
3. Ekranın sağında çok boşluk var, sayfa tam kaplanmıyor; arama çubuğu gereksiz duruyor. Bu kısım temaya uygun, daha "büyülü bir araştırma oturumu" gibi görünmeli.

## 3 — Tür seçimi
- Çok boş. Kartlar sönük.
- Oyun başlığındaki boş "RDR2" kutusu yerine oyunun küçük resmi (bkz. Genel).

## 4 — Tarama sürüyor
- Log gibi; ne kadar süreceği belli değil; bulunanlar (videolar/konular) canlı görünmüyor.

## 5 — Konu seçimi
- Diğer ekranlarda olduğu gibi çok fazla "çöp yazı" var; özellikle küçük gri yazılar göz yoruyor. Tamamen kalkmasın ama mümkün olduğunca az olsun. (Genel kural olarak her ekrana uygulanır.)
- Seçilemeyen konular seçilebilenlerle karışık görünüyor.

## 6 — Metin onayı
- Yazılar genel olarak hoş durmuyor; her şeyi aynı anda göstermek yerine sekme sekme olsun.
- Metin ve iddialar kopuk: hangi cümlenin hangi kanıta dayandığı görünmüyor.
- Alt çubuk kalabalık (düzeltme notu, iki onay kutusu, düğmeler).

## 7 — Üretim
- Log gibi: motor günlüğü düz satırlar; ne olduğu görsel anlatılmalı.
- Aşamalar listesi sıkıcı; zaman çizgisi gibi görünmeli.
- Ekranın alt yarısı boş kalıyor.

## 8 — Üretim hatası
- Hata anlaşılmıyor; neyin bozuk olduğunu ve ne yapılacağını söylemiyor.
- Çözüm önerisi ve tek tıkla çözüm yok.
- Kontrol raporu gömülü; düşen madde ekranda görünmeli.

## 9 — Bitmiş video
- Üstteki dosya yolu yazısı gereksiz.
- Bu ekran videonun son sürümünü gösteren bir galeri ekranı gibi olmalı; yandaki yazılar hoş görünmüyor. Ekranda genel bir "bitmemişlik" hissi var.
- Yayınla adımı yok.

## 10 — Yayın paketi (son karar ekranı)
- Burası gerçek bir "son ekran" olmalı: son ürün gösterilir; kapak, başlık, açıklama (caption) varyasyonları sunulur; kullanıcı son kararı burada verir.
- "YouTube'da yayınla" düğmesi buraya gelecek (Gizli yükleme; bkz. `.agents/skills/youtube-short-yukle`).
- LLM'in başlık, açıklama ve hashtag önerileri görünmüyor. Hashtag'ler güncel, tutulan/viral ve konuya uygun olmalı.
- Çok fazla "Kopyala" düğmesi; kapak seçimi zayıf; başlık/açıklama/hashtag burada düzenlenemiyor.

## 11 — Çekimler
- Teknik ve anlaşılmaz ("0,0–2,0 sn A Altyazı işaret" gibi ham bilgi).
- Çekimlerin küçük resimleri (zaman şeridi) yok.
- Tek çekimi yeniden üretmek karmaşık.

## 12 — Galeri
- Daha animasyonlu, daha kolay kullanımlı, daha premium olmalı.
- Üzerine gelince video önizlemesi yok.

## 13–14 — Kitaplık (Stiller, Müzik)
- Kullanıcı bu ekranları az kullandı; karar ana oturuma bırakıldı. Ana oturum kararı:
  - Stil kartları gri kutuda tek cümle yerine gerçek bir video karesi üzerinde önizlensin.
  - Müzik ekranı form gibi duruyor; dalga formu, çalma düğmesi ve etiketlerle görselleşsin.
  - Klasöre koyup "al" yerine sürükle-bırak eklensin. Lisans bilgisi yine zorunlu kalsın.

## 15 — Kuyruk
- Boş ve kuru; ayrı ekran gereksiz (ana sayfada/kenarda görünmesi yeter); sıralama sürükle-bırak olsun.

## 16 — Yapılacaklar
- Ekleme/çıkarma yok gibi duruyor (bulunamıyor); todoların kısa, anlamlı açıklaması yok.
- Kuru liste; ilgili videoya bağlı görünmüyor (videonun içinde/yanında görünmeli).

## 17 — Ayarlar
- Gerçek uygulamada da bozuk: yazılar dev ve bulanık (önizlemede de aynı). Teknik ve kalabalık; sade ve gruplu olmalı.
- Kullanıcı Ayarlar'ı pek kullanmadı.

---

# Yapılacaklar (öncelik sırasıyla)

## A. Hata ve kırık görünüm
1. Ayarlar ekranındaki dev/bulanık yazı hatasını düzelt (17).
2. Kenar "…" menüsü: yeniden adlandır, sil (önizlemeli, adı yazarak onay, her dosya). (frontend + backend görevleri verildi)

## B. Genel tasarım kuralları (her ekran)
3. Küçük gri "çöp yazı"yı en aza indir; yalnız işe yarayan bilgi kalsın (5, genel).
4. Ekranlar boş kalmasın; içerik genişliği pencereyi doldursun (2, 3, 7).
5. Harfli oyun kutuları yerine oyunun küçük resmi (internetten; olmazsa Codex ile üretilir) (genel, 3).
6. Düz log görünümü hiçbir yerde ana gösterim olmasın; süreç görsel anlatılsın, log isteğe bağlı çekmecede (2, 4, 7).
7. Sol çubuk açılır/kapanır, sabitleme düğmesi (1).

## C. Akış ekranları
8. Ana sayfa (1):
   - "Tamamlanmayanlar" kalksın.
   - Videolarda ve sıradakilerde "…" menüsü.
   - Sıradakilerin üzerine gelince "Devam ettir" (o işe gider).
   - Bitmiş videolar küçük kutuda oynatılabilsin.
9. Yeni video / araştırma (2): "büyülü araştırma oturumu" hissi.
   - Kartlar yeniden tasarlansın.
   - Arka planda ne olduğu güzel bir canlı gösterimle anlatılsın.
   - Gereksiz arama çubuğu ve sağdaki boşluk kalksın.
10. Tür seçimi (3): dolu, canlı kartlar; oyun başlığında küçük resim.
11. Tarama (4):
    - Görsel ilerleme ve aşamalar.
    - Tahmini süre.
    - Bulunan videolar/konular canlı akarak görünsün.
12. Konu seçimi (5): seçilemeyenler ayrı ve açıkça soluk ya da gruplu; daha az küçük yazı.
13. Metin onayı (6):
    - Sekmeli düzen.
    - Cümle ↔ iddia/kanıt bağlantısı (cümleye gelince kanıtı göster).
    - Sade bir alt onay çubuğu.
14. Üretim (7):
    - Görsel süreç: o anki aşamanın canlı görseli (render edilen kare, ses, çekim şeridi).
    - Zaman çizgisi biçiminde aşamalar.
    - Boş alt yarı dolsun.
    - Log çekmecede.
15. Üretim hatası (8):
    - Anlaşılır hata: ne bozuk, neden.
    - Çözüm önerisi ve tek tık çözüm.
    - Düşen kontrol maddesi ekranda.

## D. Son ekran
16. Bitmiş video + yayın paketi tek "son karar ekranı" olsun (9, 10):
    - Galeri gibi son ürün odaklı.
    - Dosya yolu kalksın.
    - Kapak, başlık, açıklama ve hashtag varyasyonları seçilebilir ve düzenlenebilir.
    - Hashtag'ler güncel/viral ve konuya uygun (backend: öneri üretimi).
    - "YouTube'da yayınla (Gizli)" düğmesi.
    - Tek "Kopyala" yerine toplu kopyala/indir.
17. Çekimler (11):
    - Çekim küçük resimleriyle zaman şeridi.
    - Teknik ham bilgi gizli.
    - Tek tıkla "bu çekimi yeniden üret".

## E. Diğer ekranlar
18. Galeri (12): animasyonlu, premium, kolay; üzerine gelince video önizleme.
19. Kuyruk (15): ayrı ekran kalksın; ana sayfa ve kenarda görsel ilerlemeli, sürükle-bırak sıralama.
20. Yapılacaklar (16):
    - Belirgin ekle/çıkar.
    - Her todo'ya kısa, anlamlı açıklama.
    - İlgili videoya bağlı ve videonun ekranında görünür.
21. Kitaplık (13–14): stil önizlemesi gerçek karede; müzik dalga formu ve çalma; sürükle-bırak ekleme.
22. Ayarlar (17): sade, gruplu, daha az teknik.

## Backend'e düşenler
- 16: güncel/viral, konuya uygun hashtag ve başlık/açıklama varyasyon üretimi; Gizli yükleme akışının uygulamadan tetiklenmesi (kullanıcı tıklaması, skill ile aynı kural).
- 5: oyun küçük resmi kaynağı (lisans/telif notu ile) ya da Codex ile üretim.
- 11, 14: canlı süreç için olay/görsel verisi (o anki kare, ilerleme yüzdesi, tahmini süre).
