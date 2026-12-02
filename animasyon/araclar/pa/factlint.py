"""Ekrandaki her sayı research/facts.json'da geçiyor mu? Kullanım: python3 tools/factlint.py <bölüm klasörü>
Sayılar normalize edilir: '10.000' → 10000, '11,2' → 11.2. facts içindeki claim/number/note alanlarında aranır. Çıkış 0 temiz, 1 kaynaksız sayı var."""
import json, re, sys, os
d = sys.argv[1]
def nums(s):
    out = set()
    for m in re.findall(r'\d[\d.,]*', s):
        m = m.rstrip('.,')
        if re.fullmatch(r'\d{1,3}(\.\d{3})+', m): out.add(float(m.replace('.', '')))
        else: out.add(float(m.replace('.', '').replace(',', '.')) if ',' in m else float(m))
    return out
facts = json.load(open(os.path.join(d, 'research/facts.json')))
known = set()
for f in facts:
    for k in ('claim', 'number', 'note'):
        if f.get(k): known |= nums(str(f[k]))
bad = []
for l in json.load(open(os.path.join(d, 'script/lines.json')))['lines']:
    if l.get('pass'): continue   # kaynak satırı / ince yazı
    for n in nums(l['text']):
        if n not in known: bad.append(f"{l['id']}: {n} ← \"{l['text']}\"")
for b in bad: print('NOSRC', b)
print(f'kaynaksız sayı: {len(bad)}'); sys.exit(1 if bad else 0)
