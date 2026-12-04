import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { checkTexts } from '../../araclar/pa/textcheck.mjs';
import { readingIssues } from '../tools/readcheck.mjs';

const root = new URL('../../../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('../sha256.json', import.meta.url), 'utf8'));

test('silme cümle ve ekran sınırında aynıdır, denetimler tek cümleyi ve tam görünür kareleri arar', async ({ mock }) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pa-bindirme-'));
  try {
    for (const [target, { source, overlay }] of Object.entries(manifest)) {
      if (overlay && target.startsWith('src/')) copyFileSync(new URL(source, root), path.join(dir, path.basename(target)));
    }
    const data = {
      'script/lines.json': {
        dur: 7, fps: 30, fade: { t0: 6, t1: 7 },
        lines: [
          { id: 'a', text: 'Giriş metni.', role: 'cumle1', card: 1, t0: 0, t1: 2, wipe_t1: 0.5, bar: 1, beat: 1 },
          { id: 'b', text: 'İkinci söz.', role: 'cumle2', card: 1, t0: 2, t1: 4, wipe_t1: 2.5, bar: 1, beat: 3 },
          { id: 'c', text: 'Kapanış.', role: 'kapanis', card: 2, t0: 4, t1: 6, wipe_t1: 4.5, bar: 2, beat: 1 },
        ],
      },
      'timeline.json': { beats: Array.from({ length: 10 }, (_, i) => i) },
      'stil/secim.json': { yazi_tipi: 'Archivo', palet: { zemin: '#191724', murekkep: '#fff0ca' } },
      'script/series.json': { header: { block: [40, 1400, 1000, 280], size: 24, inset: 26, gap: 14 } },
      'script/kunye.json': { yayin_no: 999 },
      'fonts/izinli.json': { Archivo: { asset: 'Archivo-VF.ttf', weight: '100 900' } },
    };
    mock.method(globalThis, 'fetch', async file => ({ ok: true, json: async () => data[file] }));
    const g = {
      reset() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillRect() {}, fillText() {},
      measureText(text) {
        const size = Number(/(\d+)px/u.exec(this.font)[1]);
        const width = text.length * size / 2;
        return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, actualBoundingBoxAscent: size * 0.7,
          actualBoundingBoxDescent: size * 0.15 };
      },
    };
    globalThis.window = {};
    globalThis.document = { querySelector: () => ({ getContext: () => g }), fonts: { add() {}, ready: Promise.resolve() } };
    globalThis.FontFace = class { async load() {} };
    const { kurBindirme } = await import(pathToFileURL(path.join(dir, 'bindirme.js')));
    await kurBindirme();
    const boxes = time => window.TEXTS(time).filter(({ id }) => id !== 'sig');
    for (const [t0, old, next] of [[2, 'a', 'b'], [4, 'b', 'c']]) {
      assert.deepEqual(boxes(t0).map(({ id }) => id), [old]);
      const [right, left] = boxes(t0 + 0.25);
      assert.deepEqual([right.id, left.id], [old, next]);
      assert.equal(right.x0, 540);
      assert.equal(left.x1, 540);
      assert.ok(right.clipped && left.clipped);
      assert.deepEqual(boxes(t0 + 0.5).map(({ id }) => id), [next]);
    }
    assert.deepEqual(boxes(6), []);

    const schedule = data['script/lines.json'];
    const checks = { SAFE: { x0: 60, x1: 940, y0: 180, y1: 1700 }, PAD: 4, KUN: data['script/series.json'].header, schedule };
    assert.deepEqual(readingIssues(schedule), []);
    const checked = checkTexts(checks);
    assert.deepEqual([checked.safe, checked.over, checked.kun], [[], [], []]);

    const original = window.TEXTS;
    window.TEXTS = time => {
      const rows = original(time);
      if (time === 1) return rows.filter(({ id }) => id !== 'a');
      if (time === 3) return [...rows, { id: 'a', x0: 60, x1: 100, y0: 1405, y1: 1430 }];
      return rows;
    };
    assert.deepEqual(readingIssues(schedule), ['a: tam görünür 44/45 kare']);
    const broken = checkTexts(checks);
    assert.deepEqual(broken.over, [['anlatım: b × a', 3]]);
    assert.equal(broken.kun[0][0], 'a blok üst sınırını aşıyor');

    window.TEXTS = time => original(time).map(box => box.id === 'a' ? { ...box, clipped: true } : box);
    assert.deepEqual(readingIssues(schedule), ['a: cümle TEXTS içinde eksik']);
  } finally {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.FontFace;
    rmSync(dir, { recursive: true, force: true });
  }
});
