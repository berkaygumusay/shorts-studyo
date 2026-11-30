"""Şarkı senkronu: ses dosyasından gerçek vuruş haritası → timeline.json (workflow/sarki-bolumu.md adım 2).

Kullanım (venv: tools/.venv-audio, librosa):
  nice -n 15 tools/.venv-audio/bin/python tools/songsync.py <bölüm> --audio audio/song.mp3 \
      [--marks audio/marks.json] [--bars 20] [--bpm 74] [--start auto|<sn>] [--anybeat] [--until <sn>] [--flash 12]

- Vuruşlar: librosa beat tracking (sabit BPM varsayılmaz; tempo kayması korunur).
- Ölçü başı: 4/4 varsayımı; 4 olası fazdan bas bandındaki vuruş enerjisi en yüksek olan seçilir.
- marks.json: {"vocal_in": 52.0, "marks": [{"id":"bell","t":77.0}, ...]} — söz METNİ yazılmaz, sadece imge kimliği + saniye.
- song_start: videonun 0. saniyesi = şarkıda bu saniye (bir ölçü başı). auto = ilk ölçü başı.
- Çıktı: <bölüm>/timeline.json (eski dosya timeline_prev.json olarak saklanır) + isteğe bağlı preview/beat_flash.wav
  (ilk N sn: şarkı + her vuruşta tık, ölçü başında daha yüksek tık) dinleyerek kontrol için.
"""
import argparse, json, os, shutil
import numpy as np, librosa, soundfile as sf

ap = argparse.ArgumentParser()
ap.add_argument('ep'); ap.add_argument('--audio', default='audio/song.mp3'); ap.add_argument('--marks')
ap.add_argument('--bars', type=int, default=20); ap.add_argument('--bpm', type=float, default=74)
ap.add_argument('--start', default='auto'); ap.add_argument('--flash', type=float, default=0)
ap.add_argument('--until', type=float, help='yalnız ilk N sn analiz edilir (tempo bölümden bölüme çok değişiyorsa; ör. Stairway: giriş ~72 BPM, sonrası hızlanır, tüm şarkı medyanı girişi bozar)')
ap.add_argument('--anybeat', action='store_true', help='--start <sn> en yakın VURUŞA oturur (ölçü fazı bas enerjisinden güvenilir değilse; ör. a cappella giriş). t=0 o vuruş = ölçü 1 vuruş 1 sayılır')
a = ap.parse_args()
EP = a.ep; P = lambda p: p if os.path.isabs(p) else os.path.join(EP, p)

sr = 22050
y, _ = librosa.load(P(a.audio), sr=sr, mono=True, duration=a.until)
hop = 256
env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop, aggregate=np.median)
tempo, bf = librosa.beat.beat_track(onset_envelope=env, sr=sr, hop_length=hop, start_bpm=a.bpm, tightness=200, units='frames')
beats = librosa.frames_to_time(bf, sr=sr, hop_length=hop)
# bas bandı (≤ 150 Hz) vuruş enerjisi → ölçü başı fazı
S = np.abs(librosa.stft(y, n_fft=2048, hop_length=hop)); f = librosa.fft_frequencies(sr=sr, n_fft=2048)
bass = librosa.onset.onset_strength(S=librosa.amplitude_to_db(S[f <= 150]), sr=sr, hop_length=hop)
bb = bass[np.clip(bf, 0, len(bass) - 1)]
phase = int(np.argmax([bb[k::4].mean() for k in range(4)]))
downs = beats[phase::4]
ibi = np.diff(beats)
print(f'vuruş: {len(beats)} · tempo ≈ {60 / np.median(ibi):.2f} BPM (min {60 / ibi.max():.1f}, max {60 / ibi.min():.1f}) · ölçü fazı {phase}')

marks = json.load(open(P(a.marks))) if a.marks else {}
start = downs[0] if a.start == 'auto' else (beats if a.anybeat else downs)[np.argmin(np.abs((beats if a.anybeat else downs) - float(a.start)))]
i0 = int(np.where(beats == start)[0][0])
need = a.bars * 4 + 1
if i0 + need > len(beats): raise SystemExit('şarkı bu kadar ölçüye yetmiyor')
rel = beats[i0:i0 + need + 16] - start          # +4 ölçü pay (sonraki ölçüler; dur'dan sonra)
B = [round(float(t), 6) for t in rel]
D = B[::4]
bar_of = lambda t: (lambda k: (k // 4 + 1, k % 4 + 1))(int(np.argmin(np.abs(beats - t))) - i0)

tl = {'provisional': False,
      '_': f'Gerçek vuruş haritası: tools/songsync.py ({os.path.basename(a.audio)}). t=0 = şarkının {start:.3f}. saniyesi (bir ölçü başı). Kod saniye yazmaz; bar/beat okur.',
      'song_start': round(float(start), 3), 'bpm': round(float(60 / np.median(ibi)), 2), 'meter': '4/4',
      'beat': round(float(np.median(ibi)), 6), 'bar': round(float(np.median(ibi)) * 4, 6), 'bars': a.bars,
      'dur': D[a.bars], 'beats': B, 'downbeats': D}
if 'vocal_in' in marks:
    v = marks['vocal_in'] - start; br, bt = bar_of(marks['vocal_in'])
    tl['vocal_in'] = {'t': round(v, 3), 'bar': br, 'beat': bt}
    tl['sections'] = [{'id': 'intro', 'from_bar': 1, 'to_bar': br}, {'id': 'verse1', 'from_bar': br}]
    print(f'vokal girişi: şarkıda {marks["vocal_in"]:.1f} sn → videoda {v:.2f} sn = ölçü {br}, vuruş {bt}')
if marks.get('marks'):
    tl['lyric_marks'] = []
    for m in marks['marks']:
        br, bt = bar_of(m['t']); tl['lyric_marks'].append({'id': m['id'], 'song_t': m['t'], 'bar': br, 'beat': bt})
tp = os.path.join(EP, 'timeline.json')
if os.path.exists(tp): shutil.copy(tp, os.path.join(EP, 'timeline_prev.json'))
json.dump(tl, open(tp, 'w'), indent=1, ensure_ascii=False)
print(f'timeline.json: {a.bars} ölçü · dur {tl["dur"]:.2f} sn · song_start {start:.3f}')

if a.flash:
    os.makedirs(os.path.join(EP, 'preview'), exist_ok=True)
    y2, sr2 = librosa.load(P(a.audio), sr=44100, mono=True, offset=float(start), duration=a.flash)
    click = lambda fr, n: np.sin(2 * np.pi * fr * np.arange(n) / sr2) * np.exp(-np.arange(n) / (sr2 * .01))
    out = y2 * .6
    for k, t in enumerate(B):
        s = int(t * sr2)
        if s >= len(out): break
        c = click(1600 if k % 4 == 0 else 1000, 1500) * (.6 if k % 4 == 0 else .3); out[s:s + len(c)] += c[:len(out) - s]
    sf.write(os.path.join(EP, 'preview/beat_flash.wav'), np.clip(out, -1, 1), sr2)
    print('preview/beat_flash.wav yazıldı (yerel, yayına girmez)')
