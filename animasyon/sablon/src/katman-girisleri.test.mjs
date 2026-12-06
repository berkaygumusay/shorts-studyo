import assert from 'node:assert/strict';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const profile = { dil: 'en', kare: { w: 1080, h: 1920 }, metin: { x0: 60, x1: 940, y0: 250, y1: 1480 } };
const channel = { profil: profile, program_adi: 'Test Program', kapanis_kunyesi: 'Test Channel',
  logo_svg: '<svg/>', marka_paleti: { zemin: '#2b0130', krem: '#fef6d4' } };
const schedule = { dur: 5, fade: { t0: 2, t1: 3 }, lines: [
  { id: 'hook', text: 'Test narration', t0: 0.1, t1: 2, facts: ['test'] },
] };
const style = { id: 'test', palet: { zemin: '#182338', murekkep: '#f5ecdd', vurgu: '#ffbd59' } };

const cleanState = { globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none',
  fillStyle: '#000000', font: '10px sans-serif', transform: [1, 0, 0, 1, 0, 0], clipped: false };

class Context {
  constructor(canvas) {
    this.canvas = canvas;
    this.resetCount = 0;
    this.paint = [];
    this.stack = [];
    Object.assign(this, cleanState);
  }

  reset() {
    this.resetCount++;
    Object.assign(this, cleanState);
    this.stack.length = 0;
    this.paint.length = 0;
  }

  setTransform(...args) { this.transform = args; }
  clearRect() { this.paint.length = 0; }
  clip() { this.clipped = true; }
  state() { return Object.fromEntries(Object.keys(cleanState).map(key => [key, this[key]])); }
  save() { this.stack.push(this.state()); }
  restore() { Object.assign(this, this.stack.pop()); }
  fillRect(...args) { this.paint.push(['rect', this.state(), ...args]); }
  fillText(...args) { this.paint.push(['text', this.state(), ...args]); }
  beginPath() {}
  moveTo() {}
  lineTo() {}
  arc() {}
  roundRect() {}
  fill() { this.paint.push(['path', this.state()]); }
  stroke() { this.paint.push(['stroke', this.state()]); }
  drawImage(image, ...args) { this.paint.push([image instanceof Canvas ? 'scene' : 'logo', this.state(), ...args]); }
  measureText(text) {
    const size = Number(this.font.match(/([\d.]+)px/)[1]);
    const half = text.length * size * 0.2;
    return { width: 2 * half, actualBoundingBoxLeft: half, actualBoundingBoxRight: half,
      actualBoundingBoxAscent: size * 0.7, actualBoundingBoxDescent: size * 0.3 };
  }
}

class Canvas {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.context = new Context(this);
  }

  set width(value) {
    this.pixelWidth = value;
    this.context?.reset();
  }

  get width() { return this.pixelWidth; }
  getContext() { return this.context; }
}

