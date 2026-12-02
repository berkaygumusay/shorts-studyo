# Adds timing fields (bar, beat, bars_hold, rows, image) and the closing fade to script/narration.json.
# Never touches "text": asserts afterwards that every text is byte-identical to script/v0/narration.approved.json.
import json, os
EP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(EP, 'script/narration.json'); A = json.load(open(os.path.join(EP, 'script/v0/narration.approved.json')))
FADE = {"from": [18, 2], "to": [18, 4]}
# id: (bar, beat, [row1, row2?], image)   rows split the approved sentence on a space; end = next screen's first beat / the fade
T = {
 's1a': (1, 1.5, ['Bu şarkı, annesine bir cinayeti', 'itiraf eden bir gencin hikâyesi.'], 'Kapak: opera prosenyumu, kapalı perde, kadran 1. bölümde'),
 's1b': (2, 4.0, ['Ya da en azından öyle görünüyor.'], 'Perdenin ardında bir gölge belirir; 3.1’de ikinci ışıkla ikinci gölge'),
 's2a': (4, 1.0, ['Queen bu şarkıyı 1975’te yayımladı; sözünü', 've müziğini Freddie Mercury yazmıştı.'], 'Kamera künyeye yaklaşır; QUEEN ◆ 1975 parlar, ibre altı bölümü dolaşır'),
 's2b': (5, 3.5, ['Çok uzun bulundu, ama İngiltere’de', 'dokuz hafta bir numarada kaldı.'], 'Kamera geri çekilir; dokuz rampa ışığı tek tek yanar'),
 's3a': (7, 1.0, ['Şarkıda genç bir adam, annesine', 'bir insanı öldürdüğünü anlatır.'], 'Perde ortadan açılır, kamera sahneye girer: genç adam ve annesi, tek spot'),
 's3b': (8, 3.0, ['Yaptığı geri alınamaz;', 'her şeyi bırakıp kaçmak ister.'], 'Genç adam döner, ışığın dışına doğru adım atar'),
 's4a': (10, 1.0, ['Sonra şarkı bir operaya dönüşür:', 'sesler, onun ruhu için çekişir.'], 'Koro sıraları yükselir, terazi iki yana yatar'),
 's4b': (11, 3.0, ['Önce isyan eder, sonunda', 'sakin bir kabullenişe varır.'], 'Şimşekler (isyan), sonra sakinlik: koro iner, gong halkaları'),
 's5a': (13, 1.0, ['Mercury, şarkının ne anlattığını', 'hiçbir zaman açıkça söylemedi.'], 'Boş sahne: spotun altında tek mikrofon'),
 's5b': (15, 1.0, ['Brian May’e göre ise şarkıya', 'kendinden çok şey katmıştı.'], 'Mikrofonun ardında, fonda genç adamın gölgesi belirir (15.2: piyano girer)'),
 's6a': (17, 1.0, ['Bir itiraf. Ama kimin?'], 'Kamera geri çekilir, perde kapanır, ışıklar sırayla söner; sonra ekran kararır'),
}
KEY = {'s6a': 'Ama kimin?'}
N = json.load(open(P))
bi = lambda bar, beat: (bar - 1) * 4 + (beat - 1)       # 4/4 throughout (downbeats are every 4 beats in timeline.json)
cards = {}
for l in N['lines']: cards.setdefault(l['card'], []).append(l['id'])
first = {c: T[ids[0]] for c, ids in cards.items()}
for l in N['lines']:
    bar, beat, rows, img = T[l['id']]
    c = l['card']; nxt = first.get(c + 1)
    end = bi(nxt[0], nxt[1]) if nxt else bi(*FADE['from'])
    l['bar'], l['beat'], l['bars_hold'] = bar, float(beat), (end - bi(bar, beat)) / 4
    # rows start on the half beat after one another
    l['rows'] = [{'text': r, 'bar': bar, 'beat': float(beat + .5 * j)} for j, r in enumerate(rows)]
    if l['id'] in KEY: l['rows'][0]['key'] = KEY[l['id']]   # the gold word(s) of the closing row
    l['image'] = img
    assert ' '.join(rows) == l['text'], l['id']
N['fade'] = {'_': 'Kapanış cümlesi okunduktan sonra: ışıklar söner, iki lake kanat kapanır; to’dan filmin sonuna kadar boş koyu zemin (ileride logo).', **FADE}
for a, b in zip(A['lines'], N['lines']): assert a['text'] == b['text'] and a['id'] == b['id'] and a['facts'] == b['facts'], a['id']
json.dump(N, open(P, 'w'), ensure_ascii=False, indent=1)
print('narration.json: timing filled, texts identical to the approved copy')
