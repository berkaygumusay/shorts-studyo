import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { cageArgs, cagePage } from './kafes.mjs';
import { resolveRequest, serve } from './serve.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const template = path.resolve(root, '../sablon');
const repo = path.resolve(root, '../..');
const env = { ...process.env };
delete env.LEMO_KAFES;
delete env.LEMO_KAFES_RSS_MB;
delete env.LEMO_KAFES_SURE_SN;
delete env.LEMO_ANGLE;
delete env.PLAYWRIGHT_CHROME;
const serveModule = new URL('./serve.mjs', import.meta.url).href;
const pageModule = new URL('./page.mjs', import.meta.url).href;
const cageModule = new URL('./kafes.mjs', import.meta.url).href;

function run(source, args = [], vars = {}, exitAfterDoneMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', source, ...args], {
      cwd: here, env: { ...env, ...vars }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '', stderr = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), 25_000);
    const force = setTimeout(() => child.kill('SIGKILL'), 30_000);
    let exitAfterDone;
    child.stdout.setEncoding('utf8').on('data', data => {
      stdout += data;
      if (exitAfterDoneMs && !exitAfterDone && /^done .+ frames /m.test(stdout)) {
        exitAfterDone = setTimeout(() => child.kill('SIGTERM'), exitAfterDoneMs);
      }
    });
    child.stderr.setEncoding('utf8').on('data', data => { stderr += data; });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      clearTimeout(force);
      clearTimeout(exitAfterDone);
      resolve({ code, signal, stdout, stderr });
    });
  });
}

