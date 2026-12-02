import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { cageArgs, cagePage } from './kafes.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const template = path.resolve(root, '../sablon');
const env = { ...process.env };
delete env.LEMO_KAFES;
delete env.LEMO_ANGLE;
delete env.PLAYWRIGHT_CHROME;
const serveModule = new URL('./serve.mjs', import.meta.url).href;
const pageModule = new URL('./page.mjs', import.meta.url).href;

function run(source, args = [], vars = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', source, ...args], {
      cwd: here, env: { ...env, ...vars }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '', stderr = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 25_000);
    child.stdout.setEncoding('utf8').on('data', data => { stdout += data; });
    child.stderr.setEncoding('utf8').on('data', data => { stderr += data; });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, stdout, stderr });
    });
  });
}

async function episode(t, script = '') {
  const dir = await mkdtemp(path.join(tmpdir(), 'lemo-kafes-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await cp(template, dir, { recursive: true });
  if (script) {
    // Reuse the real episode layout and entry module path with a minimal READY contract.
    await writeFile(path.join(dir, 'src/main.js'), "import './sahne.js';");
    await writeFile(path.join(dir, 'src/sahne.js'), script);
  }
  return dir;
}

async function local(t, request) {
  const server = http.createServer(request);
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  } catch (error) {
    if (error.code !== 'EPERM' && error.code !== 'EACCES') throw error;
    t.skip(`127.0.0.1 dinleme izni yok (${error.code})`);
    return;
  }
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

async function browserEnv(t) {
  const executable = process.env.PLAYWRIGHT_CHROME;
  try {
    await import('playwright-core');
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    t.skip('playwright-core kurulu değil');
    return;
  }
  return executable ? { PLAYWRIGHT_CHROME: executable } : {};
}

function chromiumMissing(t, result) {
  if (!/the headless browser for playwright-core .+ is not installed|Failed to launch chromium because executable doesn't exist/i.test(result.stderr)) return false;
  t.skip('Chromium yürütülebilir dosyası kurulu değil');
  return true;
}

test('Playwright çağrıları ve istek günlükleri kafes bayrağına göre', async t => {
  const dir = await episode(t);
  const outside = 'http://example.test:43211';
  const failed = `${outside}/fetch?secret=fetch`;
  const file = 'file://example.test/private/hosts';
  const missing = `${outside}/image?secret=image`;
  const font = `${outside}/fonts/private.woff?secret=font`;
  const denied = 'http://127.0.0.1:43210/@film/denied?secret=denied';
  // Only the browser and the TCP bind are substituted. openDemo supplies the actual options.
  const source = `
    import { register } from 'node:module';
    import { EventEmitter } from 'node:events';
    import http from 'node:http';
    http.createServer = () => Object.assign(new EventEmitter(), { listen(_port, host, ready) {
      console.log(JSON.stringify({ listen: host }));
      ready();
    }, address: () => ({ port: 43210 }), close() {} });
    const stub = \`
      import { EventEmitter } from 'node:events';
      export const chromium = { async launch(options) {
        console.log(JSON.stringify({ launch: options }));
        async function newPage(options) {
          console.log(JSON.stringify({ newPage: options }));
          const page = new EventEmitter();
          page.addInitScript = async () => {};
          page.goto = async url => {
            console.log(JSON.stringify({ goto: url }));
            const [failed, file, missing, font, denied] = process.argv.slice(2);
            for (const u of [failed, file]) {
              page.emit('requestfailed', { url: () => u, failure: () => ({ errorText: 'net::ERR_FAILED' }) });
            }
            for (const [u, type, status] of [[missing, 'image', 404], [font, 'font', 404], [denied, 'fetch', 403]]) {
              page.emit('response', { url: () => u, status: () => status, request: () => ({ resourceType: () => type }) });
            }
          };
          page.waitForFunction = async () => {};
          page.evaluate = async () => null;
          return page;
        }
        return Object.assign(new EventEmitter(), {
          newPage,
          async newContext(options) {
            return Object.assign(new EventEmitter(), {
              addInitScript: async () => {}, route: async () => {}, routeWebSocket: async () => {},
              newPage: () => newPage(options),
            });
          },
        });
      } };
    \`;
    register('data:text/javascript,' + encodeURIComponent(\`
      export async function resolve(specifier, context, nextResolve) {
        if (specifier === 'playwright-core') return {
          url: \${JSON.stringify('data:text/javascript,' + encodeURIComponent(stub))}, shortCircuit: true
        };
        return nextResolve(specifier, context);
      }
    \`));
    const { openDemo, closeServer } = await import(${JSON.stringify(pageModule)});
    await openDemo(process.argv[1], { w: 320, h: 480, q: 'mode=test', gl: false });
    closeServer();
  `;
  const expected = [
    { listen: '127.0.0.1' },
    { launch: { args: [
      ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
      '--enable-gpu', '--ignore-gpu-blocklist', '--font-render-hinting=none', '--force-color-profile=srgb',
    ] } },
    { newPage: { viewport: { width: 320, height: 480 }, deviceScaleFactor: 1 } },
    { goto: 'http://127.0.0.1:43210/@film/index.html?mode=test' },
  ].map(row => JSON.stringify(row)).join('\n') + '\n';
  const args = [dir, failed, file, missing, font, denied];
  const normalLog = [
    `[page] request failed ${failed} (net::ERR_FAILED)`,
    `[page] request failed ${file} (net::ERR_FAILED)`,
    `[page] optional file missing: ${missing} (404, requested by image; fine if the page has a fallback)`,
    "[page] font file missing: /fonts/private.woff (404). Fonts are not kept in git: a library demo's build.sh fetches them (its CREDITS names each face); in your own page, put the file there or correct the @font-face url",
    `[page] optional file missing: ${denied} (403, requested by fetch/xhr; fine if the page has a fallback)`,
  ].join('\n') + '\n';
  for (const vars of [{}, { LEMO_KAFES: '0' }]) {
    const result = await run(source, args, vars);
    assert.deepEqual(result, { code: 0, signal: null, stdout: expected, stderr: normalLog });
  }
  const caged = await run(source, args, { LEMO_KAFES: '1' });
  assert.equal(caged.code, 0, caged.stderr);
  assert.match(caged.stderr, /request failed http:\/\/example\.test:43211 \(net::ERR_FAILED\)/);
  assert.match(caged.stderr, /request failed file: \(net::ERR_FAILED\)/);
  assert.match(caged.stderr, /\[page\] 403 http:\/\/127\.0\.0\.1:43210\n/);
  assert.equal(caged.stderr.match(/http:\/\/example\.test:43211/g)?.length, 3);
  assert.doesNotMatch(caged.stderr, /secret=|\/private\/hosts|\/fonts\/private\.woff|file:\/\//);
  await writeFile(path.join(dir, '.ajan-kodu'), '');
  for (const vars of [{}, { LEMO_KAFES: '0' }]) {
    const forced = await run(source, args, vars);
    assert.equal(forced.code, 0, forced.stderr);
    assert.equal(forced.stdout, caged.stdout);
    assert.match(forced.stderr, /^\[kafes\] \.ajan-kodu: kafes zorunlu$/m);
    assert.doesNotMatch(forced.stderr, /secret=/);
  }
});

async function filmFiles(dir) {
  for (const subdir of ['.git', 'fonts', 'out', 'publish', 'research', 'review']) {
    await mkdir(path.join(dir, subdir), { recursive: true });
  }
  for (const file of [
    '.ajan-kodu', '.git/config', 'fonts/.private', 'fonts/font.woff2', 'out/x.json',
    'publish/x.json', 'research/x.json', 'review/x.json', 'script/kanal.json',
    'script/lines.json', 'script/onay.json', 'stil/secim.json', 'events.json',
  ]) {
    await writeFile(path.join(dir, file), '{}');
  }
  await symlink(path.join(root, 'core/lib.js'), path.join(dir, 'src/dis-kok.js'));
  await symlink('../script/onay.json', path.join(dir, 'fonts/onay.json'));
}

test('kafes sunucusu yalnız izinli tabanlardan gerçek dosya yolları çözer', async t => {
  const dir = await episode(t);
  await filmFiles(dir);
  const cases = {
    '/@film/index.html': 'path',
    '/@film/src/main.js': 'path',
    '/@film/src/plan.mjs': 'path',
    '/@film/fonts/font.woff2': 'path',
    '/@film/script/lines.json': 'path',
    '/@film/script/kanal.json': 'path',
    '/@film/script/narration.json': 'path',
    '/@film/stil/secim.json': 'path',
    '/@film/stil/oneriler.json': 'path',
    '/@film/events.json': 'path',
    '/@film/src/metin.test.mjs': 404,
    '/@film/fonts/.private': 404,
    '/@film/fonts/onay.json': 404,
    '/@film/script/onay.json': 404,
    '/@film/research/x.json': 404,
    '/@film/out/x.json': 404,
    '/@film/publish/x.json': 404,
    '/@film/review/x.json': 404,
    '/@film/.ajan-kodu': 404,
    '/@film/.git/config': 404,
    '/core/lib.js': 'path',
    '/README.md': 404,
    '/package.json': 404,
    '/styles/stained-glass/demo/index.html': 404,
    '/node_modules/playwright-core/package.json': 404,
    '/@film/../package.json': 403,
    '/%2e%2e/README.md': 403,
    '/@film/%2e%2e%2fpackage.json': 403,
    '/@film/src/dis-kok.js': 403,
    '/@film/%00': 400,
  };
  const source = `
    import { resolveRequest } from ${JSON.stringify(serveModule)};
    const [root, film, ...urls] = process.argv.slice(1);
    console.log(JSON.stringify(urls.map(url => {
      const result = resolveRequest(root, url, film);
      return result.status ?? 'path';
    })));
  `;
  const result = await run(source, [root, dir, ...Object.keys(cases)], { LEMO_KAFES: '1' });
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), Object.values(cases));
  const normal = await run(source, [root, dir, '/README.md', '/package.json']);
  assert.equal(normal.code, 0, normal.stderr);
  assert.deepEqual(JSON.parse(normal.stdout), ['path', 'path']);
});

test('kafes tarayıcı ayarları, ağ kuralları ve pencere kapatma', async t => {
  const log = t.mock.method(console, 'error', () => {});
  const origin = 'http://127.0.0.1:43210';
  const viewport = { viewport: { width: 320, height: 480 }, deviceScaleFactor: 1 };
  assert.ok(cageArgs(43210).includes('--proxy-bypass-list=<-loopback>;127.0.0.1:43210'));
  const args = await run(`
    import { cageArgs } from ${JSON.stringify(new URL('./kafes.mjs', import.meta.url).href)};
    console.log(JSON.stringify(cageArgs(43210)));
  `, [], { LEMO_KAFES_BELLEK_MB: '256' });
  assert.equal(args.code, 0, args.stderr);
  for (const flag of [
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
    '--no-first-run', '--disable-default-apps', '--disable-domain-reliability',
    '--js-flags=--max-old-space-size=256 --jitless',
  ]) assert.ok(JSON.parse(args.stdout).includes(flag), flag);

  const context = new EventEmitter(), page = new EventEmitter(), browser = new EventEmitter();
  browser.newContext = options => {
    assert.deepEqual(options, { ...viewport, serviceWorkers: 'block', acceptDownloads: false });
    return context;
  };
  let initScript;
  context.addInitScript = async script => { initScript = script; };
  context.newPage = async () => { context.emit('page', page); return page; };
  let httpRoute, wsRoute;
  context.route = async (pattern, handler) => { assert.equal(pattern, '**/*'); httpRoute = handler; };
  context.routeWebSocket = async (pattern, handler) => { assert.equal(pattern, '**'); wsRoute = handler; };
  assert.equal(await cagePage(browser, origin, viewport), page);
  const globals = { navigator: {}, Worker: class {}, SharedWorker: class {} };
  runInNewContext(`(${initScript})()`, globals);
  assert.deepEqual(
    runInNewContext(
      '[typeof WebAssembly, typeof Worker, typeof SharedWorker, typeof SharedArrayBuffer].join(",")',
      globals,
    ),
    'undefined,undefined,undefined,undefined',
  );
  for (const [url, decision] of [
    [origin + '/@film/index.html', 'continue'],
    ['data:text/plain,hello', 'continue'],
    ['blob:' + origin + '/blob', 'continue'],
    ['http://127.0.0.1:43211/secret?key=123', 'blockedbyclient'],
    ['http://localhost:43210/secret', 'blockedbyclient'],
    ['https://127.0.0.1:43210/secret', 'blockedbyclient'],
    ['file:///etc/hosts', 'blockedbyclient'],
    ['file://example.test/private/hosts', 'blockedbyclient'],
  ]) {
    let action;
    await httpRoute({
      request: () => ({ url: () => url, resourceType: () => 'fetch', isNavigationRequest: () => false }),
      continue: async () => { action = 'continue'; },
      abort: async code => { action = code; },
    });
    assert.equal(action, decision, url);
  }
  const close = t.mock.fn(async () => {});
  wsRoute({ url: () => 'ws://127.0.0.1:43211/secret', close });
  context.emit('page', { close });
  page.emit('popup', { close });
  page.emit('download', { cancel: close });
  assert.equal(close.mock.callCount(), 4);
  assert.deepEqual(log.mock.calls.map(({ arguments: [entry] }) => entry), [
    '[kafes] engellendi: fetch http://127.0.0.1:43211',
    '[kafes] engellendi: fetch http://localhost:43210',
    '[kafes] engellendi: fetch https://127.0.0.1:43210',
    '[kafes] engellendi: fetch file:',
    '[kafes] engellendi: fetch file:',
    '[kafes] engellendi: websocket ws://127.0.0.1:43211',
  ]);
  browser.emit('disconnected');
});

test('kafes sahneyi çalıştırır, dış HTTP ve WebSocket sunucusuna sıfır istek gider', async t => {
  let requests = 0;
  const outside = await local(t, (_, response) => { requests++; response.end('outside'); });
  if (!outside) return;
  outside.server.on('upgrade', (_, socket) => { requests++; socket.destroy(); });
  const executable = await browserEnv(t);
  if (!executable) return;
  const dir = await episode(t, `
    const outside = ${JSON.stringify(outside.origin)};
    const trace = (step, promise) => promise.then(value => {
      console.error('[test] tamamlandı: ' + step);
      return value;
    });
    window.outcomes = (async () => {
      const image = url => new Promise(resolve => {
        const img = new Image();
        img.onerror = () => resolve('error');
        img.onload = () => resolve('loaded');
        img.src = url;
      });
      const webSocket = trace('WebSocket', new Promise(resolve => {
        const ws = new WebSocket(outside.replace('http:', 'ws:') + '/socket?secret=socket');
        ws.onclose = () => resolve('closed');
        ws.onopen = () => { ws.close(); resolve('opened'); };
      }));
      const eventSource = trace('EventSource', new Promise(resolve => {
        const events = new EventSource(outside + '/events');
        events.onerror = () => { events.close(); resolve('error'); };
        events.onopen = () => { events.close(); resolve('opened'); };
      }));
      const beacon = navigator.sendBeacon(outside + '/beacon', 'test');
      window.open(outside + '/popup');
      const link = document.createElement('a');
      link.href = outside + '/download'; link.download = 'test.txt';
      link.target = '_blank';
      document.body.append(link); link.click();
      const fetchResult = trace('fetch', fetch(outside + '/fetch?secret=fetch')
        .then(() => 'loaded', () => 'error'));
      const statuses = await trace('yerel HTTP', Promise.all([
        '/@film/../package.json', '/%2e%2e/README.md', '/README.md', '/@film/src/dis-kok.js',
      ].map(url => fetch(url).then(r => r.status))));
      const blob = URL.createObjectURL(new Blob(['blob']));
      return {
        outcomes: await Promise.all([
          fetchResult, trace('dış görsel', image(outside + '/image')), webSocket, eventSource,
          trace('yerel görsel', image('file:///etc/hosts')), trace('blob', fetch(blob).then(r => r.text())),
          trace('data', fetch('data:text/plain,data').then(r => r.text())),
        ]),
        beacon, statuses,
      };
    })();
    window.READY = true;
    console.error('[test] READY');
  `);
  await symlink(path.join(root, 'core/lib.js'), path.join(dir, 'src/dis-kok.js'));
  const result = await run(`
    import { openDemo, closeServer } from ${JSON.stringify(pageModule)};
    const { page, browser } = await openDemo(process.argv[1], { gl: false });
    console.error('[test] openDemo döndü');
    console.log(JSON.stringify(await page.evaluate(() => window.outcomes)));
    console.log(page.context().pages().length);
    console.error('[test] sonuçlar alındı');
    await browser.close();
    console.error('[test] tarayıcı kapandı');
    closeServer();
  `, [dir], { ...executable, LEMO_KAFES: '1' });
  if (chromiumMissing(t, result)) return;
  assert.equal(result.code, 0, `Çocuk süreç: kod=${result.code}, sinyal=${result.signal}\n${result.stderr}`);
  const [outcomes, pages] = result.stdout.trim().split('\n');
  assert.deepEqual(JSON.parse(outcomes), {
    outcomes: ['error', 'error', 'closed', 'error', 'error', 'blob', 'data'],
    beacon: false, statuses: [404, 404, 404, 403],
  });
  assert.equal(pages, '1');
  assert.equal(requests, 0);
  assert.match(result.stderr, /\[kafes\] engellendi: fetch http:\/\/127\.0\.0\.1:/);
  assert.match(result.stderr, /\[kafes\] engellendi: (?:resource|image) file:\s/);
  assert.doesNotMatch(result.stderr, /secret=(?:fetch|socket)|\/etc\/hosts/);
  assert.ok(!result.stderr.includes(`${outside.origin}/`));
  assert.ok(!result.stderr.includes(`${outside.origin.replace('http:', 'ws:')}/`));
});

test('.ajan-kodu bayrak kapalıyken bölüm dosyalarını ve stil önizlemesini sınırlar', async t => {
  if (!await local(t)) return;
  const executable = await browserEnv(t);
  if (!executable) return;
  const dir = await episode(t, `
    const urls = [
      '/README.md', 'script/onay.json', 'research/x.json', '.git/config', 'script/lines.json',
    ];
    window.outcomes = Promise.all([
      Promise.all(urls.map(url => fetch(url).then(r => r.status))),
      fetch('stil/oneriler.json').then(r => r.json()),
    ]);
    window.READY = true;
  `);
  await filmFiles(dir);
  await writeFile(path.join(dir, 'stil/oneriler.json'), JSON.stringify({
    oneriler: [{
      id: 'deco', ad: 'Art Deco', lemo_stil: 'art-deco', gerekce: 'private note', ornek_kare_t: 0.5,
      palet: { zemin: '#182338', murekkep: '#f5ecdd', vurgu: '#ffbd59' },
    }],
    not: 'private metadata',
  }));
  const result = await run(`
    import { openDemo, closeServer } from ${JSON.stringify(pageModule)};
    const { browser, page } = await openDemo(process.argv[1], { gl: false });
    console.log(JSON.stringify(await page.evaluate(() => window.outcomes)));
    await browser.close();
    closeServer();
  `, [dir], { ...executable, LEMO_KAFES: '0' });
  if (chromiumMissing(t, result)) return;
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stderr, /^\[kafes\] \.ajan-kodu: kafes zorunlu$/m);
  assert.deepEqual(JSON.parse(result.stdout), [
    [404, 404, 404, 404, 200],
    { oneriler: [{ id: 'deco', palet: { zemin: '#182338', murekkep: '#f5ecdd', vurgu: '#ffbd59' } }] },
  ]);
});

for (const [api, attempt] of [
  ['WebAssembly', 'WebAssembly.instantiate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));'],
  ['Worker', "new Worker(URL.createObjectURL(new Blob([''], { type: 'text/javascript' })));"],
]) {
  test(`kafeste ${api} çağrısı sayfa hatasıyla kod 1 döndürür`, async t => {
    if (!await local(t)) return;
    const executable = await browserEnv(t);
    if (!executable) return;
    const dir = await episode(t, `${attempt}\nwindow.READY = true;`);
    const result = await run(`
      import { openDemo, closeServer } from ${JSON.stringify(pageModule)};
      const { browser } = await openDemo(process.argv[1], { gl: false });
      await browser.close();
      closeServer();
    `, [dir], { ...executable, LEMO_KAFES: '1' });
    if (chromiumMissing(t, result)) return;
    assert.equal(result.code, 1, result.stderr);
    assert.match(result.stderr, api === 'Worker'
      ? /\[pageerror\].*Worker.*constructor/i
      : /\[pageerror\].*(?:instantiate|WebAssembly)/i);
  });
}

test('bayraksız Chromium aynı sahneyi ve kütüphane kökünü açar', async t => {
  if (!await local(t)) return;
  const executable = await browserEnv(t);
  if (!executable) return;
  const dir = await episode(t, `
    window.outcomes = fetch('/README.md').then(r => r.status);
    window.READY = true;
  `);
  const result = await run(`
    import { openDemo, closeServer } from ${JSON.stringify(pageModule)};
    const { browser, page } = await openDemo(process.argv[1], { gl: false });
    console.log(await page.evaluate(() => window.outcomes));
    await browser.close();
    closeServer();
  `, [dir], executable);
  if (chromiumMissing(t, result)) return;
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.stdout.trim(), '200');
});

