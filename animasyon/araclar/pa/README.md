# Plak Arkası araçları

2026-11-30'da SliverStudio'dan taşındı. Kaynak `SliverStudio/tools` diziniydi. `textcheck.mjs` varsayılan `LIB` yolunu `animasyon/lemo-opuscar` olarak çözer. `voice_mux.sh`, `voice_track.py` için motorun `.venv/bin/python` yolunu ve yardımcı betikler için kendi dizinini kullanır.

Komutlar depo köküne göredir. `<bölüm>`, `kanallar/plak-arkasi/bolumler/` altındaki bölüm klasörüdür. Kullanım satırları araçların başındaki açıklamalardan aktarılmıştır.

| Betik | İşlev |
|---|---|
| `beatcheck.py` | `script/lines.json` başlama ve bitişleri ile `events.json` olaylarını sabit ızgaraya veya `timeline.json` vuruş haritasına göre doğrular. |
| `factlint.py` | Ekrandaki sayıları `research/facts.json` içindeki `claim`, `number` ve `note` alanlarında arar. |
| `motioncheck.py` | Nesne bandında durağanlık ve önceki karelerden farkı ölçer. Varsayılan aralık y 180–1390 ve sönme başlangıcına kadar. |
| `songsync.py` | Kullanıcının yerel kaydından gerçek vuruşları ve ölçü başlarını çıkarıp `timeline.json` yazar. İsteğe bağlı vuruş tıklı `preview/beat_flash.wav` üretir. |
| `textcheck.mjs` | `TEXTS(t)` üzerinden x 60–940, y 180–1700 güvenli alanını, çakışmaları ve seri künyesi boşluğunu denetler. |
| `voice_track.py` | Anlatım kliplerinin ilk kelimesini cümlenin vuruşuna yerleştirir. −14 LUFS ve −1,5 dBTP hedefiyle 48 kHz stereo WAV yazar. |
| `voice_mux.sh` | Sessiz `publish/final.mp4` ve anlatım kliplerinden tek AAC anlatım izli MP4 oluşturur. Zaman damgalarını ve sesi denetler. Şarkı varsa yalnız `preview/` çıktısına karıştırır. |
| `voicecheck.py` | Tek ses izi, −14 ± 1 LUFS, ≤ −1,0 dBTP, ilk kelimenin vuruşa oturması ve sönme kuyruğunun sessizliğini denetler. |

```text
python3 animasyon/araclar/pa/beatcheck.py <bölüm> [--grid 0.25]
python3 animasyon/araclar/pa/beatcheck.py <bölüm> --map [timeline.json] [--sub 2] [--tol 0.001]
python3 animasyon/araclar/pa/factlint.py <bölüm>
python3 animasyon/araclar/pa/motioncheck.py <bölüm> [--video publish/final.mp4] [--y0 180] [--y1 1390] [--end <sn>]
    [--max-still 3.5] [--max-still-share 20] [--window 7] [--min-new 20]
nice -n 15 uv run --python 3.12 --with librosa --with numpy --with soundfile python \
    animasyon/araclar/pa/songsync.py <bölüm> --audio audio/song.mp3 \
    [--marks audio/marks.json] [--bars 20] [--bpm 74] [--start auto|<sn>] [--anybeat] [--until <sn>] [--flash 12]
node animasyon/araclar/pa/textcheck.mjs <bölüm> [--step 0.1]
animasyon/lemo-opuscar/.venv/bin/python animasyon/araclar/pa/voice_track.py <bölüm> <out.wav>
sh animasyon/araclar/pa/voice_mux.sh <bölüm> [yerel şarkı dosyası]
python3 animasyon/araclar/pa/voicecheck.py <bölüm> [publish/final.mp4]
animasyon/lemo-opuscar/.venv/bin/python animasyon/araclar/teslimcheck.py <bölüm> [publish/final.mp4] --pa
```

`install.sh`, `songsync.py` için Python 3.12 ve ses paketlerini uv önbelleğine alır. İlk kurulum ağ erişimi ister. `voice_track.py` motorun `numpy` ve `soundfile` içeren Python ortamını kullanır. `voice_mux.sh` öncesinde `publish/final.mp4` sessiz olmalı ve `audio/voice/` altında `<id>.wav`, `dur.json`, `words.json` hazır olmalıdır.

Stüdyo `dur.json` ve `words.json` ile ses zamanlarını yalnız `script/lines.json` dosyasına yazar. Anlatım girdisinde `kind: "narration"`, `voice_at`, `lead` ve `voice` alanları bulunur. `voice_mux.sh` mp3, m4a, aac, wav ve flac şarkı dosyalarını yerel `preview/sync_preview.mp4` girdisi olarak kullanır. Sesli teslim denetimi tek H.264 ve tek AAC 48 kHz izi, sıfır başlangıç, edit list ve fast start düzenini kontrol eder. Stüdyo kontrol sonuçlarını `review/kontroller.json` dosyasına kaydeder.

Cartesia sentezi `script/onay.json` kapısını doğrulayan ortak komutla yapılır. [Üretim kılavuzu](../../../beyin/kanallar/plak-arkasi/uretim-kilavuzu.md)

```text
python3 animasyon/araclar/tts_cartesia.py <bölüm> --voice <id> --lang tr
```
