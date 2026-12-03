// Kullanım: node textcheck.mjs <EP> [--step 0.1] [--bindirme <dizin>] [--ocr-cikti <dizin>] — metin kutularını ve çakışmaları denetler.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const LIB = process.env.LIB || fileURLToPath(new URL('../lemo-opuscar', import.meta.url));

export function loadProfile(ep) {
  let meta;
  try {
    meta = read(path.join(ep, 'bolum.json'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    console.error('UYARI: bolum.json yok, shorts-reels varsayıldı');
    meta = { profil: 'animasyon/profiller/shorts-reels.json' };
  }
  const selected = fs.realpathSync(path.resolve(root, meta.profil));
  const relative = path.relative(root, selected);
  if (path.isAbsolute(meta.profil) || relative === '..' || relative.startsWith(`..${path.sep}`)) {
    throw new Error('profil yolu depo köküne göre olmalı');
  }
  return read(selected);
}

export function checkBoxes(boxes, config) {
  const { metin: bounds, kare: { w: width, h: height } } = config;
  const contains = (box, limits) => box.x0 >= limits.x0 && box.y0 >= limits.y0 &&
    box.x1 <= limits.x1 && box.y1 <= limits.y1 && box.x0 <= box.x1 && box.y0 <= box.y1;
  const safe = [], frame = [], over = [];
  const pad = 4;
  let area = 0;
  for (const [index, box] of boxes.entries()) {
    if (!box.pass && !contains(box, bounds)) safe.push(box.id);
    if (box.id === 'prog' && !contains(box, { x0: 0, y0: 0, x1: width, y1: height })) frame.push(box.id);
    area += Math.max(0, box.x1 - box.x0) * Math.max(0, box.y1 - box.y0);
    for (let otherIndex = index + 1; otherIndex < boxes.length; otherIndex++) {
      const other = boxes[otherIndex];
      if (box.x0 < other.x1 - pad && other.x0 < box.x1 - pad &&
          box.y0 < other.y1 - pad && other.y0 < box.y1 - pad) over.push([box.id, other.id]);
    }
  }
  return { safe, frame, over, area: area / (width * height) };
}

export function ocrKareleri(schedule, fps) {
  const last = Math.round(schedule.dur * fps) - 1;
  const frames = schedule.lines.map(({ t0, t1 }) =>
    Math.min(last, Math.ceil(t1 * fps - 1e-8) - 1, Math.round((t0 + t1) * fps / 2)));
  return [...new Set([...frames, Math.min(last, Math.ceil((schedule.fade.t1 + 0.5) * fps))])].sort((a, b) => a - b);
}

async function ocrOrnekleriniYaz(page, schedule, { w, h, fps }, out) {
  const dir = path.join(out, 'bindirme-ocr');
  fs.mkdirSync(dir);
  const ornekler = [];
  for (const kare of ocrKareleri(schedule, fps)) {
    const kutular = await page.evaluate(t => {
      window.render(t);
      return window.TEXTS(t);
    }, kare / fps);
    await page.screenshot({ path: path.join(dir, `kare-${kare}.png`), type: 'png', omitBackground: true });
    ornekler.push({ kare, kutular });
  }
  fs.writeFileSync(path.join(out, 'bindirme-texts.json'), JSON.stringify({ w, h, fps, ornekler }));
}

async function main(args) {
  let options;
  try {
    options = parseArgs({ args, allowPositionals: true, options: {
      help: { type: 'boolean', short: 'h' }, step: { type: 'string', default: '0.1' },
      bindirme: { type: 'string' }, 'ocr-cikti': { type: 'string' },
    } });
  } catch (error) {
    console.error(error.message);
  }
  const step = Number(options?.values.step);
  if (!options || options.values.help || options.positionals.length !== 1 || !Number.isFinite(step) || step <= 0) {
    console.error('Kullanım: node textcheck.mjs <EP> [--step 0.1] [--bindirme <dizin>] [--ocr-cikti <dizin>]');
    return 2;
  }
  const dir = path.resolve(options.positionals[0]);
  let engine;
  try {
    engine = await import(pathToFileURL(path.resolve(LIB, 'core/render/page.mjs')).href);
  } catch (error) {
    console.error(`textcheck çalışmadı: ${error.message}`);
    return 2;
  }
  let browser, temp;
  try {
    const config = loadProfile(dir);
    const { w, h } = config.kare;
    let overlay = options.values.bindirme;
    if (!overlay) {
      temp = fs.mkdtempSync(path.join(tmpdir(), 'bid-textcheck-'));
      overlay = path.join(temp, 'bindirme');
      execFileSync(path.join(LIB, '.venv/bin/python'), ['-B', fileURLToPath(new URL('bindirme_kur.py', import.meta.url)),
        dir, overlay], { stdio: 'inherit' });
    }
    const demo = await engine.openDemo(path.join(overlay, 'bindirme.html'), { w, h, gl: false });
    browser = demo.browser;
    const samples = await demo.page.evaluate((interval) => {
      const duration = window.DUR;
      if (typeof window.TEXTS !== 'function' || typeof window.render !== 'function' ||
          !Number.isFinite(duration) || duration <= 0) return null;
      if (duration / interval > 100000) throw new Error('--step bu süre için fazla küçük');
      const result = [];
      for (let index = 0; index <= Math.ceil(duration / interval); index++) {
        const time = Math.min(duration, index * interval);
        window.render(time);
        result.push({ time, boxes: (window.TEXTS(time) || []).map(({ id, x0, x1, y0, y1, pass }) =>
          ({ id, x0, x1, y0, y1, pass })) });
      }
      return result;
    }, step);
    if (!samples) {
      console.error('window.TEXTS, window.render ya da geçerli window.DUR yok');
      return 2;
    }
    const safe = new Set(), frame = new Set(), over = new Set();
    let areaSum = 0, areaMax = 0;
    for (const { time, boxes } of samples) {
      const report = checkBoxes(boxes, config);
      const stamp = +time.toFixed(2);
      areaSum += report.area;
      areaMax = Math.max(areaMax, report.area);
      for (const [kind, ids, seen] of [['SAFE', report.safe, safe], ['FRAME', report.frame, frame]]) {
        for (const id of ids) {
          if (seen.has(id)) continue;
          seen.add(id);
          const { x0, y0, x1, y1 } = boxes.find((box) => box.id === id);
          console.log(`${kind}  ${id} t=${stamp} kutu=${[x0, y0, x1, y1].map(Math.round)}`);
        }
      }
      for (const pair of report.over) {
        const label = pair.join(' × ');
        if (over.has(label)) continue;
        over.add(label);
        console.log(`OVER  ${label} t=${stamp}`);
      }
    }
    console.log(`metin alanı: ortalama %${(100 * areaSum / samples.length).toFixed(1)} · en yüksek %${(100 * areaMax).toFixed(1)} (kare alanına oran)`);
    console.log(`güvenli alan ihlali: ${safe.size} · çakışma: ${over.size} · kare dışı rozet: ${frame.size}`);
    if (safe.size || over.size || frame.size) return 1;
    if (options.values['ocr-cikti']) {
      try {
        await ocrOrnekleriniYaz(demo.page, read(path.join(overlay, 'script/lines.json')),
          config.kare, options.values['ocr-cikti']);
      } catch (error) {
        console.error(`bindirme OCR örnekleri alınamadı: ${error.message}`);
      }
    }
    return 0;
  } finally {
    try {
      await browser?.close();
    } finally {
      engine.closeServer();
      if (temp) fs.rmSync(temp, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] && fs.existsSync(process.argv[1]) &&
    pathToFileURL(fs.realpathSync(process.argv[1])).href === import.meta.url) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(`textcheck: ${error.message}`);
    process.exitCode = 1;
  }
}
