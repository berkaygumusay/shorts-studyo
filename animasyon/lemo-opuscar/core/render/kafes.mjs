import os from 'node:os';
import { execFile } from 'node:child_process';

export const KAFES = process.env.LEMO_KAFES === '1';

function positiveNumber(name, fallback, max, integer = false) {
  const value = Number(process.env[name]);
  return value > 0 && value <= max && (!integer || Number.isInteger(value)) ? value : fallback;
}

export function cageArgs(port) {
  const heap = positiveNumber('LEMO_KAFES_BELLEK_MB', 1024, 2 ** 31 - 1, true);
  return [
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
    '--no-first-run', '--disable-default-apps', '--disable-domain-reliability',
    // V8's JIT-less mode also hides WebAssembly when its Wasm interpreter is off (the desktop default).
    `--js-flags=--max-old-space-size=${heap} --jitless`,
    // The static server rejects proxy requests and CONNECT. This also covers browser
    // traffic that never reaches Playwright routing, such as speculative connections.
    `--proxy-server=http://127.0.0.1:${port}`,
    `--proxy-bypass-list=<-loopback>;127.0.0.1:${port}`,
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
    '--disable-quic',
  ];
}

const chromeGroups = new Set();
const cleanupSignals = ['SIGTERM', 'SIGINT', 'SIGHUP'];
let deadline;
let rssTimer;
let sampling = false;
let cleanupRegistered = false;

function killChromeGroup(pgid) {
  try { process.kill(-pgid, 'SIGKILL'); }
  catch (error) {
    if (error.code !== 'ESRCH') console.error(`[kafes] Chrome grubu kapatılamadı (${error.code || error.name})`);
  }
}

function killChromeGroups() {
  for (const pgid of chromeGroups) killChromeGroup(pgid);
}

function exitOnSignal(signal) {
  process.exit(128 + os.constants.signals[signal]);
}

function registerChromeCleanup() {
  if (cleanupRegistered) return;
  cleanupRegistered = true;
  process.prependOnceListener('exit', killChromeGroups);
  for (const signal of cleanupSignals) process.prependOnceListener(signal, exitOnSignal);
}

function releaseChromeCleanup() {
  if (deadline || chromeGroups.size || !cleanupRegistered) return;
  cleanupRegistered = false;
  process.off('exit', killChromeGroups);
  for (const signal of cleanupSignals) process.off(signal, exitOnSignal);
}

function sampleChromeRss(limit) {
  if (sampling) return;
  sampling = true;
  // Playwright launches Chromium in a dedicated POSIX process group (PGID = browser PID).
  execFile('/bin/ps', ['-axo', 'pgid=,rss='], { timeout: 2000 }, (error, stdout) => {
    sampling = false;
    if (chromeGroups.size === 0) return;
    if (error) {
      console.error(`[kafes] Chrome RSS ölçülemedi (${error.code || error.name})`);
      process.exit(1);
    }
    let rss = 0;
    for (const line of stdout.split('\n')) {
      const row = /^\s*(\d+)\s+(\d+)\s*$/.exec(line);
      if (row && chromeGroups.has(Number(row[1]))) rss += Number(row[2]);
    }
    if (rss > limit * 1024) {
      console.error(`[kafes] bellek sınırı (${Math.ceil(rss / 1024)} MiB > ${limit} MiB)`);
      process.exit(1);
    }
  });
}

export async function trackCageBrowser(browser) {
  const cdp = await browser.newBrowserCDPSession();
  try {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
    const pid = processInfo.find(info => info.type === 'browser')?.id;
    if (!Number.isSafeInteger(pid) || pid <= 1 || pid === process.pid || !browser.isConnected()) {
      throw new Error('[kafes] Chrome süreç grubu belirlenemedi');
    }
    registerChromeCleanup();
    chromeGroups.add(pid);
    browser.once('disconnected', () => {
      chromeGroups.delete(pid);
      killChromeGroup(pid);
      if (chromeGroups.size === 0) {
        clearInterval(rssTimer);
        rssTimer = undefined;
      }
      releaseChromeCleanup();
    });
    if (!rssTimer) {
      const limit = positiveNumber('LEMO_KAFES_RSS_MB', 3072, Number.MAX_SAFE_INTEGER / 1024);
      rssTimer = setInterval(sampleChromeRss, 2000, limit).unref();
    }
  } finally {
    await cdp.detach();
  }
}

