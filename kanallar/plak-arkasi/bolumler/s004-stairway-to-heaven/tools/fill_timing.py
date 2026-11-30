# Adds timing/schema fields (bar, beat, bars_hold, slot, role, rows, image) and the closing fade to script/narration.json.
# Never touches "text", "id" or "facts": asserts afterwards that they are identical to script/v0/narration.approved.json.
# One sentence at a time in the block (G13): a sentence ends where the next one starts; the last one ends where the fade starts.
# Starts are the earliest half beats that give every sentence its reading time (gen_lines checks SHORT / LONGHOLD / END).
import json, os
EP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(EP, 'script/narration.json'); A = json.load(open(os.path.join(EP, 'script/v0/narration.approved.json')))
FADE = {"from": [22, 2], "to": [22, 4]}
# id: (bar, beat, role, [rows], picture)
T = {
 's1a': (1, 1.5, 'cumle1', ['Rock tarihinin en ünlü', 'şarkılarından biri, bir kadın', 'hakkında alaycı bir sözle başlıyor.'], 'Kapak: taş duvarda oyma başlık, pencerenin başı ışık; kamera bütün merdiveni aşağı iner, dibindeki kadına'),
 's1b': (3, 2.0, 'cumle2', ['Ama şarkı orada kalmıyor.'], 'Işık kadından ayrılır, basamak basamak yukarı çıkar; kamera onunla kalkar'),
 's2a': (4, 2.0, 'cumle1', ["Led Zeppelin bu şarkıyı 1971'de,", 'kapağında adı bile yazmayan', 'dördüncü albümünde yayımladı.'], 'Sağ üçgende boş beyaz kılıf; plak kayarak çıkar, etiketi boş; dört küçük yuvarlak tek tek yanar'),
 's2b': (6, 2.5, 'cumle2', ['Grup onu single olarak çıkarmadı;', 'yine de ABD radyolarının en çok', 'istenen şarkılarından biri oldu.'], 'Plaktan halkalar yayılır, her vuruşta bir halka camları yakar; kamera geri çekilir'),
 's3a': (8, 3.5, 'cumle1', ['Şarkıdaki kadın, her şeyin', 'satın alınabileceğinden emindir;', 'cennete çıkan merdivenin bile.'], 'Kadın her basamağa bir altın koyar, basamak sert altın ışıkla yanar, bir basamak çıkar'),
 's3b': (10, 4.0, 'cumle2', ['Ama şarkı ilerledikçe sert ton', 'yumuşar ve yol değiştirmenin', 'hâlâ mümkün olduğunu sezdirir.'], 'Işık sertten yumuşağa döner; sol sahanlıktan yeşil bir yol taş taş açılır, bir ağaca varır'),
 's4a': (12, 4.5, 'cumle1', ['Müzik de bu yolu izler: bir akustik', 'gitar ve flütlerle fısıltı gibi', 'başlar, adım adım büyür.'], 'Dipte gitar ve iki blok flüt hafifçe yanar; basamaklar birer birer yanarak yukarı çıkar, kamera izler'),
 's4b': (15, 1.0, 'cumle2', ['Davul ancak dördüncü dakikayı', 'geçince girer; şarkı sert bir finale', 'tırmanır ve tek bir sesle biter.'], 'Merdivenin ortasında davul yanar; sıcak ışık basamakları ikişer ikişer tırmanır, baş tutuşur; 16.4 her şey söner, tek bir beyaz cam kalır'),
 's5a': (17, 1.5, 'cumle1', ['Robert Plant, ilk dizelerin bir', 'akşam şömine başında, Jimmy Page', 'gitar çalarken geldiğini anlattı.'], 'Akşam: pencere kararır, şömine camı kendi ışığıyla yanar; biri gitar çalar, öteki kâğıda yazar'),
 's5b': (19, 2.5, 'cumle2', ['Ona göre şarkıdaki kadın, istediği', 'her şeyi hep elde eden biriydi.'], 'Yine dipteki kadın (ilk kadraj, yeni ışık): altın parçalar her vuruşta onun kollarına kayar'),
 's6':  (21, 1.5, 'kapanis', ['Bir merdiven.', 'Peki satılık mı?'], 'Bütün pencere: merdiven baştan sona bedava güneşle yanar; sonra bulut, bütün camlar griye döner, ekran söner'),
}
KEY = {'s6': (1, 'Peki satılık mı?')}
N = json.load(open(P))
bi = lambda bar, beat: (bar - 1) * 4 + (beat - 1)
order = [l['id'] for l in N['lines']]
for l in N['lines']:
    bar, beat, role, rows, img = T[l['id']]
    k = order.index(l['id']); nxt = T[order[k + 1]] if k + 1 < len(order) else None
    end = bi(nxt[0], nxt[1]) if nxt else bi(*FADE['from'])
    l['bar'], l['beat'], l['bars_hold'] = bar, float(beat), (end - bi(bar, beat)) / 4
    l['slot'], l['role'] = 's1', role
    l['rows'] = [{'text': r, 'bar': bar, 'beat': float(beat)} for r in rows]
    if l['id'] in KEY: j, kw = KEY[l['id']]; l['rows'][j]['key'] = kw
    l['image'] = img
    assert ' '.join(rows) == l['text'], l['id']
N['fade'] = {'_': 'Kapanış cümlesi okunduktan sonra: bulut güneşi örter, bütün camlar griye döner, taş kararır; to’dan filmin sonuna kadar boş koyu zemin (ileride logo).',
             '_tail': "2026-11-18 (kullanıcı: logo daha uzun kalsın): film, timeline.json dur'dan (son ölçünün sonu) sonra tail_beats vuruş daha sürer; logo fade.to'da ½ vuruşta belirir ve sona kadar (~2 sn tam görünür) durur. Bu vuruşlar yalnız filmin uzunluğuna eklenir (window.DUR, lines.json dur); sönme ve ondan önceki her şey timeline.json dur'a göre aynı kalır.",
             'tail_beats': 2, **FADE}
for a, b in zip(A['lines'], N['lines']): assert a['text'] == b['text'] and a['id'] == b['id'] and a['facts'] == b['facts'] and a['part'] == b['part'] and a['card'] == b['card'], a['id']
assert len(A['lines']) == len(N['lines'])
json.dump(N, open(P, 'w'), ensure_ascii=False, indent=1)
print('narration.json: timing filled, texts identical to the approved copy')
