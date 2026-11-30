# Animasyon araçları

Araçlar bir bölüm klasörü (`EP`) alır. Kanalın profili `bolum.json` üzerinden seçilir. Eski bölümlerde varsayılan profil `animasyon/profiller/shorts-reels.json` olur. Tam komut, dosya ve çıkış kodu sözleşmesi [animasyon hattı belgesindedir](../../beyin/hatlar/animasyon.md).

- `yeni_bolum.py` kanal ayarından ve şablondan yeni bölüm açar. `stil_oner.py --kuru` üç öneriyi render etmeden doğrular. İnsan `stil_sec.py` ile seçim yapar.
- `tts_cartesia.py tahmin` çevrimdışı karakter tahmini verir. Ücretli sentez geçerli insan onayıyla çalışır. `script/say.json` telaffuz düzeltmeleri anlatım dosyasının özetine dahil değildir. Tahmin ve sentezde aynı ses seçenekleri kullanılır.
- `muzik_sec.py` yerel `kitaplik.json` kataloğundan lisans ve özeti doğrulayarak parça seçer. `liste` geçmiş bölümleri gösterir. `MOTOR_MUZIK` katalog dizinini değiştirebilir.
- `karistir.sh` sessiz `publish/final.mp4` dosyasını koruyup profil için sesli platform çıktıları yazar. `ses_izi.py` klipleri ilk kelimelerine göre hizalar. Karışımda kapanışta müzik söner, konuşma sırasında kısılır. İki geçişli loudnorm ve ayrı AAC kodlama kullanılır.
- `izgaracheck.py`, `factlint.py`, `textcheck.mjs`, `motioncheck.py`, `sescheck.py` ve `teslimcheck.py` bölüm çıktılarını denetler. `teslimcheck.py --sessiz` ana kopyada sıfır ses izi bekler.

Gereksinimler Node 20+, FFmpeg/FFprobe ve lemo-opuscar Python ortamında NumPy, Pillow ve soundfile. Aşağıdaki testler çevrimdışı çalışır.

```sh
animasyon/lemo-opuscar/.venv/bin/python -m unittest discover -s animasyon/araclar/tests -v
node --test animasyon/araclar/tests/ animasyon/sablon/tools/
```