export function startCage() {
  registerChromeCleanup();
  if (deadline) return;
  try { os.setPriority(0, 15); }
  catch (error) { console.error(`[kafes] süreç önceliği düşürülemedi (${error.code || error.name})`); }
  const seconds = positiveNumber('LEMO_KAFES_SURE_SN', 900, (2 ** 31 - 1) / 1000);
  deadline = setTimeout(() => {
    console.error(`[kafes] süre aşıldı (${seconds} sn)`);
    process.exit(1);
  }, seconds * 1000).unref();
}

export function endCage() {
  clearTimeout(deadline);
  deadline = undefined;
  releaseChromeCleanup();
}

export function cageLogUrl(url) {
  return url.protocol !== 'file:' && url.host ? `${url.protocol}//${url.host}` : url.protocol;
}

function logBlocked(type, url) {
  console.error(`[kafes] engellendi: ${type} ${cageLogUrl(url)}`);
}

export function logBlockedLocalResource(message) {
  const prefix = 'Not allowed to load local resource: ';
  if (!message.startsWith(prefix)) return false;
  let url;
  try { url = new URL(message.slice(prefix.length)); } catch { return false; }
  if (url.protocol !== 'file:') return false;
  logBlocked('resource', url);
  return true;
}

// Serialized by Playwright. Keep the setter's stack inspection independent of page globals.
function protectPage({ origin, slots }) {
  const { defineProperty, freeze, preventExtensions } = Object;
  const warn = console.warn.bind(console);
  const { captureStackTrace } = Error;
  const errorToString = Error.prototype.toString;
  const apply = Reflect.apply;
  const PageURL = URL;
  const decode = decodeURIComponent;
  let slotTrace;

  function lock(object, name, value = object[name]) {
    defineProperty(object, name, { value, writable: false, configurable: false });
  }
  function trustedFrames(frames) {
    if (!frames.length) return false;
    for (let i = 0; i < frames.length; i++) {
      const frame = frames[i];
      const file = frame.getFileName();
      if (frame.isEval() || typeof file !== 'string' || !file) return false;
      const url = new PageURL(file);
      if (i === 0 && (url.protocol !== 'http:' || url.origin !== origin)) return false;
      if (url.origin !== origin) continue;
      const path = new PageURL(url.origin + decode(url.pathname)).pathname.toLowerCase();
      if (path === '/@film/src/sahne.js' || path === '/@film/src/kapak.js') return false;
    }
    return true;
  }

  lock(Error, 'prepareStackTrace', (error, frames) => {
    if (error === slotTrace) return trustedFrames(frames);
    // Ordinary errors retain a readable stack without exposing the CallSite objects.
    return [apply(errorToString, error, []), ...frames.map(frame => `    at ${frame}`)].join('\n');
  });
  lock(Error, 'captureStackTrace', captureStackTrace);
  lock(Error, 'stackTraceLimit', Infinity);
  for (const name of ['then', 'toString', 'stack']) lock(Error.prototype, name);
  for (const name of ['name', 'message']) {
    defineProperty(Error.prototype, name, { writable: true, configurable: false });
  }
  preventExtensions(Error.prototype);

  function fromTrustedPage(setter) {
    const trace = { __proto__: null };
    slotTrace = trace;
    try {
      captureStackTrace(trace, setter);
      return trace.stack === true;
    } catch {
      return false;
    } finally {
      slotTrace = undefined;
    }
  }

  let ready = false;
  for (const name of slots) {
    let current;
    defineProperty(globalThis, name, {
      configurable: false, enumerable: true,
      get: () => current,
      set: function setSlot(value) {
        if (ready || !fromTrustedPage(setSlot)) {
          warn(`[kafes] korunan yuva: ${name}`);
          return;
        }
        current = value;
        if (name === 'READY' && value === true) ready = true;
      },
    });
  }

  for (const constructor of [globalThis.HTMLCanvasElement, globalThis.OffscreenCanvas]) {
    if (!constructor) continue;
    const prototype = constructor.prototype;
    const getContext = prototype.getContext;
    lock(prototype, 'getContext', freeze(function getProtectedContext(...args) {
      const context = apply(getContext, this, args);
      preventExtensions(this);
      if (context !== null) preventExtensions(context);
      return context;
    }));
  }
  for (const name of [
    'Object', 'Function', 'Array', 'String', 'Number', 'Boolean', 'Symbol',
    'Map', 'Set', 'WeakMap', 'WeakSet', 'Promise', 'JSON', 'Math', 'Reflect', 'Proxy',
    'RegExp', 'Date', 'Error', 'Response', 'Request', 'Headers', 'URL', 'TextEncoder', 'TextDecoder',
    'CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D', 'HTMLCanvasElement',
    'OffscreenCanvas', 'Path2D', 'CanvasGradient', 'CanvasPattern', 'ImageData', 'FontFace', 'FontFaceSet',
  ]) {
    const builtin = globalThis[name];
    if (!builtin) continue;
    if (name !== 'Error' && builtin.prototype) freeze(builtin.prototype);
    lock(globalThis, name, freeze(builtin));
  }
  if (globalThis.document?.fonts) lock(document, 'fonts', freeze(document.fonts));
  if (globalThis.structuredClone) lock(globalThis, 'structuredClone', freeze(structuredClone));
  if (globalThis.requestAnimationFrame) lock(globalThis, 'requestAnimationFrame', freeze(requestAnimationFrame));
  if (globalThis.performance) {
    const clock = performance;
    lock(clock, 'now', freeze(clock.now));
    lock(globalThis, 'performance', clock);
  }

  navigator.sendBeacon = () => false;
  for (const name of ['WebAssembly', 'Worker', 'SharedWorker', 'SharedArrayBuffer']) {
    defineProperty(globalThis, name, { value: undefined, writable: false, configurable: false });
  }
}