async function episode(t, script = '') {
  const dir = await mkdtemp(path.join(tmpdir(), 'lemo-kafes-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await cp(template, dir, { recursive: true });
  // Generic renderer fixtures use their own index entry. The BID template uses explicit layer entries.
  await writeFile(path.join(dir, 'index.html'), '<canvas></canvas><script type="module" src="src/main.js"></script>');
  await writeFile(path.join(dir, 'src/main.js'), "import './sahne.js';\nwindow.READY = true;");
  if (script) {
    await writeFile(path.join(dir, 'src/sahne.js'), script);
  }
  return dir;
}

async function templateEpisode(t, scenePrefix = '') {
  const dir = await episode(t);
  await mkdir(path.join(dir, 'fonts'));
  await cp(path.join(repo, 'montaj/font/Montserrat.ttf'), path.join(dir, 'fonts/Montserrat.ttf'));
  const profil = JSON.parse(await readFile(path.join(repo, 'animasyon/profiller/shorts-reels.json'), 'utf8'));
  await writeFile(path.join(dir, 'script/kanal.json'), JSON.stringify({
    profil, program_adi: 'Test Program', kapanis_kunyesi: 'Test Channel',
    logo_svg: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8"/></svg>',
  }));
  execFileSync(process.execPath, [path.join(dir, 'tools/gen_lines.mjs')], {
    env, stdio: 'pipe', timeout: 10_000,
  });
  if (scenePrefix) {
    const scene = path.join(dir, 'src/sahne.js');
    await writeFile(scene, scenePrefix + '\n' + await readFile(scene, 'utf8'));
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
            if (process.env.TEST_SLOT === '1') {
              page.emit('console', { type: () => 'warning', text: () => '[kafes] korunan yuva: TEXTS' });
              return;
            }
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
          isConnected: () => true,
          async newBrowserCDPSession() {
            return { send: async () => ({ processInfo: [{ type: 'browser', id: 2147483647 }] }), detach: async () => {} };
          },
          async newContext(options) {
            console.log(JSON.stringify({ cageContext: true }));
            return Object.assign(new EventEmitter(), {
              addInitScript: async () => console.log(JSON.stringify({ cageInitScript: true })),
              route: async () => {},
              newCDPSession: async () => Object.assign(new EventEmitter(), { send: async () => ({}) }),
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
  assert.match(caged.stdout, /"cageInitScript":true/);
  assert.match(caged.stderr, /request failed http:\/\/example\.test:43211 \(net::ERR_FAILED\)/);
  assert.match(caged.stderr, /request failed file: \(net::ERR_FAILED\)/);
  assert.match(caged.stderr, /\[page\] 403 http:\/\/127\.0\.0\.1:43210\n/);
  assert.equal(caged.stderr.match(/http:\/\/example\.test:43211/g)?.length, 3);
  assert.doesNotMatch(caged.stderr, /secret=|\/private\/hosts|\/fonts\/private\.woff|file:\/\//);
  const rejected = await run(source, args, { LEMO_KAFES: '1', TEST_SLOT: '1' });
  assert.equal(rejected.code, 1, rejected.stderr);
  assert.match(rejected.stderr, /^\[kafes\] korunan yuva: TEXTS$/m);
  await writeFile(path.join(dir, '.ajan-kodu'), '');
  for (const vars of [{}, { LEMO_KAFES: '0' }]) {
    const forced = await run(source, args, vars);
    assert.equal(forced.code, 0, forced.stderr);
    assert.equal(forced.stdout, caged.stdout);
    assert.match(forced.stderr, /^\[kafes\] \.ajan-kodu: kafes zorunlu$/m);
    assert.doesNotMatch(forced.stderr, /secret=/);
  }
});

test('kafes her HTTP yanıtına CSP ekler ve bayraksız başlıkları korur', async t => {
  let handle;
  t.mock.method(http, 'createServer', listener => {
    handle = listener;
    return Object.assign(new EventEmitter(), {
      listen: (_port, _host, ready) => ready(), address: () => ({ port: 43210 }),
    });
  });
  function request(url, host = '127.0.0.1:43210') {
    return new Promise(resolve => {
      const headers = {};
      let status;
      handle({ url, headers: { host } }, {
        setHeader(name, value) { headers[name.toLowerCase()] = value; },
        writeHead(code, fields) {
          status = code;
          for (const [name, value] of Object.entries(fields)) this.setHeader(name, value);
        },
        end(body) { resolve({ status, headers, body: String(body) }); },
      });
    });
  }
  const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
    "font-src 'self' data:; connect-src 'self'; worker-src 'none'; child-src 'none'; frame-src 'none'; " +
    "object-src 'none'; base-uri 'none'; form-action 'none'";
  await serve(root, 0, template, true);
  for (const [url, status, host] of [
    ['/@film/sahne.html', 200], ['/@film/src/sahne-ana.js', 200], ['/@film/missing', 404],
    ['/@film/src/SAHNE.js', 404], ['/@film/src/SAHNE-ANA.js', 404], ['/@film/src/%73ahne-ana.js', 200],
    ['/core/Lib.js', 404],
    ['/%00', 400], ['/@film/sahne.html', 403, 'example.test'],
  ]) {
    const response = await request(url, host);
    assert.equal(response.status, status);
    assert.equal(response.headers['content-security-policy'], csp);
  }
  const html = await request('/@film/sahne.html');
  await serve(template, 0, undefined, false);
  assert.deepEqual(await request('/sahne.html'), {
    status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: html.body,
  });
  assert.deepEqual(await request('/missing'), {
    status: 404, headers: { 'content-type': 'text/plain' }, body: 'not found',
  });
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
  await symlink('sahne.js', path.join(dir, 'src/takma-ad.js'));
}

test('PA sahnesinde bölüm vuruş haritası okunur, künye verisi kapalıdır', async t => {
  const dir = await episode(t);
  await filmFiles(dir);
  await writeFile(path.join(dir, 'timeline.json'), '{}');
  await writeFile(path.join(dir, 'script/kunye.json'), '{}');
  assert.deepEqual(resolveRequest(root, '/@film/timeline.json', dir, true), { status: 404 });
  await writeFile(path.join(dir, 'script/series.json'), '{}');
  assert.equal(resolveRequest(root, '/@film/timeline.json', dir, true).path, await realpath(path.join(dir, 'timeline.json')));
  assert.deepEqual(resolveRequest(root, '/@film/script/kunye.json', dir, true), { status: 404 });
  assert.deepEqual(resolveRequest(root, '/@film/script/series.json', dir, true), { status: 404 });
});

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
    '/@film/src/takma-ad.js': 404,
    '/@film/fonts/Font.woff2': 404,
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
  let initScript, initArgs;
  context.addInitScript = async (script, args) => { initScript = script; initArgs = args; };
  context.newPage = async () => { context.emit('page', page); return page; };
  let httpRoute;
  const cdp = new EventEmitter(), cdpCalls = [];
  cdp.send = async (method, params) => { cdpCalls.push([method, params]); return {}; };
  context.newCDPSession = async target => { assert.equal(target, page); return cdp; };
  context.route = async (pattern, handler) => { assert.equal(pattern, '**/*'); httpRoute = handler; };
  assert.equal(await cagePage(browser, origin, viewport), page);
  assert.deepEqual(cdpCalls, [['Network.enable', undefined], ['Network.setBlockedURLs', { urls: ['ws://*', 'wss://*'] }]]);
  const warnings = [];
  const globals = {
    navigator: {}, Worker: class {}, SharedWorker: class {},
    URL: class extends URL {},
    console: { warn: message => warnings.push(message) },
  };
  runInNewContext(`
    globalThis.structuredClone = value => value;
    globalThis.CanvasRenderingContext2D = class { fillText(text) { return text; } };
    globalThis.HTMLCanvasElement = class {
      getContext(type) { return type === '2d' ? new CanvasRenderingContext2D() : null; }
    };
    globalThis.OffscreenCanvas = class extends HTMLCanvasElement {};
  `, globals);
  runInNewContext(`(${initScript})(${JSON.stringify(initArgs)})`, globals);
  assert.deepEqual(
    runInNewContext(
      '[typeof WebAssembly, typeof Worker, typeof SharedWorker, typeof SharedArrayBuffer].join(",")',
      globals,
    ),
    'undefined,undefined,undefined,undefined',
  );
  const main = { filename: `${origin}/@film/src/main.js` };
  const scene = { filename: `${origin}/@film/src/sahne.js` };
  const cover = { filename: `${origin}/@film/src/kapak.js` };
  runInNewContext('globalThis.TEXTS = () => "başlık"; globalThis.render = time => time; globalThis.EV = [];', globals, main);
  runInNewContext('globalThis.TEXTS = null;', globals, scene);
  runInNewContext('globalThis.READY = true;', globals, cover);
  assert.equal(runInNewContext('TEXTS()', globals), 'başlık');
  assert.equal(globals.READY, undefined);
  assert.throws(() => runInNewContext('Object.defineProperty(globalThis, "DUR", { value: 1 })', globals, scene),
    { name: 'TypeError' });
  runInNewContext('globalThis.setDuration = value => { globalThis.DUR = value; };', globals, main);
  runInNewContext('setDuration(20);', globals, scene);
  runInNewContext(`
    const callback = { ['scene\\ncallback']() { setDuration(21); } };
    callback['scene\\ncallback']();
  `, globals, scene);
  assert.equal(globals.DUR, undefined);
  runInNewContext('setDuration(22);', globals, { filename: 'unresolved frame' });
  assert.equal(globals.DUR, undefined);
  for (const filename of ['/@film/src/SAHNE.js', '/@film/src/alt%2f..%2fKAPAK.js?test=1']) {
    runInNewContext('setDuration(23);', globals, { filename: origin + filename });
    assert.equal(globals.DUR, undefined);
  }
  assert.equal(runInNewContext(
    'class E extends Error { constructor() { super(); this.name = "E"; } }; new E().name',
    globals, scene,
  ), 'E');
  runInNewContext('setDuration(4); globalThis.READY = true; setDuration(12);', globals, main);
  assert.equal(globals.READY, true);
  assert.equal(globals.DUR, 4);
  assert.deepEqual(warnings, ['TEXTS', 'READY', 'DUR', 'DUR', 'DUR', 'DUR', 'DUR', 'DUR'].map(name => `[kafes] korunan yuva: ${name}`));
  for (const name of ['prepareStackTrace', 'captureStackTrace', 'stackTraceLimit']) {
    assert.throws(() => runInNewContext(`"use strict"; Error.${name} = null;`, globals, scene), { name: 'TypeError' });
  }
  assert.throws(() => runInNewContext('"use strict"; Error.prototype.then = () => {};', globals, scene),
    { name: 'TypeError' });
  assert.equal(runInNewContext('Error.prototype.then === undefined && !Object.isExtensible(Error.prototype)', globals), true);
  for (const name of ['then', 'toString', 'name', 'message', 'stack']) {
    const descriptor = runInNewContext(`Object.getOwnPropertyDescriptor(Error.prototype, '${name}')`, globals);
    assert.equal(descriptor.configurable, false, name);
    assert.equal(descriptor.writable, name === 'name' || name === 'message', name);
  }
  assert.throws(() => runInNewContext('"use strict"; Array.prototype.push = () => 0;', globals, scene),
    { name: 'TypeError' });
  assert.equal(runInNewContext('[].push(TEXTS())', globals), 1);
  assert.throws(() => runInNewContext('"use strict"; structuredClone = null;', globals, scene), { name: 'TypeError' });
  runInNewContext('render = null; TEXTS = null; DUR = 20; READY = false;', globals, scene);
  assert.deepEqual(warnings.slice(-4), ['render', 'TEXTS', 'DUR', 'READY'].map(name => `[kafes] korunan yuva: ${name}`));
  assert.equal(runInNewContext('render(3)', globals), 3);
  assert.equal(runInNewContext('TEXTS()', globals), 'başlık');
  assert.equal(globals.DUR, 4);
  assert.equal(globals.READY, true);
  for (const name of ['HTMLCanvasElement', 'OffscreenCanvas']) {
    assert.throws(() => runInNewContext(`(() => {
      const canvas = new ${name}();
      const context = canvas.getContext('2d');
      if (Object.isExtensible(canvas)) throw new Error('canvas is extensible');
      Object.defineProperty(context, 'fillText', { value: () => '' });
    })()`, globals, scene), { name: 'TypeError' });
  }
  assert.throws(() => runInNewContext('"use strict"; CanvasRenderingContext2D.prototype.fillText = () => "";', globals, scene),
    { name: 'TypeError' });
  assert.equal(runInNewContext('new CanvasRenderingContext2D().fillText(TEXTS());', globals), 'başlık');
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
  cdp.emit('Network.webSocketCreated', { url: 'ws://127.0.0.1:43211/secret' });
  context.emit('page', { close });
  page.emit('popup', { close });
  page.emit('download', { cancel: close });
  assert.equal(close.mock.callCount(), 3);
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

const trackedBrowser = `
  import { EventEmitter } from 'node:events';
  import { startCage, trackCageBrowser } from ${JSON.stringify(cageModule)};
  startCage();
  await trackCageBrowser(Object.assign(new EventEmitter(), {
    isConnected: () => true,
    newBrowserCDPSession: async () => ({
      send: async method => {
        if (method !== 'SystemInfo.getProcessInfo') throw new Error(method);
        return { processInfo: [{ type: 'renderer', id: 44002 }, { type: 'browser', id: 44001 }] };
      },
      detach: async () => {},
    }),
  }));
`;

test('RSS sınırı grup toplamını kullanır ve kayıtlı Chrome grubunu kapatır', async () => {
  const result = await run(`
    import childProcess from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    childProcess.execFile = (_file, _args, _options, done) => {
      done(null, '44001 700\\n 44001 600\\n 44002 90000\\n');
    };
    syncBuiltinESMExports();
    process.kill = (pid, signal) => { console.log(pid, signal); return true; };
    ${trackedBrowser}
    setTimeout(() => process.exit(88), 5000);
  `, [], { LEMO_KAFES_RSS_MB: '1' });
  assert.equal(result.code, 1, result.stderr);
  assert.match(result.stderr, /\[kafes\] bellek sınırı \(2 MiB > 1 MiB\)/);
  assert.equal(result.stdout.trim(), '-44001 SIGKILL');
});

test('SIGTERM, SIGINT, SIGHUP ve exit kayıtlı Chrome grubunu derhal kapatır', async () => {
  await Promise.all([['SIGTERM', 143], ['SIGINT', 130], ['SIGHUP', 129], ['', 0]].map(async ([signal, code]) => {
    const result = await run(`
      const kill = process.kill;
      process.kill = (pid, signal) => {
        if (pid > 0) return kill(pid, signal);
        console.log(pid, signal);
        return true;
      };
      ${trackedBrowser}
      const [signal] = process.argv.slice(1);
      if (!signal) process.exit(0);
      process.kill(process.pid, signal);
      setTimeout(() => process.exit(88), 1000);
    `, [signal]);
    assert.equal(result.code, code, result.stderr);
    assert.equal(result.signal, null);
    assert.equal(result.stdout.trim(), '-44001 SIGKILL');
  }));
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
      const violations = [];
      addEventListener('securitypolicyviolation', event => violations.push(event.effectiveDirective));
      const image = url => new Promise(resolve => {
        const img = new Image();
        img.onerror = () => resolve('error');
        img.onload = () => resolve('loaded');
        img.src = url;
      });
      const webSocket = trace('WebSocket', new Promise(resolve => {
        const ws = new WebSocket(outside.replace('http:', 'ws:') + '/socket?secret=socket');
        ws.onclose = () => resolve('closed');
        // Chrome fires only "error" (readyState CLOSED, no "close") for a socket blocked by the page CSP.
        ws.onerror = () => resolve(ws.readyState === WebSocket.CLOSED ? 'closed' : 'error');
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
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>';
      const blob = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      const data = 'data:image/svg+xml,' + encodeURIComponent(svg);
      return {
        outcomes: await Promise.all([
          fetchResult, trace('dış görsel', image(outside + '/image')), webSocket, eventSource,
          trace('yerel görsel', image('file:///etc/hosts')), trace('blob görsel', image(blob)),
          trace('data görsel', image(data)), fetch(blob).then(() => 'loaded', () => 'error'),
          fetch(data).then(() => 'loaded', () => 'error'),
        ]),
        beacon, statuses, violations,
      };
    })();
  `);
  await symlink(path.join(root, 'core/lib.js'), path.join(dir, 'src/dis-kok.js'));
  const result = await run(`
    import { openDemo, closeServer } from ${JSON.stringify(pageModule)};
    const { page, browser } = await openDemo(process.argv[1], { gl: false });
    console.error('[test] openDemo döndü');
    console.log(JSON.stringify(await page.evaluate(() => window.outcomes)));
    // The cage closes popups asynchronously (kafes.mjs: void page.close()); wait for that close, then count.
    await Promise.all(page.context().pages().filter(p => p !== page && !p.isClosed())
      .map(p => p.waitForEvent('close', { timeout: 5_000 }).catch(() => {})));
    console.log(page.context().pages().length);
    console.error('[test] sonuçlar alındı');
    await browser.close();
    console.error('[test] tarayıcı kapandı');
    closeServer();
  `, [dir], { ...executable, LEMO_KAFES: '1' });
  if (chromiumMissing(t, result)) return;
  assert.equal(result.code, 0, `Çocuk süreç: kod=${result.code}, sinyal=${result.signal}\n${result.stderr}`);
  const [outcomes, pages] = result.stdout.trim().split('\n');
  const { violations, ...checks } = JSON.parse(outcomes);
  assert.deepEqual(checks, {
    outcomes: ['error', 'error', 'closed', 'error', 'error', 'loaded', 'loaded', 'error', 'error'],
    beacon: false, statuses: [404, 404, 404, 403],
  });
  assert.ok(violations.includes('connect-src'), outcomes);
  assert.ok(violations.includes('img-src'), outcomes);
  assert.equal(pages, '1');
  assert.equal(requests, 0);
  assert.match(result.stderr, /\[kafes\] CSP isteği engelledi/);
  assert.doesNotMatch(result.stderr, /secret=(?:fetch|socket)|\/etc\/hosts/);
  assert.ok(!result.stderr.includes(`${outside.origin}/`));
  assert.ok(!result.stderr.includes(`${outside.origin.replace('http:', 'ws:')}/`));
});

test('Chromium kafeste harf varyantlarını 404 alır ve Error prototipi korunur', async t => {
  if (!await local(t)) return;
  const executable = await browserEnv(t);
  if (!executable) return;
  const dir = await episode(t, `
    class E extends Error { constructor() { super(); this.name = 'E'; this.message = 'test'; } }
    let thenError;
    try { Error.prototype.then = () => {}; } catch (error) { thenError = error.name; }
    window.caseVariants = () => Promise.all([
      import('./SAHNE.js').then(() => false, error => error instanceof TypeError),
      fetch('/@film/src/MAIN.js').then(response => response.status),
      String(new E()), thenError, Error.prototype.then === undefined, Object.isExtensible(Error.prototype),
      ['then', 'toString', 'name', 'message', 'stack'].map(key => {
        const { configurable, writable } = Object.getOwnPropertyDescriptor(Error.prototype, key);
        return [configurable, writable];
      }),
    ]);
  `);
  const result = await run(`
    import { chromium } from 'playwright-core';
    import { EXE } from ${JSON.stringify(new URL('./browser.mjs', import.meta.url).href)};
    import { serve } from ${JSON.stringify(serveModule)};
    import { cageArgs, cagePage } from ${JSON.stringify(cageModule)};
    const [root, dir] = process.argv.slice(1);
    const { server, port } = await serve(root, 0, dir, true);
    const origin = 'http://127.0.0.1:' + port;
    let browser;
    try {
      browser = await chromium.launch({
        executablePath: EXE, args: ['--disable-gpu', ...cageArgs(port)], chromiumSandbox: true,
      });
      const page = await cagePage(browser, origin, { viewport: { width: 320, height: 480 } });
      await page.goto(origin + '/@film/index.html');
      await page.waitForFunction(() => window.READY === true);
      const [scene, outcomes] = await Promise.all([
        page.waitForResponse(response => new URL(response.url()).pathname === '/@film/src/SAHNE.js'),
        page.evaluate(() => window.caseVariants()),
      ]);
      console.log(JSON.stringify([scene.status(), ...outcomes]));
    } finally {
      await browser?.close();
      server.closeAllConnections();
      server.close();
    }
  `, [root, dir], { ...executable, LEMO_KAFES: '1' });
  if (chromiumMissing(t, result)) return;
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout.trim()), [404, true, 404, 'E: test', 'TypeError', true, false,
    [[false, false], [false, false], [false, true], [false, true], [false, false]]]);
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
    const dir = await episode(t, attempt);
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
  `);
  const result = await run(`
    import { openDemo, closeServer } from ${JSON.stringify(pageModule)};
    const { browser, page } = await openDemo(process.argv[1], { gl: false });
    console.log(JSON.stringify(await page.evaluate(async () => ({
      status: await window.outcomes,
      ready: Object.getOwnPropertyDescriptor(window, 'READY'),
      fillTextWritable: Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'fillText').writable,
    }))));
    await browser.close();
    closeServer();
  `, [dir], executable);
  if (chromiumMissing(t, result)) return;
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    status: 200, ready: { value: true, writable: true, enumerable: true, configurable: true }, fillTextWritable: true,
  });
});

test('dış kökene ana çerçeve gezinmesi kod 1 ile kesilir', async t => {
  let requests = 0;
  const outside = await local(t, (_, response) => { requests++; response.end(); });
  if (!outside) return;
  const executable = await browserEnv(t);
  if (!executable) return;
  const dir = await episode(t, `
    window.navigate = () => { location.href = ${JSON.stringify(outside.origin + '/navigation')}; };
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

test('sahne modülünün korunan yuva ataması renderı kod 1 ile durdurur', async t => {
  if (!await local(t)) return;
  const executable = await browserEnv(t);
  if (!executable) return;
  const dir = await episode(t, '({ ["scene\\ncallback"]() { window.TEXTS = null; } })["scene\\ncallback"]();');
  const result = await run(`
    import { openDemo, closeServer } from ${JSON.stringify(pageModule)};
    const { browser } = await openDemo(process.argv[1], { gl: false });
    await browser.close();
    closeServer();
  `, [dir], { ...executable, LEMO_KAFES: '1' });
  if (chromiumMissing(t, result)) return;
  assert.equal(result.code, 1, result.stderr);
  assert.match(result.stderr, /^\[kafes\] korunan yuva: TEXTS$/m);
});

test('kafesli gerçek şablon çizilir ve prototip/tuval örneği değişiklikleri çizimi etkilemez', async t => {
  if (!await local(t)) return;
  const executable = await browserEnv(t);
  if (!executable) return;
  const baseline = await templateEpisode(t);
  const patched = await templateEpisode(t, `
    try { CanvasRenderingContext2D.prototype.fillText = () => {}; }
    catch (error) { window.patchError = error.name; }
    try { Array.prototype.push = () => 0; }
    catch (error) { window.arrayPatchError = error.name; }
    window.contextPatchErrors = [
      document.querySelector('canvas'),
      new OffscreenCanvas(1, 1),
    ].map(canvas => {
      const g = canvas.getContext('2d');
      try { Object.defineProperty(g, 'fillText', { value: () => {} }); }
      catch (error) { return { error: error.name, canvasExtensible: Object.isExtensible(canvas) }; }
    });
  `);
  const source = `
    import { createHash } from 'node:crypto';
    import { openDemo, closeServer } from ${JSON.stringify(pageModule)};
    const { browser, page } = await openDemo(process.argv[1], { gl: false });
    const { pixels, ...result } = await page.evaluate(() => {
      window.render(0.5);
      return {
        pixels: document.querySelector('canvas').toDataURL(),
        sceneGlobals: ['TEXTS', 'DUR'].filter(key => key in window),
        font: [...document.fonts].find(face => face.family === 'Montserrat')?.status,
        canvasReset: typeof CanvasRenderingContext2D.prototype.reset,
        cloneWritable: Object.getOwnPropertyDescriptor(window, 'structuredClone').writable,
        patchError: window.patchError,
        arrayPatchError: window.arrayPatchError,
        contextPatchErrors: window.contextPatchErrors,
      };
    });
    console.log(JSON.stringify({ ...result, canvas: createHash('sha256').update(pixels).digest('hex') }));
    await browser.close();
    closeServer();
  `;
  const vars = { ...executable, LEMO_KAFES: '1' };
  const original = await run(source, [path.join(baseline, 'sahne.html')], vars);
  if (chromiumMissing(t, original)) return;
  assert.equal(original.code, 0, original.stderr);
  const reference = JSON.parse(original.stdout);
  assert.deepEqual(reference.sceneGlobals, []);
  assert.equal(reference.font, 'loaded');
  assert.equal(reference.canvasReset, 'function');
  assert.equal(reference.cloneWritable, false);
  const changed = await run(source, [path.join(patched, 'sahne.html')], vars);
  assert.equal(changed.code, 0, changed.stderr);
  assert.deepEqual(JSON.parse(changed.stdout), {
    ...reference, patchError: 'TypeError', arrayPatchError: 'TypeError',
    contextPatchErrors: Array.from({ length: 2 }, () => ({ error: 'TypeError', canvasExtensible: false })),
  });
});

test('video.mjs iki işçiyle sabit kare koşusunda done sonrasında 10 sn içinde çıkar', async t => {
  if (!await local(t)) return;
  const executable = await browserEnv(t);
  if (!executable) return;
  const dir = await episode(t);
  await writeFile(path.join(dir, 'src/main.js'), `
    const g = document.querySelector('canvas').getContext('2d');
    window.render = t => {
      g.fillStyle = t < 0.1 ? 'red' : 'blue';
      g.fillRect(0, 0, 64, 64);
    };
    window.READY = true;
  `);
  const video = new URL('./video.mjs', import.meta.url).href;
  const result = await run(`
    process.argv = [process.execPath, ${JSON.stringify(video)}, ...process.argv.slice(1)];
    await import(${JSON.stringify(video)});
  `, [dir, '--kare-sayisi', '7', '--workers', '2', '--size', '64x64', '--fps', '30',
    '--out', path.join(dir, 'video.mp4')], executable, 10_000);
  if (chromiumMissing(t, result)) return;
  assert.match(result.stdout, /^done .* 7 frames /m, result.stderr);
  assert.equal(result.signal, null, result.stderr);
  assert.equal(result.code, 0, result.stderr);
});

test('ayrı bindirme sayfalarının sunucu günlüğünde ajan modülleri yoktur', async t => {
  if (!await local(t)) return;
  const executable = await browserEnv(t);
  if (!executable) return;
  const ep = await templateEpisode(t);
  const dir = await mkdtemp(path.join(tmpdir(), 'lemo-overlay-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const overlay = path.join(dir, 'bindirme');
  execFileSync(path.resolve(root, '.venv/bin/python'), ['-B',
    path.join(repo, 'animasyon/araclar/bindirme_kur.py'), ep, overlay]);

  const { server, port } = await serve(overlay, 0, overlay, false);
  t.after(() => new Promise(resolve => server.close(resolve)));
  const requests = [];
  server.on('request', req => requests.push(req.url));
  const result = await run(`
    import assert from 'node:assert/strict';
    import { chromium } from 'playwright-core';
    import { EXE } from ${JSON.stringify(new URL('./browser.mjs', import.meta.url).href)};
    const browser = await chromium.launch({ executablePath: EXE });
    try {
      const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
      for (const entry of ['bindirme.html', 'bindirme-kapak.html']) {
        await page.goto(process.argv[1] + '/' + entry);
        await page.waitForFunction(() => window.READY);
        const boxes = await page.evaluate(() => window.TEXTS(0.5).map(box => box.id));
        assert.ok(boxes.includes(entry === 'bindirme.html' ? 'narration-hook' : 'cover-title'));
        const alpha = await page.locator('canvas').evaluate(canvas =>
          canvas.getContext('2d').getImageData(0, 0, 1, 1).data[3]);
        assert.equal(alpha, 0);
      }
    } finally {
      await browser.close();
    }
  `, [`http://127.0.0.1:${port}`], executable);
  if (chromiumMissing(t, result)) return;
  assert.equal(result.code, 0, result.stderr);
  assert.ok(requests.includes('/src/bindirme.js'), requests.join(', '));
  assert.ok(requests.includes('/bindirme-kapak.html'), requests.join(', '));
  assert.ok(requests.every(url => !/\/(sahne|kapak)\.js(?:$|\?)/.test(url)), requests.join(', '));
});

test('CSP dinamik kod derlemeyi, data modülünü ve çerçeve yüklemesini engeller', async t => {
  if (!await local(t)) return;
  const executable = await browserEnv(t);
  if (!executable) return;
  const dir = await episode(t, `
    function blocked(call) {
      try { call(); return false; } catch (error) { return error instanceof EvalError; }
    }
    const frameBlocked = new Promise(resolve => {
      addEventListener('securitypolicyviolation', event => {
        if (event.effectiveDirective === 'frame-src') resolve(true);
      });
      const frame = document.createElement('iframe');
      frame.src = './index.html';
      document.body.append(frame);
      setTimeout(() => resolve(false), 2000);
    });
    window.outcomes = Promise.all([
      blocked(() => eval('1')), blocked(() => Function('return 1')()),
      import('data:text/javascript,export default 1').then(() => false, () => true), frameBlocked,
    ]);
  `);
  const result = await run(`
    import { openDemo, closeServer } from ${JSON.stringify(pageModule)};
    const { page, browser } = await openDemo(process.argv[1], { gl: false });
    console.log(JSON.stringify(await page.evaluate(() => window.outcomes)));
    await browser.close();
    closeServer();
  `, [dir], { ...executable, LEMO_KAFES: '1' });
  if (chromiumMissing(t, result)) return;
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [true, true, true, true]);
});

test('Chromium düşük RSS sınırını aşınca araç kod 1 döndürür', async t => {
  if (!await local(t)) return;
  const executable = await browserEnv(t);
  if (!executable) return;
  const dir = await episode(t, 'window.outcomes = "ready";');
  const result = await run(`
    import { openDemo, closeServer } from ${JSON.stringify(pageModule)};
    const { browser } = await openDemo(process.argv[1], { gl: false });
    await new Promise(resolve => setTimeout(resolve, 5000));
    await browser.close();
    closeServer();
  `, [dir], { ...executable, LEMO_KAFES: '1', LEMO_KAFES_RSS_MB: '1' });
  if (chromiumMissing(t, result)) return;
  assert.equal(result.code, 1, result.stderr);
  assert.match(result.stderr, /\[kafes\] bellek sınırı/);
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
