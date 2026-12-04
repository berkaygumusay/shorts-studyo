"""Voice track (G15): audio/voice/<id>.wav placed so each sentence's FIRST WORD lands on its beat (script/lines.json: voice_at =
t0 − lead, from the schedule in src/schedule.js; no seconds written here), full film length; voice only (no music, no song, no SFX).
Then a two-pass loudnorm to −14 LUFS integrated, true peak −1.5 dBTP, 48 kHz stereo (dual mono) → <out.wav> (PCM; build.sh encodes AAC).
Usage (LIB's python: numpy + soundfile): python tools/voice_track.py <episode> <out.wav>
Ortak araç (kökte): s004'ten taşındı; lines.json'da voice_at yoksa ilk kelime t0'a (cümlenin vuruşu) oturtulur.
Prints the placement table (first word vs. its beat). Exit 0 ok, 1 missing / overlapping / late clips or a word off its beat."""
import json, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf

ep, out = sys.argv[1], sys.argv[2]
L = json.load(open(os.path.join(ep, 'script/lines.json')))
W = json.load(open(os.path.join(ep, 'audio/voice/words.json')))
fade = L.get('fade', {}).get('t0', 1e9)
lines = sorted([l for l in L['lines'] if l['kind'] == 'narration'], key=lambda l: l['t0'])
sr, buf, prev_end, bad = None, None, -float("inf"), 0
print('voice placement (first word vs. the sentence beat):')
for l in lines:
    f = os.path.join(ep, 'audio/voice', l['id'] + '.wav')
    if not os.path.exists(f): print('  missing', l['id']); bad += 1; continue
    if 'voice_at' not in l: l['voice_at'] = l['t0'] - W[l['id']][0]['start']   # eski bölümler (s002/s003): ilk kelime t0'a
    a, r = sf.read(f, always_2d=True); a = a.mean(1)
    if sr is None: sr = r; buf = np.zeros(int(round(L['dur'] * sr)))
    if r != sr: print('  sample rate differs:', f); bad += 1; continue
    i = int(round(l['voice_at'] * sr)); start = i / sr; end = start + len(a) / sr
    word = start + W[l['id']][0]['start']; off = word - l['t0']
    ok = abs(off) <= 0.05 and start >= prev_end - 1e-3 and end + 0.3 <= l['t1'] + 1e-3 and end <= fade
    print(f"  {l['id']:4s} beat {l.get('at', ''):7s} {l['t0']:7.3f} s · clip {start:7.3f}–{end:7.3f} · first word {word:7.3f} ({off * 1000:+5.1f} ms) · sentence to {l['t1']:7.3f} {'ok' if ok else 'BAD'}")
    if not ok: bad += 1
    # İlk kelime 0. vuruştaysa klibin vuruş öncesindeki kısmı dosya dışına düşebilir.
    left, right = max(0, i), min(i + len(a), len(buf))
    if left < right:
        buf[left:right] += a[left - i:right - i]
    prev_end = end
if buf is None: sys.exit(1)
with tempfile.TemporaryDirectory() as td:
    raw = os.path.join(td, 'raw.wav'); sf.write(raw, np.stack([buf, buf], 1), sr, subtype='PCM_16')   # dual mono: measured as stereo
    LN = 'loudnorm=I=-14:TP=-1.5:LRA=11'
    p1 = subprocess.run(['ffmpeg', '-hide_banner', '-threads', '2', '-i', raw, '-af', LN + ':print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
    m = json.loads(p1[p1.rindex('{'):p1.rindex('}') + 1])
    af = (f"{LN}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}"
          f":offset={m['target_offset']}:linear=true,aresample=48000,apad")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-threads', '2', '-i', raw, '-af', af, '-ar', '48000', '-t', f"{L['dur']:.6f}", '-c:a', 'pcm_s16le', out], check=True)
print(f"voice track: {len(lines)} clips, {len(buf) / sr:.3f} s (film {L['dur']:.3f} s), input {m['input_i']} LUFS → −14 LUFS / TP −1.5 → {out}")
sys.exit(1 if bad else 0)
