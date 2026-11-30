# Teknikler ve tuzaklar (referans: `episodes/s003-hotel-california/`)

Hikâyeyi değil **tekniği** kopyala. Yeni bölümde önce bu listeyi oku. (Swiss Motion dönemine ait eski sürüm: `arsiv/belgeler/TECHNIQUES.md`.)

## Zaman
- **Saniye yazma.** `timeline.json`'dan `at(bar, beat)` ile oku (referans: `src/timeline.js`). Harita değişince her şey yeniden zamanlanır.
- Bölüm programı tek tabloda durur (`film.js` içindeki `B`); sahneler, kamera, altyazı ve `EV` aynı tablodan beslenir.
- Vuruşa oturan hareket: beklenti + yerleşme birkaç kare sürer (`pulse`, `stepper`); tek karelik sert kesime anlam yükleme (±0,1 sn tolerans).
- Ekranın son ölçüsünün başına bir görsel olay koy; yoksa ekran sonu boş hisseder.

## Altyazı
- İki şerit: üstte ana cümle, altta tek cümle (detay → bağlayıcı yer değiştirir). Değişim tek rakel geçişiyle: önünde eski, arkasında yeni.
- Bir satırın bitişi, onu değiştiren baskının başlangıcına eşit olmalı; aksi hâlde yükleme hatası ver (sessizce yanlış çizme).
- `TEXTS(t)` yalnız gerçekten görünen metni bildirir; readcheck ve textcheck buna güvenir.
- Okuma bütçesi: karakter/12 + 1 sn, satır tamamen basıldıktan sonra sayılır. Önce bütçeyi hesapla, sonra cümle yaz.
- Telefonda 46 px ≈ 16 px: detay yazısı bunun altına inmez.

## Çizim
- **Canvas tuzağı:** `fontStretch` enum anahtar kelime ister ('ultra-condensed' … 'expanded'), yüzde değil; ve `g.font` atandıktan **sonra** verilir.
- Kayıt (registration) kayması mürekkep başına tek ofset olur; şekil başına verilirse parçalar birbirinden ayrılır.
- Sabit hızlı çizgi: yolu noktalara böl, kümülatif uzunluk tablosuyla ilerle (Bezier parametresi hız vermez).
- Yansıma/ayna gibi okunması zor fikirlerde önce gerçeği, bir vuruş sonra yansımasını göster; aralarına kalın bir çerçeve koy.
- Ana nesne yazı bloğunun üstünde (y ≈ 180–1390, blok y 1400–1680); sağ alt köşe (x ≥ 958, y ≥ 1200) Instagram düğmelerinin altında kalır.
- Simetrik tekrar eden şekiller desen gibi okunur; 375 px'te dene.

## Döngü ve kapak
- Son kare = ilk kare: kapanışta başlık yeniden basılır; ilk/son kare farkını ölç (ortalama < 2/255).
- Kapak karesi (0,1 sn) temiz kalır: altyazı ilk yarım vuruştan sonra gelir.

## Agent çalışma düzeni
- Kontrol başarısızsa videoyu düzelt, kontrolü değil.
- İterasyon still + 0,2 sn şeritlerle; tam render tur başına en fazla 2–3.
- Her tur `NOTES.md`'nin en üstüne yazılır; sonraki agent oradan devralır.

## Kontrol araçları
`VIDEO-URETIM-KILAVUZU.md` §8.
