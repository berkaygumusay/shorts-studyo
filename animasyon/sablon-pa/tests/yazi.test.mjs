import assert from 'node:assert/strict';
import test from 'node:test';
import { longSentence } from './fikstur.mjs';
import { blockLayout, fitText, kelimeler, textRuns } from '../src/pa-yazi.js';

const canvas = () => ({
  measureText(text) {
    const size = Number(/(\d+(?:\.\d+)?)px/u.exec(this.font)[1]);
    const width = text.length * (size * (this.font.includes('IM Fell English') ? 0.44 : 0.5) + parseFloat(this.letterSpacing));
    return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, actualBoundingBoxAscent: size * 0.7,
      actualBoundingBoxDescent: size * 0.15 };
  },
});

test('en büyük puntoyu seçer, üç satırı aşmaz ve metin sığmazsa durur', () => {
  const bounds = { x0: 60, x1: 180, y0: 200, y1: 360 };
  const opts = { min: 54, max: 64 };
  const layout = fitText(canvas(), 'a', 'dört dört', 'Archivo', bounds, opts);
  assert.equal(layout.size, 60);
  assert.equal(layout.rows.length, 2);
  assert.deepEqual(layout.rows.map(row => row.text), ['dört', 'dört']);
  assert.throws(() => fitText(canvas(), 'b', 'dört dört dört dört dört', 'Archivo', bounds, opts), /b:.*sığmıyor/u);
});

test('s004 cümlesi tam bloğa sığar ve ekranın iki cümlesi en büyük ortak puntoyu kullanır', () => {
  const header = { block: [40, 1400, 1000, 280], size: 24, inset: 26, gap: 14 };
  const lines = [{ id: 'a', text: longSentence, role: 'cumle1' }, { id: 'b', text: "Albüm 1971'de çıktı.", role: 'cumle2' }];
  const closing = [{ id: 'c', text: 'Bir merdiven.', role: 'kapanis' }];
  const { sig, signature, layouts: [[first, second], [last]] } = blockLayout(canvas(), [lines, closing], header, 9, 'IM Fell English');
  assert.equal([...longSentence].length, 98);
  assert.equal(signature, 'PLAK ARKASI · No. 009');
  assert.equal(sig.baseline, 1654);
  const bounds = { x0: 60, x1: 940, y0: 1410, y1: sig.y0 - header.gap };
  const largest = fitText(canvas(), 'a', longSentence, 'IM Fell English', bounds, { min: 54, max: 64 });
  assert.ok(largest.size < 64);
  assert.equal(first.size, largest.size);
  assert.equal(second.size, largest.size);
  assert.equal(first.rows.length, 3);
  assert.equal(last.size, 84);
  for (const { rows } of [first, second, last]) {
    assert.ok(rows.every(({ x0, x1, y0, y1 }) => x0 >= bounds.x0 && x1 <= bounds.x1 && y0 >= bounds.y0 && y1 <= bounds.y1));
    assert.ok(Math.abs(rows[0].y0 + rows.at(-1).y1 - bounds.y0 - bounds.y1) < 1e-6);
  }
  const runs = textRuns("Albüm 1971'de çıktı.", 'IM Fell English', 64);
  assert.match(runs.find(run => run.text === '1971').font, /Cinzel/u);
  assert.equal(textRuns('1971', 'Archivo', 64)[0].font, '400 64px "Archivo"');
});

test('Türkçe soru eki önceki kelimeden kopmaz', () => {
  assert.deepEqual(kelimeler('Aynı şarkı mı?'), ['Aynı', 'şarkı mı?']);
  assert.deepEqual(kelimeler('Biliyor musunuz? Duydun mu, peki'), ['Biliyor musunuz?', 'Duydun mu,', 'peki']);
  for (const ek of ['mi', 'mü', 'mısın', 'misiniz', 'mıydı', 'miymiş', 'mudur', 'müyüz']) {
    assert.deepEqual(kelimeler(`öyle ${ek}?`), [`öyle ${ek}?`], ek);
  }
  assert.deepEqual(kelimeler('mı başta kalır'), ['mı', 'başta', 'kalır']);
  assert.deepEqual(kelimeler('Mısır mira mum'), ['Mısır', 'mira', 'mum']);
  const opts = { min: 60, max: 60 };
  const bounds = { x0: 0, x1: 300, y0: 0, y1: 600 };
  assert.deepEqual(fitText(canvas(), 'k', 'Aynı şarkı mı?', 'Archivo', bounds, opts).rows.map(r => r.text), ['Aynı', 'şarkı mı?']);
});

test('son satırda tek kısa kelime kalırsa önceki satırdan bir kelime iner, sığmazsa inmez', () => {
  const opts = { min: 60, max: 60 };
  const at = chars => ({ x0: 0, x1: chars * 30, y0: 0, y1: 600 });
  assert.deepEqual(fitText(canvas(), 'a', 'Uzun yolun en.', 'Archivo', at(10), opts).rows.map(r => r.text), ['Uzun', 'yolun en.']);
  assert.deepEqual(fitText(canvas(), 'b', 'ab Merdivenler ah.', 'Archivo', at(14), opts).rows.map(r => r.text), ['ab Merdivenler', 'ah.']);
  assert.deepEqual(fitText(canvas(), 'c', 'Uzun yolun sonunda.', 'Archivo', at(10), opts).rows.map(r => r.text), ['Uzun yolun', 'sonunda.']);
});
