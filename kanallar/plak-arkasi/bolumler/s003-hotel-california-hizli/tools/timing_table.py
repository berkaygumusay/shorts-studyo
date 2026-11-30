# review/<tag>/timing.md: old (approved episodes/s003-hotel-california, read only) vs new (this pilot) sentence timing.
# Speech = first word → last word of each clip as placed (words.json); gap = last word → the next sentence's first word.
# Usage: python3 tools/timing_table.py [tag]
import json, os, sys
EP = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OLD = os.path.join(os.path.dirname(EP), 's003-hotel-california')
TAG = sys.argv[1] if len(sys.argv) > 1 else 'hizli_v1'
def load(ep):
    L = json.load(open(os.path.join(ep, 'script/lines.json'))); W = json.load(open(os.path.join(ep, 'audio/voice/words.json')))
    N = sorted([l for l in L['lines'] if l['kind'] == 'narration'], key=lambda l: l['t0']); rows = {}
    for i, l in enumerate(N):
        w = W[l['id']]; s0 = l['t0']; s1 = s0 + w[-1]['end'] - w[0]['start']
        nx = N[i + 1]['t0'] if i + 1 < len(N) else None
        rows[l['id']] = dict(t0=s0, t1=l['t1'], s1=s1, gap=(nx - s1) if nx is not None else None, hold=l['t1'] - s0)
    sp = sum(r['s1'] - r['t0'] for r in rows.values())
    return L, rows, sp
Lo, O, spo = load(OLD); Ln, Nw, spn = load(EP)
ids = [l['id'] for l in json.load(open(os.path.join(EP, 'script/narration.json')))['lines']]
f = lambda x: '—' if x is None else f'{x:.2f}'
out = [f'# Zamanlama: onaylı film (s003-hotel-california) ↔ hızlı sürüm pilotu', '',
       'Saniye, filmin 0’ından. **başlangıç** = cümlenin vuruşu = ilk kelime; **konuşma sonu** = son kelime; **ekrandan çıkış** = sonraki cümlenin başı (son cümlede sönmenin başı); **boşluk** = son kelime → sonraki cümlenin ilk kelimesi. Üretildi: `tools/timing_table.py`.', '',
       '| cümle | eski başlangıç | eski konuşma sonu | eski çıkış | eski boşluk | yeni vuruş | yeni başlangıç | yeni konuşma sonu | yeni çıkış | yeni boşluk |',
       '|---|---|---|---|---|---|---|---|---|---|']
for i in ids:
    o, n = O.get(i), Nw[i]; at = next(l.get('at', '') for l in Ln['lines'] if l['id'] == i)
    out.append(f"| {i}{' (yeni)' if o is None else ''} | {f(o and o['t0'])} | {f(o and o['s1'])} | {f(o and o['t1'])} | {f(o and o['gap'])} | {at} | {f(n['t0'])} | {f(n['s1'])} | {f(n['t1'])} | {f(n['gap'])} |")
go = [r['gap'] for r in O.values() if r['gap'] is not None]; gn = [r['gap'] for r in Nw.values() if r['gap'] is not None]
med = lambda a: sorted(a)[len(a) // 2]
out += ['', '| | eski | yeni |', '|---|---|---|',
        f"| cümle | {len(O)} | {len(Nw)} |",
        f"| film uzunluğu | {Lo['dur']:.2f} sn | {Ln['dur']:.2f} sn |",
        f"| konuşma toplamı (ilk → son kelime) | {spo:.1f} sn | {spn:.1f} sn |",
        f"| **konuşma payı** | **%{100 * spo / Lo['dur']:.1f}** | **%{100 * spn / Ln['dur']:.1f}** |",
        f"| boşluk en az / ortanca / en çok | {min(go):.2f} / {med(go):.2f} / {max(go):.2f} sn | {min(gn):.2f} / {med(gn):.2f} / {max(gn):.2f} sn |",
        f"| boşluk toplamı | {sum(go):.1f} sn | {sum(gn):.1f} sn |",
        f"| sönme | {Lo['fade']['t0']:.2f} → {Lo['fade']['t1']:.2f} sn | {Ln['fade']['t0']:.2f} → {Ln['fade']['t1']:.2f} sn |",
        f"| kapanış (s6a) başlangıcı / vokal girişi 51,617 sn | {O['s6a']['t0']:.2f} | {Nw['s6a']['t0']:.2f} |", '',
        'Notlar: yeni boşlukların alt sınırı 0,41 sn: cümle, klibi bittikten 0,3 sn sonra değişebilir (`tools/voice_track.py` denetimi) ve klip son kelimeden ~0,11 sn sonra biter; başlangıçlar yarım vuruş ızgarasında (0,41 sn) olduğu için boşluk 0,41–0,82 sn arasında dağılır. s1b’nin 1,23 sn’lik boşluğu bilerek konan bir vuruş (açılış kancası: kemerler “karanlık”tan sonra gece mavisine döner; s6a’yı vokal girişine oturtan vuruş). s6a da bilerek +1 vuruş kalır (ses sonu → sönme 1,35 sn): kapanış sorusu, itiş kapıya sürerken okunur (readcheck kapanış satırı için 2,90 sn ister).']
os.makedirs(os.path.join(EP, 'review', TAG), exist_ok=True)
open(os.path.join(EP, 'review', TAG, 'timing.md'), 'w').write('\n'.join(out) + '\n')
print('\n'.join(out))
