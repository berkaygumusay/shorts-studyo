// Read the TEXTS contract of a legacy episode at exact frame times.
import fs from 'node:fs/promises';
import path from 'node:path';
import { openDemo, closeServer, takeSize } from './page.mjs';

const args = process.argv.slice(2);
const take = (flag) => {
  const i = args.indexOf(flag);
  return i < 0 ? undefined : args.splice(i, 2)[1];
};
const size = args.includes('--size') ? takeSize(args) : { w: 1080, h: 1920 };
const timesFile = take('--times');
const out = take('--out');
try {
  if (args.length !== 1 || !timesFile || !out) {
    throw new Error('Kullanım: node core/render/texts.mjs <dizin> --times <json> --out <dizin> [--size 1080x1920]');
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
  if ((await exists('src'))?.isSymbolicLink() || await exists('src/sahne.js')) {
    throw new Error('Şablonlu bölümde katman OCR kullanılmalıdır');
  }

  const { page, browser } = await openDemo(dir, { ...size, gl: false, offline: true });
  try {
    await fs.mkdir(out, { recursive: true });
    const records = [];
    for (const t of times) {
      const kutular = await page.evaluate(t => {
        if (typeof window.TEXTS !== 'function') throw new Error('Sayfada window.TEXTS yok');
        const boxes = window.TEXTS(t);
        if (!Array.isArray(boxes)) throw new Error('window.TEXTS kutu dizisi döndürmedi');
        return boxes.map(({ id, text, x0, y0, x1, y1, pass }) => ({ id, text, x0, y0, x1, y1, pass }));
      }, t);
      records.push({ t, kutular });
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
