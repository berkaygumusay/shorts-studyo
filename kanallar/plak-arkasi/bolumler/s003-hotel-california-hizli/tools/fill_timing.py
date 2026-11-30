# Hızlı sürüm pilotu (2026-11-21): fills the timing/schema fields of script/narration.json from the VOICE (G15, s004's voice-driven
# schedule, here written once into the file instead of computed in the page): bar, beat, bars_hold, slot, role, rows, image, and the fade.
# Never touches "id", "text", "facts", "card", "part", "new": asserts afterwards that they are identical to script/v8_hizli/narration.approved.json.
#
# Rule (user decision 2026-11-21, "everything faster"):
#  - s1a starts on 1.1,5 (the cover frame at 0.1 s stays clean, as before).
#  - every sentence's FIRST WORD lands on its start (words.json[id][0].start = lead; tools/voice_track.py places the clip at t0 − lead);
#    it holds until its clip has ended + VOICE_PAD (the clip carries ~0.11 s of silence after the last word), rounded UP to the next
#    half beat (beatcheck --sub 2); the next sentence starts right there. So voices never overlap and the gap is the smallest the grid allows.
#  - the G13 reading time (nonspace/15 + 1.5 s) is NOT used for voiced sentences in this pilot (the voice carries the text).
#  - EXTRA: whole beats added on purpose where the picture needs them (see the reason); without them s6a would land a beat before the vocal.
#  - the closing fade starts where s6a ends and lasts FADE_BEATS; the logo then stays LOGO_BEATS (½ beat in + 2.5 beats fully visible = as now).
# Seconds are read from the audio data only (dur.json / words.json); narration.json gets bar/beat values (no seconds in the film code).
import json, math, os
EP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
J = lambda f: json.load(open(os.path.join(EP, f)))
P = os.path.join(EP, 'script/narration.json')
A = J('script/v8_hizli/narration.approved.json'); TLJ = J('timeline.json'); D = J('audio/voice/dur.json'); W = J('audio/voice/words.json')
VOICE_PAD, FADE_BEATS, LOGO_BEATS = 0.3, 2.5, 3
START = 0.5                                  # beats from 1.1 (= 1.1,5)
EXTRA = {'s6a': (1, 'kapanış sorusu bir vuruş daha kalır (itiş kapıya sürer); readcheck kapanış satırı için 2,90 sn ister, ses + 0,3 sn ile 2,40 sn kalıyordu. Film 58,55 → 59,36 sn (eski 60,20 sn\'ye daha yakın)'),
         's1b': (1, 'açılış kancası: "karanlık" kelimesinden sonra kapının kemerleri gece mavisine yeniden mürekkeplenir (görüntünün vuruşu); bu vuruş olmadan s6a vokal girişinden bir vuruş önce düşerdi')}
# beat map, the same arithmetic as src/timeline.js (at / pos over beats[]; bars from downbeats[])
B, DB = TLJ['beats'], TLJ['downbeats']
bi = [min(range(len(B)), key=lambda i: abs(B[i] - d)) for d in DB]
assert all(bi[k] == 4 * k for k in range(len(bi))), 'downbeats are not every 4 beats'
def at(p):
    n = len(B) - 1
    if p >= n: return B[n] + (p - n) * (B[n] - B[n - 1])
    i = int(math.floor(p)); return B[i] + (B[i + 1] - B[i]) * (p - i)
def pos(t):
    for i in range(len(B) - 1):
        if B[i + 1] > t: return i + (t - B[i]) / (B[i + 1] - B[i])
    raise ValueError(t)
