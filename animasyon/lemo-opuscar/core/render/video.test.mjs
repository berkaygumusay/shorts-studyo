import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const run = (program, args, options = {}) => spawnSync(program, args, { encoding: 'utf8', ...options });

test('--kare-sayisi DUR okumadan tam kare sayısını ve PNG alfa kanalını segmentler boyunca korur', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'lemo-alpha-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const image = run('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=0xff0000@0.5:s=16x16,format=rgba',
    '-frames:v', '1', '-c:v', 'png', '-threads', '1', '-f', 'image2pipe', '-'], { encoding: 'buffer' });
  if (image.error?.code === 'ENOENT') return t.skip('ffmpeg kurulu değil');
  assert.equal(image.status, 0, String(image.stderr));
  const jpeg = run('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=white:s=16x16',
    '-frames:v', '1', '-c:v', 'mjpeg', '-threads', '1', '-f', 'image2pipe', '-'], { encoding: 'buffer' });
  assert.equal(jpeg.status, 0, String(jpeg.stderr));
  const video = fileURLToPath(new URL('./video.mjs', import.meta.url));
  const out = path.join(dir, 'alpha.mov');
  const stub = path.join(dir, 'page-hook.mjs');
  writeFileSync(stub, `
    import { register } from 'node:module';
    const page = ${JSON.stringify(`
      export const requireDemo = target => ({ dir: target });
      export const takeSize = () => ({ w: 16, h: 16 });
      export const glLost = async () => false;
      export const closeServer = () => {};
      export const GL_LOST_HELP = '';
      export async function openDemo() {
        return {
          browser: { close: async () => {} },
          page: {
            evaluate: async (fn, time) => {
              if (fn.toString().includes('DUR')) throw new Error('window.DUR must not be read');
              if (!Number.isFinite(time)) throw new Error('frame time must be finite');
            },
            screenshot: async (options) => {
              if (process.argv.includes('--alfa')) {
                if (options.type !== 'png' || !options.omitBackground) throw new Error('screenshot must preserve alpha');
                return Buffer.from('${image.stdout.toString('base64')}', 'base64');
              }
              if (options.type !== 'jpeg') throw new Error('opaque video uses JPEG');
              return Buffer.from('${jpeg.stdout.toString('base64')}', 'base64');
            },
          },
        };
      }
    `)};
    register('data:text/javascript,' + encodeURIComponent(\`
      export async function resolve(specifier, context, next) {
        if (specifier === './page.mjs' && context.parentURL?.endsWith('/core/render/video.mjs')) {
          return { url: \${JSON.stringify('data:text/javascript,' + encodeURIComponent(page))}, shortCircuit: true };
        }
        return next(specifier, context);
      }
    \`));
  `);
  const scene = path.join(dir, 'scene.mp4');
  for (const [file, codec, pixelFormat, flags] of [
    [out, 'png', /^rgba$/, ['--alfa']],
    [scene, 'h264', /^yuvj?420p$/, []],
  ]) {
    const rendered = run(process.execPath, ['--import', stub, video, dir, '--fps', '30', '--workers', '2',
      '--kare-sayisi', '7', ...flags, '--out', file], { env: { ...process.env, LEMO_FF_THREADS: '1' } });
    assert.equal(rendered.status, 0, rendered.stderr);
    const probe = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries',
      'stream=pix_fmt,codec_name,avg_frame_rate,r_frame_rate,nb_read_frames', '-of', 'json', file]);
    assert.equal(probe.status, 0, probe.stderr);
    const { pix_fmt: pixFmt, ...stream } = JSON.parse(probe.stdout).streams[0];
    assert.match(pixFmt, pixelFormat);
    assert.deepEqual(stream, {
      codec_name: codec, avg_frame_rate: '30/1', r_frame_rate: '30/1', nb_read_frames: '7',
    });
  }
  const decoded = run('ffmpeg', ['-v', 'error', '-i', out, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { encoding: 'buffer' });
  assert.equal(decoded.status, 0, String(decoded.stderr));
  assert.equal(decoded.stdout.length, 7 * 16 * 16 * 4);
  for (let offset = 0; offset < decoded.stdout.length; offset += 4) {
    assert.deepEqual([...decoded.stdout.subarray(offset, offset + 4)], [255, 0, 0, 127]);
  }
});

test('render çıkış bekçisi açık bir zamanlayıcıyı stderr ile bildirir', () => {
  const watchdog = new URL('./exit-watchdog.mjs', import.meta.url).href;
  const result = run(process.execPath, ['--input-type=module', '-e', `
    import { watchRenderExit } from ${JSON.stringify(watchdog)};
    const timeout = globalThis.setTimeout;
    globalThis.setTimeout = (fn, delay) => timeout(fn, delay === 30_000 ? 250 : delay);
    timeout(() => {}, 60_000);
    watchRenderExit();
  `], { timeout: 3_000 });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /did not exit within 30s.*Timeout/);
});
