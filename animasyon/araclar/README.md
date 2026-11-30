# Animasyon araçları

Araçlar bir bölüm klasörü (`EP`) alır. Kanalın profili `bolum.json` üzerinden seçilir. Eski bölümlerde varsayılan profil `animasyon/profiller/shorts-reels.json` olur. Tam komut, dosya ve çıkış kodu sözleşmesi [animasyon hattı belgesindedir](../../beyin/hatlar/animasyon.md).

Araçlar insanı ajandan ayıramaz. Kapı dosyalarını yalnız Stüdyo sunucusu insan eylemiyle yazar. İnsan, elle işletimde dosyaları doğrudan kaydedebilir veya stil seçimi için mevcut `stil_sec.py` komutunu kullanabilir.

- `yeni_bolum.py` kanal ayarından ve şablondan yeni bölüm açar. `stil_oner.py --kuru` üç öneriyi render etmeden doğrular. `stil_sec.py` öneri dosyası yoksa `stil_sec: stil/oneriler.json yok` ile kod 1 döndürür.
- `tts_cartesia.py tahmin "$EP" --voice <id>` çevrimdışı karakter tahmini verir. `--voice` zorunludur. Aynı ses, model, dil, hız ve duyguyla tahmin ve sentez aynı önbellek anahtarını kullanır.
- `tts_cartesia.py "$EP" --voice <id>` metin ve Cartesia harcaması onayını yalnız `<EP>/script/onay.json` yolundan okur. Şema `{"metin_sha256":"<SHA-256>","onaylayan":"<boş olmayan ad>","tarih":"2026-11-30T10:00:00+03:00"}`. Özet, `script/narration.json` ham baytlarını, bir NUL baytını ve varsa `script/say.json` ham baytlarını kapsar. `tarih` ISO 8601 biçimindedir ve eski `narration_sha256` şeması reddedilir.
- `tts_cartesia.py say <metin> --voice <id> --ucretli` insanın harcama onayıyla yürütülen ücretli bir denemedir. `--ucretli` olmadan `say`, geçersiz bölüm onayında ise bölüm sentezi, ağ çağrısından önce kod 2 ile durur. TTS kod 0 ile başarıyı, 1 ile sentez/veri hatasını ve 2 ile kullanım, kapı veya eksik bağımlılık hatasını bildirir.
- Başarılı bölüm sentezi `audio/voice/kaynak.json` içine `{metin_sha256, voice, model, lang, speed, emotion, tarih}` yazar. `gen_lines.mjs`, `dur.json` varsa özetin güncel onayla eşleşmesini ve WAV kimliklerinin anlatımla bire bir örtüşmesini ister. Uyuşmazlık kod 1 ile sonlanır.
- `muzik_sec.py` seçim için `bolum.json` ister. Dosya yoksa `muzik_sec: bolum.json yok` ile kod 1 döndürür. Araç yerel `kitaplik.json` kataloğundan lisanslı parça seçer. `liste` geçmiş bölümleri gösterir. `MOTOR_MUZIK` katalog dizinini belirleyebilir. `--tekrar-izin` yalnız insan kararıyla verilir ve `music.json` içine `"tekrar_izin": true` kaydeder. Başarı kodu 0, katalog/kapı/veri hatası 1 ve kullanım hatası 2’dir.
- `karistir.sh "$EP"` önce stil seçimini, metin onayını, sesin güncel metne bağlı olduğunu ve profil gerektiriyorsa müzik künyesini, özeti, katalog kaydını ve tekrar kuralını doğrular. Başarısız kapı `karistir: <kapı>: <neden>` ile kod 1 döndürür ve dosya yazmaz. Başarılı karışım kod 0, kullanım veya eksik bağımlılık kod 2 döndürür. `ses_izi.py` klipleri ilk kelimelerine göre hizalar. Karışım konuşma sırasında müziği kısar ve kapanışta söndürür. İki geçişli loudnorm ve ayrı AAC kodlama kullanılır.
- Tam yapım ve `build.sh temizle`, `publish/` altındaki platform MP4’lerini ve kapağı kaldırır. Önceki sessiz ana kopya `final.mp4` korunur. `DENEME=1 sh build.sh` karışımı atlar ve yayın çıktısı üretmez. Sessiz video, kapak ve temas sayfası `review/` altına yazılır. Son satır `DENEME: yayınlanamaz (stil seçimi/metin onayı atlandı)` olur.
- `izgaracheck.py`, `factlint.py`, `textcheck.mjs`, `motioncheck.py`, `sescheck.py` ve `teslimcheck.py` bölüm çıktılarını denetler. `teslimcheck.py --sessiz` ana kopyada sıfır ses izi bekler. Denetim ve yapım kodları başarıda 0, ihlal veya işlem hatasında 1, kullanım veya eksik bağımlılıkta 2’dir.

Gereksinimler Node 20+, FFmpeg/FFprobe ve lemo-opuscar Python ortamında NumPy, Pillow ve soundfile. Aşağıdaki testler çevrimdışı çalışır.

```sh
animasyon/lemo-opuscar/.venv/bin/python -m unittest discover -s animasyon/araclar/tests -v
node --test animasyon/araclar/tests/ animasyon/sablon/tools/ animasyon/sablon/src/
```
