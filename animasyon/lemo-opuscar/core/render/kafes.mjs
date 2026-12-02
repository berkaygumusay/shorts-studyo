import os from 'node:os';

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

const browsers = new Set();
let deadline;

export function startCage() {
  if (deadline) return;
  try { os.setPriority(0, 15); }
  catch (error) { console.error(`[kafes] süreç önceliği düşürülemedi (${error.code || error.name})`); }
  const seconds = positiveNumber('LEMO_KAFES_SURE_SN', 900, (2 ** 31 - 1) / 1000);
  deadline = setTimeout(() => {
    console.error(`[kafes] süre aşıldı (${seconds} sn)`);
    setTimeout(() => process.exit(1), 1000);
    void Promise.allSettled([...browsers].map(browser => browser.close())).then(() => process.exit(1));
  }, seconds * 1000).unref();
}

export function endCage() {
  clearTimeout(deadline);
  deadline = undefined;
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

export async function cagePage(browser, origin, viewport) {
  browsers.add(browser);
  browser.once('disconnected', () => browsers.delete(browser));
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
  if (typeof context.routeWebSocket === 'function') {
    await context.routeWebSocket('**', ws => {
      logBlocked('websocket', new URL(ws.url()));
      return ws.close();
    });
  }
  await context.addInitScript(() => {
    navigator.sendBeacon = () => false;
    for (const name of ['WebAssembly', 'Worker', 'SharedWorker', 'SharedArrayBuffer']) {
      Object.defineProperty(globalThis, name, { value: undefined, writable: false, configurable: false });
    }
  });
  const page = await context.newPage();
  if (typeof context.routeWebSocket !== 'function') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setBlockedURLs', { urls: ['ws://*', 'wss://*'] });
  }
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
