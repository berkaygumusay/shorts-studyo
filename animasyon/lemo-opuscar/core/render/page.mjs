// Open a demo page (the repo root is the static server root; film projects outside the library are mounted under /@film/) and wait for window.READY
// Fail loudly: a JS error in the page, or a failed load of a script (<script>, module import; resourceType script) or of the page itself (document), exits immediately (non-zero).
// Other types (fetch / xhr / images / fonts…) only print a one-line warning on 404: many demos fetch an optional voices/dur.json and use defaults when it's missing
import { chromium } from 'playwright-core';
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { serve, pageURL } from './serve.mjs';
import { createRequire } from 'module';
import { EXE, ARGS, warnIfSoftwareGL, WATCH_GL_LOST, GL_LOST_HELP, glLost } from './browser.mjs';
import { KAFES, cageArgs, cagePage, startCage, endCage, trackCageBrowser, cageLogUrl, logBlockedLocalResource } from './kafes.mjs';
export { GL_LOST_HELP, glLost };
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// One promise, not the awaited value: parallel workers (video.mjs without a probe page) must share one server, or the extra one stays open.
let srv = null;
export function server() { srv ??= serve(ROOT); return srv; }
const episodeServers = new Map();
function episodeServer(dir, caged) {
  const episode = path.resolve(dir);
  const key = `${caged}:${episode}`;
  if (!episodeServers.has(key)) {
    episodeServers.set(key, caged ? serve(ROOT, 0, episode, true) : serve(episode, 0, episode, false));
  }
  return episodeServers.get(key);
}
// Every entry script calls this before creating any output directory.
export function requireDemo(target) {
  if (!target || target.startsWith('--')) {
    console.error('usage: <demo> is a folder with index.html or a path to an HTML entry');
    process.exit(2);
  }
  const named = target.endsWith('.html');
  const dir = named ? path.dirname(target) : target;
  const entry = named ? path.basename(target) : 'index.html';
  if (!fs.statSync(path.join(dir, entry), { throwIfNoEntry: false })?.isFile()) {
    console.error(`no ${entry} in "${dir}": the demo folder is wrong or the page isn't there yet`);
    process.exit(2);
  }
  return { dir, entry };
}
// --size WxH (default 1920x1080): removes the pair from args and returns { w, h }. Width and height must be even (an H.264 yuv420p requirement), 16–8192
export function takeSize(args) {
  const i = args.indexOf('--size'); if (i < 0) return { w: 1920, h: 1080 };
  const v = args.splice(i, 2)[1] || '', m = /^(\d+)x(\d+)$/.exec(v), w = m && +m[1], h = m && +m[2];
  if (!m || [w, h].some(n => n < 16 || n > 8192 || n % 2)) { console.error(`bad --size "${v}": use WxH with even numbers from 16 to 8192, e.g. 1080x1920`); process.exit(2); }
  return { w, h };
}
const warned = new Set();   // each optional file warns only once per process (video.mjs opens several pages)
const FATAL = new Set(['script', 'document']);   // things the page must have; module imports also have type script
// gl: check for a lost WebGL context before handing the page over (the tools that only read the page, readcheck and events, pass false)
export async function openDemo(target, { w = 1920, h = 1080, q = '', warnings = false, gl = true, offline = false } = {}) {
  const { dir, entry } = requireDemo(target);
  const scene = entry === 'sahne.html' || entry === 'kapak-sahne.html';
  const overlay = entry === 'bindirme.html' || entry === 'bindirme-kapak.html';
  const marked = fs.lstatSync(path.join(dir, '.ajan-kodu'), { throwIfNoEntry: false }) !== undefined;
  if (overlay && (marked || ['src/sahne.js', 'src/kapak.js'].some(file =>
    fs.lstatSync(path.join(dir, file), { throwIfNoEntry: false })))) {
    throw new Error('Bindirme sayfası için bindirme_kur ile hazırlanmış dizin gerekir');
  }
  if (marked) console.error('[kafes] .ajan-kodu: kafes zorunlu');
  const caged = !overlay && (KAFES || marked);
  if (caged) startCage();
  const { port } = await (caged || overlay ? episodeServer(dir, caged) : server());
  let browser;
  try {
    browser = await chromium.launch(caged
      ? { executablePath: EXE, args: [...ARGS.filter(a => !/^--(use-angle=|enable-gpu$|ignore-gpu-blocklist$)/.test(a)), '--disable-gpu', ...cageArgs(port)], chromiumSandbox: true }
      : { executablePath: EXE, args: ARGS });
  }
  catch (e) {   // playwright's own advice (npx playwright install) fetches the browser of another playwright version
    if (!EXE && /Executable doesn't exist|playwright install/i.test(String(e.message))) {
      const v = createRequire(import.meta.url)('playwright-core/package.json').version;
      console.error(`the headless browser for playwright-core ${v} is not installed. From the library root run\n` +
        `  sh plugin/skills/lemo-opuscar/scripts/setup.sh deps\n  (or: node node_modules/playwright-core/cli.js install chromium-headless-shell; not npx playwright install,\n` +
        `  which installs the browser of another playwright version). Or point PLAYWRIGHT_CHROME at a chrome-headless-shell.`);
      process.exit(1);
    }
    throw e;
  }
  const viewport = { viewport: { width: w, height: h }, deviceScaleFactor: 1 };
  const origin = `http://127.0.0.1:${port}`;
  if (caged) {
    try { await trackCageBrowser(browser); }
    catch (error) {
      console.error(`[kafes] Chrome süreç izlemesi başlatılamadı (${error.code || error.name})`);
      process.exit(1);
    }
  }
  const page = await (caged ? cagePage(browser, origin, viewport, { scene }) : browser.newPage(viewport));
  if ((offline || overlay) && !caged) {
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === origin || ['data:', 'blob:'].includes(url.protocol)
        ? route.continue()
        : route.abort();
    });
  }
  await page.addInitScript(WATCH_GL_LOST);
  const log = [];   // recent errors, printed together if READY is slow to arrive
  const note = s => { log.push(s); if (log.length > 8) log.shift(); console.error(s); };
  page.on('console', m => {
    const t = m.text();
    if (caged) {
      if (m.type() === 'warning' && t.startsWith('[kafes] korunan yuva: ')) {
        note(t);
        process.exit(1);
      }
      if (logBlockedLocalResource(t)) return;
      if (m.type() === 'error' && /Content Security Policy/i.test(t)) {
        note('[kafes] CSP isteği engelledi');
        return;
      }
    }
    if (m.type() === 'error' && /^Failed to load resource/.test(t)) return;   // printed with its URL by the response event below
    if (m.type() === 'error' || (warnings && m.type() === 'warning') || /too many active webgl contexts/i.test(t)) note('[page] ' + t.slice(0, 300));
  });
  const fontsMissing = [];   // a page that loads its faces itself (document.fonts.load, new FontFace) rejects with a bare "network error"
  page.on('pageerror', e => {   // stop on an error during rendering, so no broken film is produced
    console.error('[pageerror]', e.message);
    if (fontsMissing.length && /network error/i.test(e.message)) console.error(`  that is the missing font file${fontsMissing.length > 1 ? 's' : ''} above (${fontsMissing.join(', ')})`);
    process.exit(1);
  });
  page.on('response', r => {
    const status = r.status();
    if (status < 400) return;
    const u = r.url(), url = new URL(u), p = url.pathname, type = r.request().resourceType();
    if (p === '/favicon.ico') return;
    const fatal = FATAL.has(type);
    if (!fatal) {
      if (warned.has(u)) return;
      warned.add(u);
    }
    if (caged && (url.origin !== origin || status === 403)) {
      note(`[page] ${status} ${cageLogUrl(url)}`);
      if (fatal) process.exit(1);
      return;
    }
    if (fatal) {
      note(`[page] ${status} ${u}`);
      console.error(`the page needs ${p} (a ${type}) but the server answered ${status}. Check the path: pages use absolute URLs like /core/lib.js (see core/README.md)`); process.exit(1);
    }
    if (type === 'font') {   // the text would come out in another face: say which file, and where fonts come from
      fontsMissing.push(p);
      let shown = p; try { shown = decodeURIComponent(p); } catch {}   // a bare % in a file name
      note(`[page] font file missing: ${shown} (${status}). Fonts are not kept in git: a library demo's build.sh fetches them ` +
        `(its CREDITS names each face); in your own page, put the file there or correct the @font-face url`);
    } else note(`[page] optional file missing: ${u} (${status}, requested by ${type === 'fetch' || type === 'xhr' ? 'fetch/xhr' : type}; fine if the page has a fallback)`);
  });
  page.on('requestfailed', r => {
    const error = r.failure()?.errorText, u = r.url();
    if (caged && error === 'net::ERR_BLOCKED_BY_CLIENT') return;   // the cage already logs the blocked request
    if (/favicon/.test(u) || error === 'net::ERR_ABORTED') return;
    const url = caged ? new URL(u) : null;
    note(`[page] request failed ${url && url.origin !== origin ? cageLogUrl(url) : u} (${error})`);
  });
  await page.goto(pageURL(overlay ? path.resolve(dir) : ROOT, port, dir, caged, encodeURIComponent(entry)) + (q ? '?' + q : ''));
  const hint = setTimeout(() => {
    console.error(`still waiting for window.READY after 20 s. The page has to set window.READY = true once fonts and images are loaded.\n` +
      (log.length ? '  problems seen so far:\n    ' + log.join('\n    ') + '\n' : '  no console errors so far: is the <script> closed, does it reach the line that sets window.READY?\n') +
      `  debug: node core/render/still.mjs ${dir} 0, or open the page in a normal browser (the tools serve the library root on 127.0.0.1)`);
  }, 20000);
  const t0 = Date.now();
  try { await page.waitForFunction(() => window.READY === true, null, { timeout: 180000 }); }
  catch (e) { console.error(`window.READY never became true (waited ${((Date.now() - t0) / 1000).toFixed(0)} s, limit 180 s): ${e.message.split('\n')[0]}`); process.exit(1); }
  finally { clearTimeout(hint); }
  const lost = gl && await glLost(page);   // a blank film is worse than a failed render
  if (lost) {
    console.error(`the WebGL context (${lost}) was lost before the first frame: ${GL_LOST_HELP}`);
    process.exit(1);
  }
  await warnIfSoftwareGL(page);
  return { browser, page };
}
export function closeServer() {
  if (srv) void srv.then(({ server }) => server.close(), () => {});
  srv = null;
  endCage();
  for (const pending of episodeServers.values()) void pending.then(({ server }) => server.close(), () => {});
  episodeServers.clear();
}
