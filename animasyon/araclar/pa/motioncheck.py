"""Görüntü temposu kontrolü (kılavuz §0 G14): aynı ya da çok benzer görüntü uzun süre ekranda kalmasın.

Kullanım:
  python3 tools/motioncheck.py <bölüm> [--video publish/final.mp4] [--y0 180] [--y1 1390] [--end <sn>]
      [--max-still 3.5] [--max-still-share 20] [--window 7] [--min-new 20]

Yalnız anahtar nesne bandına bakar (y0–y1; yazı bloğu ve 2026-11-17'den beri onun içindeki künye y1'in altında kalır).
2026-11-17: bant y 330–1220'den y 180–1390'a (blok y 1400–1680'e indi, görsel alanı y 180–1390; Instagram önizlemesine göre, kullanıcı onayı). y 180'in üstü Instagram'ın üst arayüzünün altında kalır, ölçülmez. Eski render'larla karşılaştırmak için --y0 330 --y1 1220 verin. Saniyede 2 kare örnekler (108 px genişlik, gri).
- DURAĞAN: 0,5 sn içinde piksellerin < %2'si değişiyorsa o an durağandır.
    · en uzun durağan aralık ≤ --max-still sn (varsayılan 3,5 ≈ bir ölçü)
    · durağan anların toplam payı ≤ --max-still-share (% 20)
- YENİ GÖRÜNTÜ: her an, --window sn (7 ≈ iki ölçü) önceki kareden en az --min-new (% 20) piksel farklı olmalı
    (aynı kadraj iki ölçüden uzun sürmesin).
--end: bu saniyeden sonrası ölçülmez (kapanış sönmesi ve logo alanı). Verilmezse script/lines.json'daki fade.t0 kullanılır.
Çıkış: 0 temiz, 1 ihlal var, 2 çalışmadı.
"""
import argparse, json, os, subprocess, sys
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('ep'); ap.add_argument('--video', default='publish/final.mp4')
ap.add_argument('--y0', type=int, default=180); ap.add_argument('--y1', type=int, default=1390)
ap.add_argument('--end', type=float); ap.add_argument('--max-still', type=float, default=3.5)
ap.add_argument('--max-still-share', type=float, default=20); ap.add_argument('--window', type=float, default=7)
ap.add_argument('--min-new', type=float, default=20)
a = ap.parse_args()
vid = a.video if os.path.isabs(a.video) else os.path.join(a.ep, a.video)
if not os.path.exists(vid): print('video yok:', vid); sys.exit(2)
end = a.end
if end is None:
    try: end = json.load(open(os.path.join(a.ep, 'script/lines.json'))).get('fade', {}).get('t0')
    except Exception: end = None
H = a.y1 - a.y0; h = round(H / 10)
result = subprocess.run(['ffmpeg', '-v', 'error', '-threads', '2', '-i', vid, '-vf',
                      f'crop=1080:{H}:0:{a.y0},scale=108:{h},fps=2,format=gray', '-f', 'rawvideo', '-'],
                     capture_output=True)
if result.returncode or len(result.stdout) < 2 * h * 108:
    print('motioncheck: en az iki kare okunamadı', file=sys.stderr)
    if result.stderr:
        print(result.stderr.decode(errors='replace').strip(), file=sys.stderr)
    sys.exit(2)
d = np.frombuffer(result.stdout, np.uint8).reshape(-1, h, 108).astype(float)
if end is not None: d = d[:max(2, int(end * 2))]
n = len(d); T = lambda i: i / 2
ch = (np.abs(np.diff(d, axis=0)) > 12).mean((1, 2)) * 100          # 0,5 sn içinde değişen piksel %
still = ch < 2
runs, cur = [], None
for i, s in enumerate(still):
    if s and cur is None: cur = i
    if (not s or i == len(still) - 1) and cur is not None:
        j = i if not s else i + 1; runs.append((T(cur), T(j))); cur = None
longest = max((b - a_ for a_, b in runs), default=0)
share = still.mean() * 100
k = int(a.window * 2)
same = [(T(i), (np.abs(d[i] - d[i - k]) > 20).mean() * 100) for i in range(k, n)]
bad_same, cur = [], None
for t, v in same:
    if v < a.min_new and cur is None: cur = t
    if v >= a.min_new and cur is not None: bad_same.append((cur - a.window, t)); cur = None
if cur is not None: bad_same.append((cur - a.window, same[-1][0]))
bad = 0
for s0, s1 in runs:
    if s1 - s0 > a.max_still: bad += 1; print(f'STILL  {s0:.1f}–{s1:.1f} sn: {s1 - s0:.1f} sn durağan (sınır {a.max_still})')
if share > a.max_still_share: bad += 1; print(f'SHARE  durağan pay %{share:.0f} (sınır %{a.max_still_share:.0f})')
for s0, s1 in bad_same: bad += 1; print(f'SAME   {s0:.1f}–{s1:.1f} sn: görüntü {a.window:.0f} sn öncesine çok benziyor (< %{a.min_new:.0f} fark)')
print(f'motioncheck: ölçülen {T(n):.1f} sn · durağan pay %{share:.0f} · en uzun durağan {longest:.1f} sn · '
      f'{a.window:.0f} sn pencerede en düşük fark %{min((v for _, v in same), default=100):.0f} · ihlal {bad}')
sys.exit(1 if bad else 0)
