# Şarkıyı nasıl anlatıyoruz: sabit anlatı şablonu (v3.1, 2026-11-16)

`script/narration.json` yazılmadan önce okunur (`workflow/sarki-bolumu.md` adım 5).
- v3, v2.1'in yerine geçer. Kullanıcı kararı: v6'daki cümleler manşet gibi ve duygusuz kalıyordu. Bu yüzden ekran başına iki tam cümle yazılıyor, daha uzun cümlelere izin var ve sonda döngü yerine sönme var.
- Önceki sürüm (v2.1: ana + detay + bağlayıcı) `script/v6/` örneğinde duruyor.

## Dört bölüm (sabit sıra)
| # | Bölüm | Ne söyler | Örnek (Hotel California v7) |
|---|---|---|---|
| 1 | **Başlık** | Merak uyandıran bir giriş: şarkı hakkında yaygın sanının tersi ya da bir çelişki. İlk 2 sn'de kapak karesiyle birlikte okunur. | "Bu şarkı, Kaliforniya'ya yazılmış bir güzelleme değil. / Anlattığı hikâye çok daha karanlık." |
| 2 | **Tarihçe** | Kısa künye: grup, yıl ve en fazla tek bir başarı ya da doğuş bilgisi. Yazar adları ve ek bilgiler `caption.md`'ye gider. | "Eagles, Hotel California'yı 1976'da yayımladı. / Şarkı birkaç ay içinde ABD'de bir numaraya yükseldi." |
| 3 | **Anlam** | Önce şarkının hikâyesi kendi cümlelerimizle anlatılır (kim, nerede, ne oluyor). Sonra ne anlattığı açıklanır: yazarın ya da grubun yorumu. Bu bölüm 2–3 ekran sürer. Arkada şarkının kendi imgeleri görünür. | "Şarkıda, gece çölde yol alan yorgun bir yolcu uzakta bir ışık görür. / Geceyi geçirmek için o otelde durur." … "Henley'e göre ise asıl konu, Amerikan rüyasının karanlık yüzüydü." |
| 4 | **Kapanış** | Tek satırlık, hikâyeyi düşündüren kısa bir son (soru olabilir). Ardından ekran yavaşça söner; sönme bitince seri logosu (plak + PLAK ARKASI) belirir ve ~2 sn tam görünür kalır (kılavuz G5). | "Girmek kolay. Ya çıkmak?" |

## Ekran yapısı: cümle cümle (v3.1)
**v3.1 (kullanıcı geri bildirimi):** blokta aynı anda **tek cümle** durur ve okuma süresi dolunca yerini sonrakine bırakır. Her cümlenin **kendi görüntüsü** vardır. Aşağıdaki "iki cümle" bir anlam çiftidir (konu + devamı); art arda gelirler, üst üste durmazlar. Bir çift ≈ 3 ölçü sürer (cümle başına ≈ 1,5 ölçü, vuruşa oturur).

| Sıra | Cümle | Ne zaman gelir | Uzunluk |
|---|---|---|---|
| 1 | **1. cümle**: ekranın konusu | ekranın ilk vuruşu | ≤ 3 satır |
| 2 | **2. cümle**: 1. cümleyi sürdürür (sonuç, "ama", "çünkü") | 1. cümle okunduktan sonra | ≤ 3 satır |

- **İki cümle birbirine bağlanır:** okununca bir paragraf gibi akmalı, birbirinden kopuk başlıklar gibi değil.
- **Yerleşim:** bütün ekranlarda aynı yerde, altta sabit bir yazı bloğu var (y 1400–1680; 2026-11-17'den beri). Cümle blokta ortalı, ≤ 3 satır, ≥ 54 px (2026-11-17: uzun cümleler 2 satıra sığmadığı için 3 satıra izin verildi). Görüntü bloğun üstünde (y ≈ 180–1390) kesintisiz kalır.
- **Süre:** anlatım şarkının sözsüz girişine sığmazsa film bir iki ölçü uzatılabilir (HC v7: 18 ölçü, 58,5 sn; kapanış vokalin altında).

## Yazım kuralları
- **Gerçek cümle yaz:** her cümlenin yüklemi olur. "Müzik: Felder.", "1977'de ABD'de 1 numara." gibi künye/etiket dili kullanılmaz.
- **Anlatır gibi yaz:** biri arkadaşına bir hikâye anlatıyormuş gibi; sıcak, akıcı, merak ettiren. Soğuk hükümler ("Otel onu bırakmıyor.") ve slogan dili kullanılmaz.
- **Uzunluk:** cümle ≤ 16 kelime, ekranda ≤ 3 satır.
- **Okuma süresi (G13):** cümle, tamamen basıldıktan sonra harf (boşluksuz)/15 + 1,5 sn ekranda kalır; bunun 1,3 katından uzun kalmaz. Cümleler arasında yazısız boşluk olmaz.
- **Görüntü temposu (G14):** her cümleyle yeni kadraj/sahne; her ölçüde bir olay.
- **Görüntü–cümle eşleşmesi zorunlu değil:** görüntü şarkının dünyasını anlatır, yazı hikâyeyi taşır. Yalnız 3. bölümde arka plan anlatılanı görselleştirir.
- **Şarkı sözü alıntılanmaz, çevrilmez:** imgeler kendi cümlelerimizle anılır ("aynalar, şampanya").
- **Her cümle kaynaklıdır** (`facts`):
  - Şarkının içeriği için kaynak şarkının kendisidir (`kind: "song_content"`).
  - Yorum, tarih ve künye için ≥ 2 bağımsız kaynak gerekir.
  - Fact-check adımı geçilmiş olmalıdır.
- **Zaman:** saniye değil ölçü/vuruşla yazılır (`timeline.json`); ekran değişimleri ölçü başlarına oturur.

## Kontrol
1. İlk 2 sn'de başlık okunuyor mu (sessiz izleme)?
2. Her cümlenin yüklemi var mı; iki cümle birbirine bağlanıyor mu?
3. Anlam bölümü "hikâye → ne anlatıyor → yazarın yorumu" sırasında mı?
4. Kapanıştan sonra ekran sönüyor mu, ardından logo belirip ~2 sn tam görünür kalıyor mu?
