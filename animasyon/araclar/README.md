# Before It Drops — animasyon araçları

İngilizce karakter anlatımları için YouTube Shorts ve Instagram Reels'e ortak bir dikey MP4 hazırlanır: **1080×1920, 30 fps, en fazla 59 sn**. Araçlar bölüm klasörünü (`<EP>`) girdi alır; yükleme yapmaz. Plak Arkası'ndan farklı olarak şarkı vuruşu haritası, şarkı önizlemesi, künye ve şarkı sözü kuralı yoktur. Burada çıkış videosunun altında yerel kitaplıktan **lisanslı müzik** çalar.

## Gereksinimler

Komutları depo kökünden çalıştırırken `PY=animasyon/lemo-opuscar/.venv/bin/python` ve `A=animasyon/araclar` kullanın. Python 3.12 ortamında NumPy ve soundfile; sistemde FFmpeg/FFprobe ve Node 20+ gerekir. `textcheck.mjs` normal çalışmada lemo-opuscar'ın **başsız** tarayıcısını kullanır; saf Node testleri tarayıcı açmaz.

`guvenli_alan.json` kare, fps, süre, güvenli metin alanı, nesne bandı ve ses hedeflerinin tek kaynağıdır. `ortak.guvenli_alan()` ve Node metin denetimi aynı dosyayı okur. Piksel sınırları **resmî değildir**; rehberlerin ortak alanı ilk yayından önce telefonda her iki uygulamada doğrulanmalıdır.

## Çalışma sırası

| Adım | Komut ve davranış |
|---|---|
| 1. Tahmin | `"$PY" "$A/tts_cartesia.py" tahmin "$EP" --voice <ses-id>` — `script/narration.json` satırlarını okur; öncelik `script/say.json` → satırın `say` alanı → `text`. Anahtar aramaz, dosya yazmaz, ağa çıkmaz. Önceden önbellekteki ve ücretli karakterleri raporlar; aynı isteğin bölüm içindeki tekrarını bir kez ücretli sayar. |
| 2. İnsan onayı | Onay dosyası, `narration_sha256` alanında `script/narration.json` dosyasının ham SHA-256 özetini içerir. Bu araçlar onay dosyası üretmez. İnsan `script/say.json` değişikliklerini ve sentez seçeneklerini de incelemelidir; bunlar anlatım dosyasının özetine dahil değildir. |
| 3. TTS | `"$PY" "$A/tts_cartesia.py" "$EP" --voice <ses-id> --onay <dosya>` — geçerli onaydan sonra `<id>.wav`, `dur.json`, `words.json` ve `.cache/` yazar. İngilizce varsayılandır; `--lang` hem isteği hem önbellek anahtarını değiştirir. Tahminde de aynı `--voice`, `--model`, `--lang`, `--speed`, `--emotion` ve `--force` seçeneklerini kullanın. `voices [--lang en] [--q <arama>]` ve `say <metin> --voice <ses-id>` Cartesia'ya ağ isteği yapar. Sentez için önce `CARTESIA_API_KEY`, sonra `ayar.json`'daki Anahtar Zinciri servisi kullanılır; varsayılan servis `sliverstudio-cartesia`. |
| 4. Müzik | `"$PY" "$A/muzik_sec.py" liste` ve `"$PY" "$A/muzik_sec.py" "$EP" <kimlik>` — yerel `kitaplik.json` salt okunur; `MOTOR_MUZIK` kitaplık dizinini değiştirebilir. `script/lines.json` bu adımda hazır olmalıdır. Süresi videodan en az 0,5 sn uzun, lisansı dolu ve SHA-256'sı eşleşen müzikler `audio/music.wav` ile `audio/music.json` olarak kopyalanır; parça döngüye alınmaz. Lisans kaydının bulunması, kullanım koşullarını iki platform için inceleme gereğini ortadan kaldırmaz. |
| 5. Build/render | Bölümün üretim adımı `script/lines.json` zamanlarını ve varsa `events.json` dosyasını kare ızgarasına oturtur. `index.html`, `window.DUR`, `window.render(t)` ve `window.TEXTS(t)` sağlar. Sessiz `publish/final.mp4` sıfırda başlamalı (`-bf 0`) ve teslim etiketleriyle kodlanmalıdır. Bu dizin bölüm şablonu içermez. |
| 6. Karışım | `sh "$A/karistir.sh" "$EP"` — `ses_izi.py <EP> <out_voice.wav>` ilk kelimeyi `t0`'a hizalayan 48 kHz çift mono ham izi üretir; normalleştirme yapmaz. `out/voice.wav` kalır. Müzik kesilir, son 1,5 sn'de söner ve konuşma sırasında kısılır. İki geçişli loudnorm'dan sonra AAC, MP4'ten ayrı ADTS olarak kodlanır; 1024 örnek telafisi negatif AAC zamanının görüntüyü kaydırmasını önler. Yalnız videonun süresine sığan tam AAC paketleri kullanılır. İlk dört görüntü PTS'si ve ses doğrulanmadan sessiz dosya değiştirilmez. |
| 7. Denetimler | `"$PY" "$A/<denetim>.py" "$EP"` veya metin için `node "$A/textcheck.mjs" "$EP"`. Aşağıdaki denetimlerin tümünü çalıştırın. |

- `sescheck.py`: Tek ses izi, teslim dosyasında ebur128, ham `out/voice.wav` üstünde ilk kelime (±50 ms) ve kapanış sessizliği; müzik lisansı ve SHA-256. `karistir.sh` da bu denetimi çalıştırır.
- `teslimcheck.py`: Süre, çözünürlük, fps, H.264/yuv420p, BT.709 etiketleri, edit list ve tek AAC izi. `sescheck.py` ve `teslimcheck.py` ikinci argüman olarak başka bir MP4 yolu kabul eder.
- `motioncheck.py`: Nesne bandındaki hareketi ve yeni görüntü payını, varsayılan olarak kapanış sönmesine kadar ölçer.
- `textcheck.mjs`: Güvenli alan, metin çakışmaları, `prog` rozetinin kare sınırları ve metin alanı oranı. Örnekleme aralığı `--step` ile ayarlanabilir.
- `factlint.py`: İngilizce sayıların kaynaklarını, iki ayrı kaynak alan adını ve `script/narration.json` satırlarının `research/facts.json` referanslarını denetler.
- `izgaracheck.py`: `script/lines.json` içindeki `t0`/`t1` ve varsa `events.json` olaylarının saniye cinsinden kare ızgarasında olduğunu denetler.

**Çıkış kodları:** `0` temiz; `1` ihlal veya hata; `2` kullanım (`--help` dahil) ya da denetim çalışmadı. Testler çevrimdışıdır:

```sh
animasyon/lemo-opuscar/.venv/bin/python -m unittest discover -s animasyon/araclar/tests -v
node --test animasyon/araclar/tests/
```