async function loadPage(t, entry, { drawScene, drawCover, style: selected = style } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'sablon-katman-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await cp(fileURLToPath(new URL('.', import.meta.url)), dir, { recursive: true });
  for (const [module, draw] of [['sahne', 'drawScene'], ['kapak', 'drawCover']]) {
    await writeFile(join(dir, `${module}.js`), `
      if (!window.${draw}) throw new Error('Ajan modülü yüklenmemeliydi: ${module}');
      export const DEFAULT_PALETTE = { zemin: '#182338', murekkep: '#f5ecdd', vurgu: '#ffbd59' };
      export function ${draw}(...args) { window.${draw}(...args); }
    `);
  }

  const canvas = new Canvas();
  const window = { drawScene, drawCover };
  const globals = {
    window,
    location: { get search() { throw new Error('Kip ve stil sorgudan okunmamalı'); } },
    document: { querySelector: () => canvas, documentElement: {}, fonts: { load() {}, ready: Promise.resolve() } },
    OffscreenCanvas: Canvas,
    Image: class {
      naturalWidth = 8;
      naturalHeight = 8;
      async decode() {}
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const files = {
    'script/lines.json': schedule, 'script/kanal.json': channel,
    'script/narration.json': { baslik: 'Test Cover' },
    ...(selected ? { 'stil/secim.json': selected } : {}),
  };
  const requests = [];
  t.mock.method(globalThis, 'fetch', async file => {
    requests.push(file);
    return file in files ? Response.json(files[file]) : new Response(null, { status: 404 });
  });
  await import(pathToFileURL(join(dir, entry)));
  return { canvas, window, requests };
}

test('sahne girdileri dondurulur ve TEXTS, DUR veya bindirme verisi açılmaz', async t => {
  const captures = [];
  const { canvas, window, requests } = await loadPage(t, 'sahne-ana.js', { drawScene(g, inputs) {
    captures.push({ g, ...inputs });
    const { frame, profile, palette, style } = inputs;
    assert.deepEqual(Object.keys(frame), ['t', 'sceneIndex', 'fade']);
    for (const write of [
      () => { frame.fade = 1; },
      () => { profile.metin.y1 = 0; },
      () => { palette.murekkep = '#0b1019'; },
      () => { style.palet.vurgu = '#0b1019'; },
    ]) assert.throws(write, TypeError);
    assert.equal(g.paint.length, 0);
    g.fillRect(0, 0, 1, 1);
  } });
  assert.equal(window.READY, true);
  assert.equal('TEXTS' in window, false);
  assert.equal('DUR' in window, false);
  window.render(0.5);
  assert.notStrictEqual(captures[0].frame, captures[1].frame);
  assert.notStrictEqual(captures[1].g.canvas, canvas);
  assert.equal(canvas.context.paint[0][0], 'scene');
  window.render(3);
  window.render(4.5);
  assert.equal(captures.length, 2);
  assert.deepEqual(requests.sort(), ['script/kanal.json', 'script/lines.json', 'stil/secim.json']);
});

test('kapak sahnesi başlıksız, dondurulmuş ayarlarla yalnız drawCover çağırır', async t => {
  let cover;
  const { window, requests } = await loadPage(t, 'kapak-sahne-ana.js', { drawCover(...args) { cover = args; } });
  assert.equal(window.READY, true);
  assert.equal('TEXTS' in window, false);
  assert.equal('DUR' in window, false);
  assert.equal(cover.length, 2);
  assert.deepEqual(cover[1], { profile, palette: style.palet, style });
  assert.ok(Object.isFrozen(cover[1]) && Object.isFrozen(cover[1].profile.metin));
  assert.deepEqual(requests, ['script/kanal.json', 'stil/secim.json']);
});

test('video bindirmesi ajan modülleri olmadan rozet, anlatım, sönme ve künyeyi çizer', async t => {
  const { canvas, window } = await loadPage(t, 'bindirme-video.js', { style: null });
  assert.equal(window.READY, true);
  assert.equal(window.DUR, 5);
  const opening = window.TEXTS(0);
  assert.strictEqual(window.TEXTS(0), opening);
  assert.deepEqual(opening.map(({ id }) => id), ['prog']);
  for (const [time, ids] of [[0.5, ['narration-hook', 'yorum', 'prog']], [2.5, []],
    [3.5, ['kunye-isaret', 'kunye', 'kunye-program']]]) {
    assert.deepEqual(window.TEXTS(time).map(({ id }) => id), ids);
    const paint = canvas.context.paint;
    assert.ok(paint.every(([kind]) => kind !== 'scene'));
    if (time === 0.5) assert.equal(paint.find(([, , text]) => text === 'Test narration')[1].fillStyle, '#f5ecdd');
    if (time === 0.5) assert.equal(window.TEXTS(time).find(({ id }) => id === 'yorum').text, 'Comment your answer');
    if (time > 3) assert.deepEqual(paint[0].slice(2), [0, 0, 1080, 1920]);
    if (time > 3) assert.equal(paint[0][1].globalAlpha, 1);
  }
});

test('kapak bindirmesi yalnız güvenilir başlık panelini çizer', async t => {
  const { canvas, window } = await loadPage(t, 'bindirme-kapak.js');
  assert.equal(window.READY, true);
  assert.deepEqual(window.TEXTS(0).map(({ id, text }) => [id, text]), [['cover-title', 'Test Cover']]);
  assert.deepEqual(canvas.context.paint.map(([kind]) => kind), ['rect', 'text']);
});