export async function cagePage(browser, origin, viewport, { scene = false } = {}) {
  const context = await browser.newContext({ ...viewport, serviceWorkers: 'block', acceptDownloads: false });
  let firstPage;
  context.on('page', page => {
    if (!firstPage) firstPage = page;
    else void page.close().catch(() => {});
  });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === origin || url.protocol === 'data:' || url.protocol === 'blob:') {
      await route.continue();
      return;
    }
    logBlocked(request.resourceType(), url);
    // A popup's initial navigation and worker requests may have no Playwright frame.
    let frame;
    if (request.isNavigationRequest()) {
      try { frame = request.frame(); } catch {}
    }
    await route.abort('blockedbyclient');
    if (frame && frame === firstPage?.mainFrame()) process.exit(1);
  });
  const slots = scene ? ['render', 'READY'] : ['TEXTS', 'render', 'DUR', 'READY', 'EV'];
  await context.addInitScript(protectPage, { origin, slots });
  const page = await context.newPage();
  // WebSocket is blocked natively (CDP + the page CSP connect-src 'self'), not with context.routeWebSocket: Playwright's
  // routeWebSocket swaps the page's WebSocket class for a JS mock whose close() sometimes never reaches the page, leaving the
  // socket CONNECTING forever (the scene and the cage test hung until the outer timer). Native blocking always fires error + close.
  const cdp = await context.newCDPSession(page);
  cdp.on('Network.webSocketCreated', ({ url }) => {
    try { logBlocked('websocket', new URL(url)); } catch { logBlocked('websocket', new URL('ws://geçersiz')); }
  });
  await cdp.send('Network.enable');
  await cdp.send('Network.setBlockedURLs', { urls: ['ws://*', 'wss://*'] });
  page.on('popup', popup => void popup.close().catch(() => {}));
  page.on('download', download => void download.cancel().catch(() => {}));
  page.on('framenavigated', frame => {
    if (frame !== page.mainFrame()) return;
    const url = new URL(frame.url());
    if (url.protocol === 'http:' && url.origin === origin) return;
    logBlocked('document', url);
    process.exit(1);
  });
  return page;
}
