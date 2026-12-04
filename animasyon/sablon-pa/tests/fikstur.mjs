import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const read = url => JSON.parse(readFileSync(url, 'utf8'));
export const root = new URL('../../../', import.meta.url);
const s004 = new URL('kanallar/plak-arkasi/bolumler/s004-stairway-to-heaven/', root);
export const timeline = read(new URL('timeline.json', s004));
export const facts = read(new URL('research/facts.json', s004));
const legacy = read(new URL('script/narration.json', s004));
export const longSentence = legacy.lines.find(line => line.id === 's2b').text;
const require = createRequire(new URL('arayuz/package.json', root));
const { tsImport } = require('tsx/esm/api');
const { paYerlesim } = await tsImport(new URL('arayuz/src/animasyon/pa-yerlesim.ts', root).href, import.meta.url);

export const legacyDraft = {
  baslik: 'Stairway to Heaven',
  ekranlar: [1, 2, 3, 4, 5, 6].map(card => {
    const lines = legacy.lines.filter(line => line.card === card);
    return {
      bolum: lines[0].part, olcu_sayisi: 3,
      cumleler: lines.map(({ id, text, facts, image }) => ({ id, text, facts, image })),
    };
  }),
};

// Five cards fit before the real vocal onset. Pair a long sentence with a
// short one so the fixture exercises full-block wrapping within the PA-2 budget.
const texts = [
  ['Rock tarihinin en ünlü şarkılarından biri, bir kadına alaycı bir sözle başlıyor.', 'Ama durun.'],
  ["Led Zeppelin bu şarkıyı 1971'de, kapağı adsız dördüncü albümünde yayımladı.", 'Single olmadı.'],
  ['Satılık mı?', 'Şarkı ilerledikçe sert ton yumuşar ve yol değiştirmenin hâlâ mümkün olduğu sezilir.'],
  ['Sakin.', 'Davul dördüncü dakikayı geçince girer; şarkı sert bir finale tırmanır ve tek sesle biter.'],
  ['Bir merdiven. Peki satılık mı?'],
];
const draft = {
  ...legacyDraft,
  ekranlar: [0, 1, 2, 3, 5].map((source, i) => ({
    ...legacyDraft.ekranlar[source],
    cumleler: legacyDraft.ekranlar[source].cumleler.map((line, j) => ({ ...line, text: texts[i][j] })),
  })),
};
export const placement = paYerlesim(timeline, draft);
export const legacyPlacement = paYerlesim(timeline, legacyDraft);
