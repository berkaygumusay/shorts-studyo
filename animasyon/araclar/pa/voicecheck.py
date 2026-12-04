"""Voice check on the delivered file (G15): python3 tools/voicecheck.py <episode> [publish/final.mp4]
- exactly one audio stream; integrated loudness −14 ± 1 LUFS and true peak ≤ −1.0 dBTP (ffmpeg ebur128, measured on the file)
- each sentence's voice starts on its beat (G15: the FIRST WORD, words.json[id][0].start, on the sentence beat): the speech onset
  is found in the delivered file (5 ms envelope, first frame above 12 % of that clip's own peak, from 0.3 s before the beat); the
  same detector on the source clip gives its onset − first-word offset; file onset − that offset = the first word in the file,
  which must be within ±0.05 s of the beat (script/lines.json t0). The raw acoustic onset vs. the beat is printed too.
- nothing is spoken during the closing fade / logo tail (fade.t0 → end below −50 dBFS)
Prints a table. Exit 0 ok, 1 a failure, 2 could not run."""
import json, os, re, subprocess, sys
import numpy as np

ep = sys.argv[1]; vid = os.path.join(ep, sys.argv[2] if len(sys.argv) > 2 else 'publish/final.mp4')
if not os.path.exists(vid): print('no video', vid); sys.exit(2)
L = json.load(open(os.path.join(ep, 'script/lines.json')))
bad = 0
n = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index,sample_rate,channels,codec_name', '-of', 'csv=p=0', vid], capture_output=True, text=True).stdout.split()
print('audio streams:', len(n), n)
if len(n) != 1: bad += 1
e = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-threads', '2', '-i', vid, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
s = e[e.rindex('Summary:'):]
I = float(re.search(r'I:\s+(-?[\d.]+) LUFS', s).group(1)); TP = float(re.search(r'True peak:\s+Peak:\s+(-?[\d.]+) dBFS', s).group(1))
print(f'loudness: integrated {I:.1f} LUFS (want −14 ± 1) · true peak {TP:.1f} dBTP (want ≤ −1.0)')
if abs(I + 14) > 1 or TP > -1.0: bad += 1
SR = 48000
raw = subprocess.run(['ffmpeg', '-v', 'error', '-threads', '2', '-i', vid, '-vn', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
a = np.abs(np.frombuffer(raw, np.float32)); hop = SR // 200
env = np.array([a[i:i + hop].max() for i in range(0, len(a) - hop, hop)]); T = lambda k: k * hop / SR
lines = sorted([l for l in L['lines'] if l['kind'] == 'narration'], key=lambda l: l['t0'])
W = json.load(open(os.path.join(ep, 'audio/voice/words.json')))
def clip_onset(id, crop):   # same detector on the source clip (any rate): onset of speech in seconds from the clip start
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(ep, 'audio/voice', id + '.wav'), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    b = np.abs(np.frombuffer(r, np.float32)[round(crop * SR):]); e2 = np.array([b[i:i + hop].max() for i in range(0, len(b) - hop, hop)])
    return next(j for j, v in enumerate(e2) if v > 0.12 * e2.max()) * hop / SR
print('voice vs. beats (first word in the file = file onset − (clip onset − words.json first-word start)):')
for i, l in enumerate(lines):
    k0 = max(0, int((l['t0'] - 0.3) * 200)); k1 = int((lines[i + 1]['t0'] - 0.3) * 200) if i + 1 < len(lines) else int((L['fade']['t0']) * 200)
    seg = env[k0:k1]; pk = seg.max() if len(seg) else 0
    on = next((T(k0 + j) for j, v in enumerate(seg) if v > 0.12 * pk), None) if pk > 0 else None
    lead = W[l['id']][0]['start']
    crop = max(0, -l.get('voice_at', l['t0'] - lead))
    d = clip_onset(l['id'], crop) - (lead - crop)
    fw = None if on is None else on - d; off = None if fw is None else fw - l['t0']; ok = off is not None and abs(off) <= 0.05
    print(f"  {l['id']:4s} beat {l.get('at', ''):7s} {l['t0']:7.3f} s · first word {'—' if fw is None else f'{fw:7.3f}'} {'—' if off is None else f'{off * 1000:+5.0f} ms'} {'ok' if ok else 'BAD'} · acoustic onset {'—' if on is None else f'{(on - l[chr(116) + chr(48)]) * 1000:+5.0f} ms'}")
    if not ok: bad += 1
tail = env[int((L['fade']['t0']) * 200):]
tl = 20 * np.log10(tail.max() + 1e-9) if len(tail) else -120
print(f"fade/logo tail from {L['fade']['t0']:.2f} s: peak {tl:.0f} dBFS (want < −50)")
if tl > -50: bad += 1
print('voicecheck:', 'ok' if not bad else f'{bad} failure(s)'); sys.exit(1 if bad else 0)
