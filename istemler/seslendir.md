# Ajan adımı: SESLENDİR (Cartesia TTS; çıktı ham.mp3 olmalı)

Metin oyundan bağımsızdır (`<OYUN>` = `ayar.oyun.ad`); yalnız `kanallar/easter-egg-lab/isler/<ad>/metin.txt` seslendirilir.

1. `./motor.sh seslendir <iş>` → `kanallar/easter-egg-lab/isler/<iş>/ses/anlatim/ham.mp3` (Cartesia; ses/model/hız `ayar.json > seslendir.cartesia.{ses,model,speed}`). Ses listesi: `./motor.sh seslendir voices`;
   deneme: `./motor.sh seslendir say "<metin>"`. API anahtarı `CARTESIA_API_KEY` ortam değişkeninden ya da macOS Anahtar Zinciri'nden okunur;
   anahtarı ASLA yazdırma, dosyaya ya da komuta koyma. Anahtar yoksa komut durur: bunu rapor et, uydurma ses üretme.
   Ölçüm: hız ayarı pek değiştirmiyor; yavaşlığın kaynağı cümle arası duraklamalar.
2. Başka bir TTS (ör. Epidemic Sound MCP) kullanılacaksa çıktıyı yine `kanallar/easter-egg-lab/isler/<ad>/ses/anlatim/ham.mp3` olarak koy ve 3. adımdan devam et.
3. `motor.sh sik <ad>` → duraklamaları 0,22 sn'ye indirir, gerekirse atempo (<= 1,15x) ile 3,5 kelime/sn.
4. `motor.sh zaman <ad>` → `zaman/anlatim.json` kelime zamanları. Altyazıda bozulan sözcükleri
   `ayar.altyazi.birlestir` ile düzelt (ör. ["2","a",".m.","2AM"], ["Port","Gellhorn","Port Gellhorn"]).
5. Müzik/SFX: lisanslı müzik yoksa deneme için `./motor.sh muzik-gecici <iş>` geçici bir müzik yatağı üretir ve `ses/muzik.json`'a `gecici: true` yazar
   (geçici olmayan mevcut parçayı `--uzerine-yaz` olmadan ezmez); yayından önce lisanslı müzikle değiştirilir, kararı insan verir.
   Epidemic Sound MCP varsa: `SearchRecordings` (vocals=false, enerjik/gerilim) + `SearchSoundEffects`; `DownloadRecording`
   / `DownloadSoundEffect` → `ses/muzik.mp3`, `ses/sfx/*.wav`. Oyun içi radyo müziği kullanma.
   Seçim etiketlere göre yapılır; ajan sesi dinleyemez — kullanıcı dinleyip onaylar.
