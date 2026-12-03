import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const lemo = fileURLToPath(new URL('../../', import.meta.url));

test('bekçiyle gerçek video.mjs iki Chromium işçisini kapatıp 0 döner', t => {
  const python = path.join(lemo, '.venv/bin/python');
  if (!existsSync(python)) return t.skip('lemo Python ortamı yok');
  if (!existsSync(path.join(lemo, 'node_modules/playwright-core/package.json'))) return t.skip('Playwright kurulu değil');
  if (spawnSync('ffmpeg', ['-version']).error?.code === 'ENOENT') return t.skip('ffmpeg kurulu değil');

  const dir = mkdtempSync(path.join(tmpdir(), 'lemo-bekci-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'src'));
  const episode = path.join(dir, 'sahne.html');
  writeFileSync(episode, '<canvas width="64" height="64"></canvas><script type="module" src="./src/main.js"></script>');
  writeFileSync(path.join(dir, 'src/main.js'), `
    const g = document.querySelector('canvas').getContext('2d');
    window.render = () => g.fillRect(0, 0, 64, 64);
    window.READY = true;
  `);
  const hook = path.join(dir, 'pgid-gozlemi.mjs');
  writeFileSync(hook, `
    import childProcess from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    const spawn = childProcess.spawn;
    childProcess.spawn = (program, args, options) => {
      const child = spawn(program, args, options);
      if (child.pid && args?.includes('--remote-debugging-pipe')) {
        let group = 'present';
        try { process.kill(-child.pid, 0); } catch (error) { group = error.code; }
        console.error('browser-pgid', process.pid, child.pid, group);
      }
      return child;
    };
    syncBuiltinESMExports();
  `);
  const video = fileURLToPath(new URL('./video.mjs', import.meta.url));
  const output = path.join(dir, 'video.mp4');
  const result = spawnSync(python, ['-B', path.resolve(lemo, '../araclar/bekci.py'), '--done-sonrasi', '3',
    '--toplam', '25', '--', process.execPath, '--import', hook, video, episode, '--workers', '2',
    '--kare-sayisi', '4', '--size', '64x64', '--fps', '10', '--out', output], {
    cwd: lemo, encoding: 'utf8', timeout: 35_000, killSignal: 'SIGTERM',
    env: { ...process.env, LEMO_KAFES: '1', LEMO_FF_THREADS: '1' },
  });
  assert.ifError(result.error);
  if (/listen EPERM[^\n]*127\.0\.0\.1|headless browser .* is not installed|Executable doesn't exist/i.test(result.stderr)) {
    return t.skip(result.stderr.includes('listen EPERM') ? '127.0.0.1 dinleme izni yok (EPERM)' : 'Chromium kurulu değil');
  }
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^done .* 4 frames /m);
  assert.ok(existsSync(output));
  const groups = [...result.stderr.matchAll(/^browser-pgid (\d+) (\d+) (\S+)$/gm)];
  assert.equal(groups.length, 2, result.stderr);
  for (const [, parent, browser, group] of groups) {
    assert.notEqual(browser, parent);
    assert.equal(group, 'present');
  }
});
