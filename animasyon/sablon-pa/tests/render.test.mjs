import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { facts, placement, root, timeline } from './fikstur.mjs';
import { scheduleFor } from '../tools/gen_lines.mjs';

const repo = fileURLToPath(root);
const lib = path.join(repo, 'animasyon/lemo-opuscar');
const python = path.join(lib, '.venv/bin/python');
test('PA 999 gerçek sessiz render', { skip: process.env.PA_RENDER_TEST !== '1', timeout: 900_000 }, async () => {
  const ep = fs.mkdtempSync(path.join(os.tmpdir(), 'pa-render-'));
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(path.join(ep, file)), { recursive: true });
    fs.writeFileSync(path.join(ep, file), JSON.stringify(value));
  };
  const env = { ...process.env, PA_DEPO: repo, LIB: lib, DENEME: '1', PYTHONDONTWRITEBYTECODE: '1' };
  const tool = (code, ...args) => execFileSync(python, ['-B', '-c', code, path.join(repo, 'animasyon/araclar'), ...args], { env });
  try {
    tool('import sys; from pathlib import Path; sys.path.insert(0, sys.argv[1]); from pa_sablon import sablon_kopyala; sablon_kopyala(Path(sys.argv[2]))', ep);
    const profil = 'animasyon/profiller/reels-tr.json';
    write('bolum.json', { profil, sarki: { ad: 'Stairway to Heaven', sanatci: 'Led Zeppelin', yil: 1971 } });
    write('script/kanal.json', { profil: JSON.parse(fs.readFileSync(path.join(repo, profil))) });
    write('script/narration.json', placement.narration);
    write('timeline.json', timeline);
    write('research/facts.json', facts);
    write('script/kunye.json', { yayin_no: 999 });
    write('stil/secim.json', { id: 'vitraj', ad: 'Vitray', lemo_stil: 'engraving', yazi_tipi: 'IM Fell English',
      palet: { zemin: '#191724', murekkep: '#fff0ca', vurgu: '#dc9258' } });
    execFileSync('/bin/sh', [path.join(ep, 'build.sh')], { env, cwd: ep, stdio: 'inherit', timeout: 850_000 });
    const streams = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json',
      path.join(ep, 'publish/final.mp4')], { encoding: 'utf8' })).streams;
    assert.equal(streams.length, 1);
    const video = streams[0];
    assert.equal(video.nb_read_frames, String(Math.round(scheduleFor(placement.narration, timeline, 30).dur * 30)));
    assert.deepEqual([video.width, video.height, video.r_frame_rate], [1080, 1920, '30/1']);
    for (const alt of ['review/contact.jpg', 'publish/cover.jpg']) assert.ok(fs.statSync(path.join(ep, alt)).size > 0);

    const overlay = path.join(ep, 'overlay');
    tool('import sys; from pathlib import Path; sys.path.insert(0, sys.argv[1]); from pa_sablon import pa_bindirme_kur; pa_bindirme_kur(*map(Path, sys.argv[2:]))', ep, overlay);
    const { openDemo, closeServer } = await import(new URL('animasyon/lemo-opuscar/core/render/page.mjs', root));
    const { browser, page } = await openDemo(path.join(overlay, 'bindirme.html'), { w: 1080, h: 1920, gl: false });
    try {
      assert.equal(await page.evaluate(() => window.TEXTS(1).find(box => box.id === 'sig').text), 'PLAK ARKASI · No. 999');
      const { lines } = scheduleFor(placement.narration, timeline, 30);
      for (const index of [1, 2]) { // Cümle ve ekran değişimi.
        const [old, next] = lines.slice(index - 1, index + 1);
        const frames = await page.evaluate(next => [next.t0, (next.t0 + next.wipe_t1) / 2, next.wipe_t1]
          .map(time => window.TEXTS(time).filter(box => box.id !== 'sig')), next);
        const ids = boxes => [...new Set(boxes.map(box => box.id.split(':')[0]))];
        assert.deepEqual(ids(frames[0]), [old.id]);
        assert.deepEqual(ids(frames[1]), [old.id, next.id]);
        assert.ok(frames[1].filter(box => box.id.split(':')[0] === old.id).every(box => box.x0 >= 540 - 1e-6));
        assert.ok(frames[1].filter(box => box.id.split(':')[0] === next.id).every(box => box.x1 <= 540 + 1e-6));
        assert.deepEqual(ids(frames[2]), [next.id]);
      }
      const closing = lines.at(-1);
      const rows = await page.evaluate(t => window.TEXTS(t).filter(box => box.id !== 'sig').map(box => box.text), closing.t1 - 0.05);
      assert.ok(rows.length > 1 && rows.every(text => !/^m[ıiuü]\S*$/iu.test(text.trim())), rows.join(' | '));
    } finally {
      await browser.close();
      closeServer();
    }
  } finally {
    fs.rmSync(ep, { recursive: true, force: true });
  }
});
