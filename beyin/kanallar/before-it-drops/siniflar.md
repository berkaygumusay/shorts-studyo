# Before It Drops — Video sınıfları

| Sınıf | Program adı | Durum | Anlatım kalıbı |
|---|---|---|---|
| Film ve Dizi (`film-dizi`) | Before the Premiere | Açık | Bir karakterin yaklaşan yapım öncesindeki hikâyesi |
| Spor (`spor`) | Before Kickoff | Kapalı · yakında | Yaklaşan karşılaşmanın bir belirleyici eşleşmesi ve doğrulanmış bağlamı |
| Oyun (`oyun`) | Before Launch | Kapalı · yakında | Çıkış öncesi bir karakter veya mekaniğin geçmişi ve duyurulan dönüşü |
| Müzik ve Konser (`muzik-konser`) | Before Showtime | Kapalı · yakında | Yaklaşan konser veya çıkışla bağlantılı bir kariyer dönüm noktası |
| Siyaset (`siyaset`) | Before the Vote | Kapalı · yakında | Yaklaşan oylamanın tek bir konusu, taraf tutmayan dil ve sıkı kaynak denetimi |
| Teknoloji (`teknoloji`) | Before the Keynote | Kapalı · yakında | Resmî etkinlik öncesi tek ürünün geçmişi ve açıklanan yenilik |

## Film ve Dizi anlatım kalıbı

5 Aralık 2026 kullanıcı kararı (Doomsday #1 düzeltmelerinden). Her BID bölümü için geçerlidir, karaktere özel değildir.

**Biçim**
- Her video bir karaktere odaklanır. Süre hedefi **55–60 sn** (profil sınırı 60 sn; YouTube Shorts'ta 60 sn üstü telifli içerik riski taşır).
- İngilizce anlatım **14–17 cümle, yaklaşık 150–175 kelime**. Cartesia hızı **1.2** (`--speed 1.2`).
- Cümleler arası boşluk en az: TTS sonrası her klibin baş sessizliği ilk kelimeden 0,03 sn öncesine, son sessizliği son kelimeden 0,08 sn sonrasına kırpılır; kelime zamanları aynı miktar kaydırılır.
- Seslendirilen metinde (`say`) özel adlardan sonra iki nokta kullanılmaz ("Avengers Doomsday"); ekranda iki nokta kalabilir. Sayılar ve kısaltmalar yazıyla okunur.

**Anlatım sırası (geçmiş ağırlıklı)**
1. **Kanca (1 cümle):** yaklaşan filmdeki durumuna dair çarpıcı, doğrulanmış bir gerçek.
2. **Kim (1 cümle):** yaratıcılar ve ilk çıkış.
3. **Köken ve geçmiş (6–8 cümle, anlatımın en az yarısı):** doğduğu yer ve o yerin kendisi (ör. ülke, şehir, krallık), ailesi, onu biçimlendiren olay, ilişkiler ve düşmanlıklar, dönüşümü. Önemli kişi ve yerler ayrı cümle alır.
4. **Ekrandaki geçmişi (2–3 cümle):** önceki film ve dizilerde kim oynadı, ne oldu; film adı ve yılıyla.
5. **Bu filmde ondan beklenenler (2–3 cümle, kapanıştan hemen önce):** 5 Ara 2026 kullanıcı kararı, her karakter için.
   - Önce **doğrulanmış** olanlar: resmî fragman/teaser'da görülenler, oyuncunun ve yapımcıların kayıtlı sözleri.
   - Sonra **söylentiler ve duyumlar**: ekranda "Rumor:" ya da "Reportedly" ile açıkça işaretlenir, kaynağın türü söylenir ("one report says…") ve doğrulanmadığı belirtilir ("Marvel hasn't confirmed it"). Doğrulanan şey söylentinin içeriği değil, **en az iki bağımsız yayında bildirilmiş olmasıdır**; olgu kaydının `claim` alanı "RUMOR (reported, not confirmed…)" diye başlar.
   - Söylenti hiçbir zaman kesin bilgi gibi yazılmaz. Sızdırılmış görüntü ya da senaryodan olay örgüsü ayrıntısı (spoiler) kullanılmaz (ana oturum kararı; kullanıcı değiştirebilir).
6. **Kapanış sorusu (1 cümle):** vizyon tarihiyle bağlı.

Yer açmak için zayıf cümleler birleştirilir ya da çıkarılır (ör. yalnız tanıtan cümleler, oyuncunun kaç yıldır oynadığı).

**Seri düzeni (Doomsday, 5 Ara 2026 kullanıcı kararı)**
- Günde 2 bölüm. Seri boyunca stil **Series Stained Glass**; stil seçimi adımı atlanır, kullanıcının tek kapısı metin + ücret onayıdır (iki bölümün metni birlikte onaya sunulabilir).
- Plan ve tarihler `kanallar/before-it-drops/bolumler/.seri-doomsday.json`'da (25 karakter, 18 Ara'ya kadar).
- Müzik: katalog genişleyene kadar tek parça, kullanıcının seri boyu tekrar izniyle.

**Çizim**
- Her cümlenin kendi sahnesi olur; aynı kompozisyon iki cümlede tekrar etmez.
- Adı geçen **her kişi** tanınır çizilir: kostüm, renk, simge, saç, aksesuar ve yüz çizgileri (ör. Reed Richards: mavi takım, kır şakaklar, uzayan kol; Mephisto: kırmızı ten, boynuzlar, pelerin, alevler, parlayan gözler). Silüet ya da düz dikdörtgen yeterli değildir.
- Adı geçen yerler (ülke, şehir, kale) kendi sahnesinde mimari ayrıntıyla çizilir.
- Figürler ve önemli nesneler anlatım kutusunun (y ≈ 1120+) üstünde tutulur. Nesne ile figür üst üste binmez.
- Her panelde kamera itme/kaydırma hareketi vardır (hareket denetimi için).

**Kaynak ve dil**
Her bilgi iki bağımsız kaynakla doğrulanır. Resmî görseller yalnız çizim referansıdır; kareye görsel dosyası konmaz. Oyuncunun adı geçebilir; çizim oyuncunun yüzünün portresi olarak sunulmaz. İngilizce `official` sözcüğü yalnız Disney veya Marvel kaynağı destekliyorsa kullanılır.