bar_beat = lambda p: (int(p // 4) + 1, round(p % 4 + 1, 3))
# id: (role, [rows], picture). The 11 old sentences keep the approved episode's row breaks; the 4 new ones are broken by sense.
T = {
 's1a': ('cumle1', ['Bu şarkı, Kaliforniya’ya', 'yazılmış bir güzelleme değil.'], 'Açılış afişi (kapak karesi aynı): yavaş kayma, CALIFORNIA baskısı kayar; sonra kapıya itiş başlar'),
 's1b': ('cumle2', ['Anlattığı hikâye', 'çok daha karanlık.'], 'Kapıya itiş sürer; güneş batar, "karanlık"tan sonra kemerler gece mavisine yeniden mürekkeplenir'),
 's2a': ('cumle1', ['Eagles, Hotel California’yı', '1976’da yayımladı.'], 'Gece çöl yolu, uzakta otelin ışığı; her vuruşta bir adım yaklaşma, odalar yanar'),
 's2b': ('cumle2', ['Şarkı birkaç ay içinde', 'ABD’de bir numaraya yükseldi.'], 'Çan ve HOTEL CALIFORNIA tabelası; çan her vuruşta çalar'),
 's2c': ('cumle2', ['1978’de Grammy’de', 'Yılın Kaydı ödülünü kazandı.'], 'YENİ: sahnede spot ışığı; ışığın içinde kaide üstünde pirinç bir gramofon (gerçek heykelcik değil), borusundan ses halkaları'),
 'y1a': ('cumle1', ['Şarkının akorlarını gitarist Don Felder,', 'Malibu’da kiraladığı bir sahil evinde', '12 telli gitarla buldu.'], 'YENİ: alacakaranlıkta okyanus kıyısında ayaklar üstünde sahil evi, penceresi yanar; ön planda 12 telli gitar, her vuruşta bir akor'),
 'y1b': ('cumle2', ['Demonun çalışma adı', '“Mexican Reggae”ydi; sözleri', 'Don Henley, Glenn Frey’le birlikte yazdı.'], 'YENİ: dönen makaralı teyp (demo); altında kâğıt, iki kalem sırayla okunmaz satırlar yazar'),
 's3a': ('cumle1', ['Şarkıda, gece çölde yol alan', 'yorgun bir yolcu uzakta bir ışık görür.'], 'Yorgun yolcu (arkadan) gece yolunda uzaktaki ışığa yürür'),
 's3b': ('cumle2', ['Geceyi geçirmek için', 'o otelde durur.'], 'Kapıda mumlu kadın; yolcu gelip durur'),
 's4a': ('cumle1', ['İçeride aynalar, şampanya,', 'bitmeyen bir eğlence vardır.'], 'Aynalı tavan ve pembe şampanya; yansıma, kadeh dolar'),
 's4b': ('cumle2', ['Ama yolcu oradan', 'bir daha çıkamaz.'], 'Mumlu sıcak koridorda yolcu koşar, koridor bitmez'),
 's5a': ('cumle1', ['Grup şarkıyı, Los Angeles’taki şatafatlı', 'hayatın bir yorumu olarak anlattı.'], 'Otelin gece ışıkları ve palmiyeler; odalar yanıp söner, kamera kule tepesine kalkar'),
 's5b': ('cumle2', ['Henley’e göre ise asıl konu,', 'Amerikan rüyasının karanlık yüzüydü.'], 'Yeniden mürekkeplenmiş koridorun sonunda açılış afişinin baskısı; yolcu koşup varır, baskı karanlık yüzüne çevrilir'),
 's5c': ('cumle2', ['Henley, şarkıyı “masumiyetten', 'deneyime bir yolculuk” diye tanımladı.'], 'YENİ: koridor açıktan koyuya basamaklı mürekkeplenir (yakında kâğıt/şeftali, uzakta gece); yolcu karanlığa doğru yürür, her vuruşta ışık bir basamak geri çekilir'),
 's6a': ('kapanis', ['Girmek kolay. Ya çıkmak?'], 'Kamera karanlık baskıya girer, yolcu afişin yolundan kapıya yürür; sonra ekran söner, logo'),
}
KEY = {'s6a': (0, 'Ya çıkmak?')}
N = json.load(open(P))
ids = [l['id'] for l in N['lines']]
assert ids == [l['id'] for l in A['lines']]
p, sched = START, []
for l in N['lines']:
    k = l['id']; t0 = at(p); ld = W[k][0]['start']
    end = t0 - ld + D[k] + VOICE_PAD
    p1 = math.ceil(pos(end) * 2 - 1e-6) / 2 + EXTRA.get(k, (0, ''))[0]
    role, rows, img = T[k]
    assert ' '.join(rows) == l['text'], k
    bar, beat = bar_beat(p)
    l['bar'], l['beat'], l['bars_hold'] = bar, float(beat), (p1 - p) / 4
    l['slot'], l['role'] = 's1', role
    l['rows'] = [{'text': r, 'bar': bar, 'beat': float(beat)} for r in rows]
    if k in KEY: j, kw = KEY[k]; l['rows'][j]['key'] = kw
    if k in EXTRA: l['hold_extra_beats'] = EXTRA[k][0]; l['_hold'] = EXTRA[k][1]
    l['image'] = img
    sched.append((k, p, p1, t0, t0 - ld + W[k][-1]['end'], at(p1)))
    p = p1
vin = pos(TLJ['vocal_in']['t'])
k6 = [s for s in sched if s[0] == 's6a'][0]
assert vin - 1e-6 <= k6[1] <= vin + 1, f's6a at beat {k6[1]} must land at or just after the vocal entry (beat {vin:.2f})'
f0, f1 = p, p + FADE_BEATS
N['fade'] = {'_': 'Kapanış cümlesi (s6a) sesiyle birlikte biter bitmez görüntü koyu mürekkebe (PAL.near) söner; to vuruşunda seri logosu ½ vuruşta belirir.',
             '_logo': 'Hızlı sürüm pilotu (2026-11-21): filmin uzunluğu = fade.to + logo_beats vuruş (src/timeline.js filmEnd). 3 vuruş = önceki filmdekiyle aynı logo süresi (½ vuruş belirme + 2,5 vuruş tam görünür ≈ 2,03 sn). Eski tail_beats (timeline.json dur + 2 vuruş) burada kullanılmaz: s6a vokal girişinde başlayınca sönme 18. ölçünün ortasında biter ve logo 18.4 + 2 vuruşa kadar ~3–4 sn kalırdı.',
             'from': list(bar_beat(f0)), 'to': list(bar_beat(f1)), 'logo_beats': LOGO_BEATS}
N['fade']['from'][1] = float(N['fade']['from'][1]); N['fade']['to'][1] = float(N['fade']['to'][1])
for a, b in zip(A['lines'], N['lines']):
    for f in ('id', 'text', 'facts', 'card', 'part', 'new'): assert a.get(f) == b.get(f), (a['id'], f)
assert len(A['lines']) == len(N['lines'])
json.dump(N, open(P, 'w'), ensure_ascii=False, indent=1)
print('narration.json: timing filled from the voice; id/text/facts/card/part identical to script/v8_hizli/narration.approved.json')
print(f"{'id':4s} {'bar.beat':>9s} {'start':>7s} {'speech end':>10s} {'ends':>7s} {'gap→next':>8s}")
for i, (k, a0, a1, t0, se, t1) in enumerate(sched):
    nxt = sched[i + 1][3] if i + 1 < len(sched) else None
    print(f"{k:4s} {'%d.%g' % bar_beat(a0):>9s} {t0:7.3f} {se:10.3f} {t1:7.3f} {('%.3f' % (nxt - se)) if nxt else '   —':>8s}")
print(f"s6a: beat {k6[1]} vs vocal_in beat {vin:.3f} ({TLJ['vocal_in']['t']} s) → +{(at(k6[1]) - TLJ['vocal_in']['t']) * 1000:.0f} ms")
print(f"fade {'%d.%g' % bar_beat(f0)} → {'%d.%g' % bar_beat(f1)} ({at(f0):.3f} → {at(f1):.3f} s) · film end {at(f1 + LOGO_BEATS):.3f} s")
