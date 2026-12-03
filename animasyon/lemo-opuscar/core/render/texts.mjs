// Read a trusted episode's TEXTS contract at exact frame times, optionally saving lossless stills.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDemo, closeServer, takeSize } from './page.mjs';

const args = process.argv.slice(2);
const take = (flag) => {
  const i = args.indexOf(flag);
  return i < 0 ? undefined : args.splice(i, 2)[1];
};
const size = args.includes('--size') ? takeSize(args) : { w: 1080, h: 1920 };
const timesFile = take('--times');
const out = take('--out');
const render = args.includes('--kare');
if (render) args.splice(args.indexOf('--kare'), 1);

try {
  if (args.length !== 1 || !timesFile || !out) {
    throw new Error('Kullanım: node core/render/texts.mjs <dizin> --times <json> --out <dizin> [--size 1080x1920] [--kare]');
  }
  const [dir] = args;
  const times = JSON.parse(await fs.readFile(timesFile, 'utf8'));
  if (!Array.isArray(times) || !times.length || times.some(t => !Number.isFinite(t) || t < 0)) {
    throw new Error('Kare zamanları geçersiz');
  }
  const exists = async (name) => {
    try { return await fs.lstat(path.join(dir, name)); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  };
  if (await exists('.ajan-kodu')) throw new Error('Ajanlı bölümden doğrudan TEXTS okunamaz');
  if (await exists('src/sahne.js')) {
    if (!render || !(await exists('src'))?.isDirectory()) {
      throw new Error('Şablonlu bölümde TEXTS için nötr referans gerekir');
    }
    const canonical = fileURLToPath(new URL('../../../sablon/', import.meta.url));
    const expected = new Map([
      ['index.html', 'index.html'],
      ...['main.js', 'bindirme.js', 'kontrast.js', 'metin.js', 'marka.js', 'yazi.js', 'zaman.js', 'plan.mjs']
        .map(name => [`src/${name}`, `src/${name}`]),
      ['src/sahne.js', 'notr/sahne.js'], ['src/kapak.js', 'notr/kapak.js'],
    ]);
    for (const [file, source] of expected) {
      if (!(await exists(file))?.isFile() ||
          !(await fs.readFile(path.join(dir, file))).equals(await fs.readFile(path.join(canonical, source)))) {
        throw new Error(`TEXTS için beklenen nötr referans dosyası eşleşmedi: ${file}`);
      }
    }
  }

  const { page, browser } = await openDemo(dir, { ...size, gl: false, offline: true });
  try {
    await fs.mkdir(out, { recursive: true });
    const records = [];
    for (const [i, t] of times.entries()) {
      const kutular = await page.evaluate(({ t, render }) => {
        if (typeof window.TEXTS !== 'function') throw new Error('Sayfada window.TEXTS yok');
        if (render) window.render(t);
        const boxes = window.TEXTS(t);
        if (!Array.isArray(boxes)) throw new Error('window.TEXTS kutu dizisi döndürmedi');
        return boxes.map(({ id, text, x0, y0, x1, y1, pass }) => ({ id, text, x0, y0, x1, y1, pass }));
      }, { t, render });
      records.push({ t, kutular });
      if (render) await page.screenshot({ path: path.join(out, `kare_${i}.png`), type: 'png' });
    }
    await fs.writeFile(path.join(out, 'texts.json'), JSON.stringify(records));
  } finally {
    await browser.close();
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
} finally {
  closeServer();
}
