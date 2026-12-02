// Debug probe: node tools/probe.mjs [expr] — opens the page (1080×1920) and prints a JSON expression (default: row widths, type size).
import path from 'path'; import { fileURLToPath } from 'url';
const EP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIB = process.env.LIB || path.resolve(EP, '../../../../animasyon/lemo-opuscar');
const { openDemo, closeServer } = await import(path.join(LIB, 'core/render/page.mjs'));
const { browser, page } = await openDemo(EP, { w: 1080, h: 1920, gl: false, q: process.env.Q || '' });
const expr = process.argv[2] || '({size: window.CAPSIZE, widest: window.WIDEST, cards: window.CARDS})';
console.log(JSON.stringify(await page.evaluate(expr), null, 0));
await browser.close(); closeServer();
