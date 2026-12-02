"""Vuruş ızgarası kontrolü: script/lines.json t0/t1 ve events.json olay zamanları ızgaranın katı mı?
Kullanım: python3 tools/beatcheck.py <bölüm klasörü> [--grid 0.25]   (120 BPM sekizlik = 0.25 sn)
Vuruş haritası modu: --map [timeline.json] [--sub 2] [--tol 0.001] → zamanlar haritadaki vuruşlara (ve sub bölümlerine) oturmalı.
  timeline.json: {"beats":[sn,...]} (şarkı serisi; vuruş aralığı sabit olmak zorunda değil).
t0 < 0 (ilk karede hazır metin) ve tip 'music'/'type' olaylar atlanır (yazı tıkı kelime aralığına bağlı). Çıkış 0 temiz, 1 hata."""
import json, sys, os
d = sys.argv[1]; g = float(sys.argv[sys.argv.index('--grid') + 1]) if '--grid' in sys.argv else 0.25
on = lambda x: abs(x / g - round(x / g)) < 1e-3
if '--map' in sys.argv:
    i = sys.argv.index('--map'); mp = sys.argv[i + 1] if len(sys.argv) > i + 1 and not sys.argv[i + 1].startswith('--') else 'timeline.json'
    sub = int(sys.argv[sys.argv.index('--sub') + 1]) if '--sub' in sys.argv else 2
    tol = float(sys.argv[sys.argv.index('--tol') + 1]) if '--tol' in sys.argv else 1e-3
    B = json.load(open(os.path.join(d, mp)))['beats']
    pts = [B[k] + (B[k + 1] - B[k]) * j / sub for k in range(len(B) - 1) for j in range(sub)] + [B[-1]]
    on = lambda x: min(abs(x - p) for p in pts) <= tol
    g = f'harita {mp} (1/{sub} vuruş, ±{tol})'
bad = []
for l in json.load(open(os.path.join(d, 'script/lines.json')))['lines']:
    for k in ('t0', 't1'):
        if l[k] >= 0 and not on(l[k]): bad.append(f"lines {l['id']}.{k}={l[k]}")
ep = os.path.join(d, 'events.json')
if os.path.exists(ep):
    for e in json.load(open(ep))['ev']:
        if e['type'] in ('music', 'type'): continue
        if not on(e['t']): bad.append(f"event {e['type']} t={e['t']}")
for b in bad: print('OFF ', b)
print(f'ızgara {g} · ızgara dışı: {len(bad)}'); sys.exit(1 if bad else 0)
