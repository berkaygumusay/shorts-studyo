# Ajan adımı: YAZ (hızlı Shorts kalıbı, İngilizce, 25–45 sn)

`<OYUN>` = `cekimler.json > ayar.oyun.ad`, `<KISA AD>` = `ayar.oyun.kisa_ad` (ikisi de yoksa GTA 6). Kurallar: `README.md` "Kalıcı kurallar" tablosu.
- Süre 25–45 sn; 3,3–3,7 kelime/sn => ~90–150 kelime. Cümle 6–14 kelime, araya 2–5 kelimelik vuruşlar.
- KANCA (0–3,5 sn) — KALICI KURAL: B kalıbı.
  İlk cümle "There's a/an <tuhaf şey> in <OYUN>, …" biçiminde; ilk cümle oyunun adını, `kisa_ad`'ını ya da `takma_adlar`'dan birini içermeli (büyük/küçük harf duyarlı); ZORUNLU (kontrol.py düşürür).
  Örnek (GTA 6): "There's a UFO in GTA 6, and it only shows up after 2 AM." / "There's a car in GTA 6 with a license plate that says HAD YOU."
  İlk karede o tuhaf şey görünür. Soru cümlesiyle açma.
- Konu adı (`ayar.konu`, ör. "UFO", "PAUL WALKER'S CAR") üst başlık bandına "<KONU> IN <KISA AD>?" olarak otomatik gider (`<KISA AD>` büyük harfle; en küçük boyda bile sığmazsa render hata verir: `kisa_ad`'ı ya da konuyu kısalt).
- Süre <= 59 sn (telif kuralı; kontrol düşürür), hedef 25–45 sn.
- Kaynaklar çelişirse (ör. "Pay 'n' Spray'de sizin olur" vs "olmuyor") o iddiayı metne koyma.
- Sıra: KANCA → NEREDE/NASIL → 2–3 adım tırmanma → TERS KÖŞE / AÇIKLAMA ("ne anlama geliyor": gönderme, gerçek karşılık)
  → SON (baştaki soruyu kapatan somut vuruş). Kahraman: "you" (izleyici).
- YORUM SORUSU (son cümle): metin, konuya özel ve yanıtlanabilir tek bir soruyla biter; en fazla ~8 kelime, ~2 sn.
  Genel çağrı yazma ("comment below", "like and subscribe"). İzleyiciden tahmin, fikir ya da kendi bulgusunu iste.
  Gizem: "Who do you think the slideshow was for?" · Bulunabilir easter egg: "Did you find it yourself? Drop the code below."
  Bilinmeyeni dürüst kapat, ardından soruyu sor ("Nobody knows yet. What's your theory?"); soruda doğrulanmamış teoriyi cevap gibi sunma.
  Aynı soru `paket.json > sabit_yorum`'a da girer (izleyici yorumlarda aynı soruyla karşılaşır). `metin.md`'ye "yorum sorusu" satırı ekle.
- Yalnız doğrulanmış bilgi. `metin.md`'ye "iddia → dayanak" tablosu yaz (kaynak + zaman damgası). Dayanaksız
  genelleme ("only", "nobody knows", "Rockstar never…") yazma ya da yumuşat.
- Çıktı: `kanallar/easter-egg-lab/isler/<ad>/metin.md` + düz metin `metin.txt` (TTS'e giden). Ayrıca 3 kanca varyantı (A/B/C) yaz.