test('dış kökene ana çerçeve gezinmesi kod 1 ile kesilir', async t => {
  let requests = 0;
  const outside = await local(t, (_, response) => { requests++; response.end(); });
  if (!outside) return;
  const executable = await browserEnv(t);
  if (!executable) return;
  const dir = await episode(t, `
    window.navigate = () => { location.href = ${JSON.stringify(outside.origin + '/navigation')}; };
    window.READY = true;
  `);
  const result = await run(`
    import { openDemo } from ${JSON.stringify(pageModule)};
    const { page } = await openDemo(process.argv[1], { gl: false });
    await page.evaluate(() => { setTimeout(window.navigate, 0); });
  `, [dir], { ...executable, LEMO_KAFES: '1', LEMO_KAFES_SURE_SN: '10' });
  if (chromiumMissing(t, result)) return;
  assert.equal(result.code, 1, result.stderr);
  assert.match(result.stderr, /\[kafes\] engellendi: document http:\/\/127\.0\.0\.1:/);
  assert.equal(requests, 0);
});

test('sonsuz sahne kodu süre dolunca kod 1 ile kapanır', async t => {
  if (!await local(t)) return;
  const executable = await browserEnv(t);
  if (!executable) return;
  const dir = await episode(t, `console.warn('sahne başladı'); while (true) {}`);
  const result = await run(`
    import { openDemo } from ${JSON.stringify(pageModule)};
    await openDemo(process.argv[1], { gl: false, warnings: true });
  `, [dir], { ...executable, LEMO_KAFES: '1', LEMO_KAFES_SURE_SN: '5' });
  if (chromiumMissing(t, result)) return;
  assert.equal(result.code, 1, result.stderr);
  assert.match(result.stderr, /sahne başladı/);
  assert.match(result.stderr, /\[kafes\] süre aşıldı \(5 sn\)/);
});
