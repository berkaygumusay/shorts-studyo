# Adds timing fields (bar, beat, bars_hold, rows, image) and the closing fade to script/narration.json.
# Never touches "text": asserts afterwards that every text is byte-identical to script/v0/narration.approved.json.
import json, os
EP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(EP, 'script/narration.json'); A = json.load(open(os.path.join(EP, 'script/v0/narration.approved.json')))
FADE = {"from": [18, 2], "to": [18, 4]}
# id: (bar, beat, [row1, row2?], image)   rows split the approved sentence on a space; end = next screen's first beat / the fade
# v2 (G13): one sentence at a time in the block. id: (bar, beat, [row1, row2?], image). A sentence ends where the next one starts;
# the last one ends where the fade starts. Starts chosen so every sentence holds need..1.3×need after it has landed (gen_lines checks).
T = {
 's1a': (1, 1.5, ['Bu şarkı, annesine bir cinayeti', 'itiraf eden bir gencin hikâyesi.'], 'Kapak afişi; kamera perdeye doğru yavaşça ilerler, 1.2 başlıkta parıltı, 2.1 takip spotu perdeye düşer'),
 's1b': (2, 4.0, ['Ya da en azından öyle görünüyor.'], 'Perdeye yakın plan: arkada bir gölge belirir, 3.1 ikiye ayrılır, 3.3 biri döner'),
 's2a': (3, 4.5, ['Queen bu şarkıyı 1975’te yayımladı; sözünü', 've müziğini Freddie Mercury yazmıştı.'], 'Kamera taca kalkar: kadran + QUEEN ◆ 1975 parlar; ibre altı bölümü tek tek dolaşır'),
 's2b': (5, 4.5, ['Çok uzun bulundu, ama İngiltere’de', 'dokuz hafta bir numarada kaldı.'], 'Perde ve rampa: sahneden uzun bir program şeridi açılır; dokuz rampa ışığı tek tek yanar'),
 's3a': (7, 3.0, ['Şarkıda genç bir adam, annesine', 'bir insanı öldürdüğünü anlatır.'], 'Perde ortadan açılır, kamera sahneye girer: genç adam annesine döner, itiraf eder'),
 's3b': (9, 2.0, ['Yaptığı geri alınamaz;', 'her şeyi bırakıp kaçmak ister.'], 'Arka duvardaki yelpaze kapanır, ardında ışıklı bir kapı ve rüzgâr; adam kapıya doğru yürür'),
 's4a': (10, 4.0, ['Sonra şarkı bir operaya dönüşür:', 'sesler, onun ruhu için çekişir.'], 'Işık patlaması: koro sıraları yükselir, terazi iki yana yatar'),
 's4b': (12, 3.0, ['Önce isyan eder, sonunda', 'sakin bir kabullenişe varır.'], 'Yakın plan: yumruklar ve şimşekler; 13.1 gong, koro iner, adam diz çöker'),
 's5a': (14, 1.0, ['Mercury, şarkının ne anlattığını', 'hiçbir zaman açıkça söylemedi.'], 'Boş sahne: mikrofon ve kapalı bir kuyruklu piyano; 15.2 (piyano girer) kapak açılır'),
 's5b': (15, 4.0, ['Brian May’e göre ise şarkıya', 'kendinden çok şey katmıştı.'], 'Mikrofona yakın plan; arkadaki yelpazede genç adamın gölgesi büyür'),
 's6a': (17, 2.0, ['Bir itiraf. Ama kimin?'], 'Kamera geri çekilir, perde kapanır, ışıklar sırayla söner; sonra ekran kararır'),
}
KEY = {'s6a': 'Ama kimin?'}
N = json.load(open(P))
bi = lambda bar, beat: (bar - 1) * 4 + (beat - 1)       # 4/4 throughout (downbeats are every 4 beats in timeline.json)
order = [l['id'] for l in N['lines']]
for l in N['lines']:
    bar, beat, rows, img = T[l['id']]
    k = order.index(l['id']); nxt = T[order[k + 1]] if k + 1 < len(order) else None
    end = bi(nxt[0], nxt[1]) if nxt else bi(*FADE['from'])
    l['bar'], l['beat'], l['bars_hold'] = bar, float(beat), (end - bi(bar, beat)) / 4
    # rows start on the half beat after one another
    l['slot'] = 's1'                                       # v2: one sentence at a time
    l['rows'] = [{'text': r, 'bar': bar, 'beat': float(beat)} for j, r in enumerate(rows)]   # the rows print together
    if l['id'] in KEY: l['rows'][0]['key'] = KEY[l['id']]   # the gold word(s) of the closing row
    l['image'] = img
    assert ' '.join(rows) == l['text'], l['id']
N['fade'] = {'_': 'Kapanış cümlesi okunduktan sonra: ışıklar söner, iki lake kanat kapanır; to’dan filmin sonuna kadar boş koyu zemin (ileride logo).',
             '_tail': "2026-11-18 (kullanıcı: logo daha uzun kalsın): film, timeline.json dur'dan (son ölçünün sonu) sonra tail_beats vuruş daha sürer; logo fade.to'da ½ vuruşta belirir ve sona kadar (~2 sn tam görünür) durur. Bu vuruşlar yalnız filmin uzunluğuna eklenir (window.DUR, lines.json dur); sönme ve ondan önceki her şey timeline.json dur'a göre aynı kalır.",
             'tail_beats': 2, **FADE}
for a, b in zip(A['lines'], N['lines']): assert a['text'] == b['text'] and a['id'] == b['id'] and a['facts'] == b['facts'], a['id']
json.dump(N, open(P, 'w'), ensure_ascii=False, indent=1)
print('narration.json: timing filled, texts identical to the approved copy')
