import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const tools = fileURLToPath(new URL('../araclar/', import.meta.url));
const venv = fileURLToPath(new URL('../lemo-opuscar/.venv/bin/python', import.meta.url));
const python = existsSync(venv) ? venv : process.env.PYTHON || 'python3';
const run = (script, ...args) => spawnSync(python, ['-B', path.join(tools, script), ...args], { encoding: 'utf8' });

test('bindirme yalnız onaylı veri ve kanonik dosyaları alır, üst bileşendeki bağı reddeder', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'bindirme-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const ep = path.join(root, 'ep'), out = path.join(root, 'bindirme');
  for (const dir of ['script', 'src', 'fonts', 'media']) mkdirSync(path.join(ep, dir), { recursive: true });
  for (const [file, value] of Object.entries({
    'script/lines.json': '{}',
    'script/narration.json': '{}',
    'script/kanal.json': '{"logo_svg":"media/logo.svg"}',
    'media/logo.svg': '<svg/>',
    'src/sahne.js': 'episode scene',
    'src/kapak.js': 'episode cover',
    'src/bindirme.js': 'episode overlay',
    'fonts/Montserrat.ttf': 'episode font',
  })) writeFileSync(path.join(ep, file), value);
  const result = run('bindirme_kur.py', ep, out);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(path.join(out, 'src/sahne.js')), false);
  assert.equal(existsSync(path.join(out, 'src/kapak.js')), false);
  assert.notEqual(readFileSync(path.join(out, 'src/bindirme.js'), 'utf8'), 'episode overlay');
  assert.notEqual(readFileSync(path.join(out, 'fonts/Montserrat.ttf'), 'utf8'), 'episode font');
  assert.equal(readFileSync(path.join(out, 'media/logo.svg'), 'utf8'), '<svg/>');
  rmSync(path.join(ep, 'media'), { recursive: true });
  symlinkSync(path.join(out, 'media'), path.join(ep, 'media'));
  const rejected = run('bindirme_kur.py', ep, path.join(root, 'rejected'));
  assert.equal(rejected.status, 1, rejected.stderr);
  assert.match(rejected.stderr, /sembolik bağ/);
  rmSync(path.join(ep, 'script/lines.json'));
  symlinkSync(path.join(out, 'script/lines.json'), path.join(ep, 'script/lines.json'));
  const preflight = run('bindirme_kur.py', ep, path.join(root, 'preflight'), '--zamanlama-istege-bagli');
  assert.equal(preflight.status, 1, preflight.stderr);
  assert.match(preflight.stderr, /sembolik bağ.*script\/lines\.json/);
});

test('ffprobe denetimi kare, boyut ve hız farklarını reddeder', () => {
  const result = spawnSync(python, ['-B', '-c', `
import sys
sys.path.insert(0, sys.argv[1])
from katman import akis_dogrula
stream = dict(width=1080, height=1920, nb_read_frames="96", avg_frame_rate="24/1", r_frame_rate="24/1")
akis_dogrula(stream, 96, 1080, 1920, 24)
for key, value in dict(width=720, height=1280, nb_read_frames="95", avg_frame_rate="23/1", r_frame_rate="25/1").items():
    try:
        akis_dogrula(stream | {key: value}, 96, 1080, 1920, 24)
    except ValueError:
        pass
    else:
        raise AssertionError(key)
`, tools], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('uyuşmayan video teslim üretmez, düz alfa finali ve sahne kopyasını ayırır', t => {
  const ffmpeg = (...args) => spawnSync('ffmpeg', ['-v', 'error', ...args], { encoding: 'buffer' });
  if (ffmpeg('-version').error?.code === 'ENOENT') return t.skip('ffmpeg kurulu değil');
  const dir = mkdtempSync(path.join(tmpdir(), 'katman-ffmpeg-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [scene, overlay, final, review] = ['sahne.mp4', 'bindirme.mov', 'final.mp4', 'review.mp4'].map(file => path.join(dir, file));
  for (const [source, codec, file] of [
    ['color=white:s=32x32:r=30', 'libx264', scene],
    ['color=0xff0000@0.5:s=32x32:r=30,format=rgba', 'png', overlay],
  ]) {
    const result = ffmpeg('-f', 'lavfi', '-i', source, '-frames:v', '7', '-c:v', codec, '-threads', '1', file);
    assert.equal(result.status, 0, String(result.stderr));
  }
  for (const [count, size, fps, field] of [
    ['6', '32x32', '30', 'nb_read_frames'],
    ['7', '64x32', '30', 'width'],
    ['7', '32x32', '24', 'avg_frame_rate'],
  ]) {
    const rejected = run('katman.py', 'video', scene, overlay, final, count, size, fps, '--review', review);
    assert.equal(rejected.status, 1, rejected.stderr);
    assert.match(rejected.stderr, new RegExp(field));
    assert.equal(existsSync(final) || existsSync(review), false);
  }
  const composed = run('katman.py', 'video', scene, overlay, final, '7', '32x32', '30', '--review', review);
  assert.equal(composed.status, 0, composed.stderr);
  // The historical full-range grade maps the fixture’s Y=235 to RGB 235.
  for (const [file, expected] of [[final, [245, 118, 118]], [review, [235, 235, 235]]]) {
    const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames',
      '-show_entries', 'stream=codec_name,color_space,color_range,nb_read_frames', '-of', 'json', file], { encoding: 'utf8' });
    assert.equal(probe.status, 0, probe.stderr);
    assert.deepEqual(JSON.parse(probe.stdout).streams[0], {
      codec_name: 'h264', color_range: 'tv', color_space: 'bt709', nb_read_frames: '7',
    });
    const raw = ffmpeg('-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-');
    assert.equal(raw.status, 0, String(raw.stderr));
    for (const [index, value] of expected.entries()) assert.ok(Math.abs(raw.stdout[index] - value) <= 4, JSON.stringify([...raw.stdout.subarray(0, 3)]));
  }
});
