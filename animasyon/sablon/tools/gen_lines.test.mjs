import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('./gen_lines.mjs', import.meta.url));

function fixture(t, { max = 59, fps = 30, lines = [{ id: 'intro', text: 'Here we go.', facts: [] },
  { id: 'end', text: 'One two three four five six.', facts: [] }] } = {}) {
  const ep = mkdtempSync(join(tmpdir(), 'bid-schedule-'));
  t.after(() => rmSync(ep, { recursive: true, force: true }));
  const write = (name, data) => {
    const file = join(ep, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(data));
  };
  write('script/kanal.json', { profil: { kare: { fps, azami_sure_sn: max } } });
  write('script/narration.json', { baslik: 'Fixture', lines });
  const approve = () => {
    const say = join(ep, 'script/say.json');
    const digest = createHash('sha256').update(readFileSync(join(ep, 'script/narration.json')))
      .update(Buffer.from([0])).update(existsSync(say) ? readFileSync(say) : Buffer.alloc(0)).digest('hex');
    write('script/onay.json', { metin_sha256: digest, onaylayan: 'Test', tarih: '2026-11-30' });
    return digest;
  };
  const voice = (durations) => {
    write('audio/voice/dur.json', durations);
    write('audio/voice/kaynak.json', { metin_sha256: approve() });
    for (const id of Object.keys(durations)) writeFileSync(join(ep, `audio/voice/${id}.wav`), '');
  };
  return { write, approve, voice, ep, run: () => spawnSync(process.execPath, [script, ep], { encoding: 'utf8' }),
    schedule: () => JSON.parse(readFileSync(join(ep, 'script/lines.json'), 'utf8')) };
}

test('reading schedule puts the hook on frame 3 and snaps every display time to frames', (t) => {
  const f = fixture(t);
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /GEN: metin onaysız \(yalnız deneme\)/);
  const { lines, fade, dur } = f.schedule();
  assert.equal(lines[0].t0, 0.1);
  assert.equal(lines[0].t1, 52 / 30);
  assert.equal(lines[1].t0, lines[0].t1);
  assert.equal(lines[1].t1, 134 / 30);
  assert.equal(fade.t0, lines[1].t1);
  assert.ok(Math.abs(fade.t1 - fade.t0 - 1) < 1e-9);
  assert.ok(Math.abs(dur - fade.t1 - 2) < 1e-9);
  for (const time of [...lines.flatMap(({ t0, t1 }) => [t0, t1]), fade.t0, fade.t1, dur]) {
    assert.ok(Math.abs(time * 30 - Math.round(time * 30)) < 1e-9);
  }
});

test('duration limit emits GEN and exits 1', (t) => {
  const result = fixture(t, { max: 5 }).run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /GEN: süre [\d.]+ sn > azami 5/);
});

test('changed narration fails approval even in a trial', (t) => {
  const f = fixture(t);
  f.write('script/onay.json', { metin_sha256: 'wrong', onaylayan: 'Test', tarih: '2026-11-30' });
  const result = f.run();
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim(), 'GEN: metin onaydan sonra değişmiş');
});

test('voice schedule aligns word lead and rounds up the previous clip end plus the gap', (t) => {
  const f = fixture(t);
  f.voice({ intro: 0.73, end: 1 });
  f.write('audio/voice/words.json', { intro: [{ start: 1 / 30 }], end: [{ start: 2 / 30 }] });
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  const { lines } = f.schedule();
  assert.equal(lines[0].t0, 0.1);
  assert.ok(Math.abs(lines[0].voice_at - 2 / 30) < 1e-9);
  assert.equal(lines[0].lead, 1 / 30);
  assert.equal(lines[1].t0, 29 / 30);
  assert.equal(lines[0].t1, lines[1].t0);
  assert.ok(Math.abs(lines[1].voice_at - 27 / 30) < 1e-9);
  assert.equal(lines[1].t1, 2.5);
});

test('a frame grid too coarse for the opening reports the late hook', (t) => {
  const result = fixture(t, { fps: 2 }).run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /GEN: kanca geç \(t0 0.5 > 0.2\)/);
});

test('impossible clip placement is rejected before any render', (t) => {
  const f = fixture(t);
  f.voice({ intro: 1, end: 1 });
  f.write('audio/voice/words.json', { intro: [{ start: 0.12 }], end: [{ start: 0 }] });
  let result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /GEN: klip zamanları çakışıyor: intro/);

  f.write('audio/voice/words.json', { intro: [{ start: 0.02 }], end: [{ start: 0.25 }] });
  result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /GEN: klip zamanları çakışıyor: end/);
});

test('voice timing rejects missing provenance, edited pronunciation, and mismatched WAV ids', (t) => {
  const f = fixture(t);
  f.voice({ intro: 1, end: 1 });
  const expectRejected = () => {
    const result = f.run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /GEN: ses metinle uyuşmuyor \(.*\) — tts_cartesia.py ile yeniden üret/);
    assert.equal(existsSync(join(f.ep, 'script/lines.json')), false);
  };
  rmSync(join(f.ep, 'audio/voice/kaynak.json'));
  expectRejected();
  f.write('script/say.json', { intro: 'Here we go' });
  f.voice({ intro: 1, end: 1 });
  f.write('script/say.json', { intro: 'Here we go again' });
  expectRejected();
  f.voice({ intro: 1, end: 1 });
  writeFileSync(join(f.ep, 'audio/voice/extra.wav'), '');
  expectRejected();
  rmSync(join(f.ep, 'audio/voice/extra.wav'));
  rmSync(join(f.ep, 'audio/voice/end.wav'));
  expectRejected();
});

test('reading mode rejects the old approval schema and an empty approver', (t) => {
  const f = fixture(t);
  const digest = f.approve();
  f.write('script/onay.json', { narration_sha256: digest, onaylayan: 'Test', tarih: '2026-11-30' });
  let result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /eski onay şeması/);
  f.write('script/onay.json', { metin_sha256: digest, onaylayan: ' ', tarih: '2026-11-30' });
  result = f.run();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /onaylayan/);
});
