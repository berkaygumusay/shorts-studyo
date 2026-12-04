import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { timeAt } from '../src/pa-zaman.js';

const TAIL_BEATS = 2;
const required = text => [...text].length / 12 + 1;

export function scheduleFor(narration, timeline, fps) {
  if (narration.template !== 'pa-studyo-1' || timeline.meter !== '4/4' || timeline.beats[0] !== 0 ||
      !timeline.beats.every((t, i, beats) => Number.isFinite(t) && (i === 0 || t > beats[i - 1])) ||
      timeline.downbeats[timeline.bars] !== timeline.dur ||
      !timeline.downbeats.slice(0, timeline.bars + 1).every((t, i) => t === timeline.beats[4 * i])) {
    throw new Error('PA anlatımı veya 4/4 vuruş haritası geçersiz');
  }
  const { ekranlar, lines } = narration;
  if (!/^baslik tarihce (anlam ){2,3}kapanis$/u.test(ekranlar.map(card => card.bolum).join(' ')) ||
      ekranlar.some(card => ![3, 4].includes(card.olcu_sayisi))) throw new Error('PA ekran sırası veya ölçü sayısı geçersiz');
  const last = ekranlar.reduce((sum, card) => sum + card.olcu_sayisi, 0) * 4;
  if (last >= timeline.beats.length || timeline.beats[last] > Math.min(timeline.dur, timeline.vocal_in?.t ?? timeline.dur)) {
    throw new Error('Ekranlar sözsüz giriş segmentine sığmıyor.');
  }

  const lengths = ekranlar.map((_, i) => lines.filter(line => line.card === i + 1)
    .reduce((sum, line) => sum + [...line.text].length, 0));
  const long = ekranlar.flatMap((card, i) => card.olcu_sayisi === 4 ? [i] : []);
  if (long.length > 1 || long.some(i => lengths[i] !== Math.max(...lengths))) {
    throw new Error('Yalnız en uzun metinli ekran dört ölçü sürebilir.');
  }

  let first = 0;
  const scheduled = ekranlar.flatMap(({ bolum, olcu_sayisi }, i) => {
    const rows = lines.filter(line => line.card === i + 1);
    const closing = bolum === 'kapanis';
    if (rows.length < 1 || rows.length > (closing ? 1 : 2)) throw new Error(`Ekran ${i + 1}: cümle sayısı geçersiz`);
    const begin = first;
    first += olcu_sayisi * 4;
    const second = rows.length === 2
      ? Array.from({ length: 2 * (first - begin) }, (_, j) => begin + j / 2)
        .find(index => timeAt(timeline, index) - timeAt(timeline, begin) > required(rows[0].text))
      : undefined;
    return rows.map((line, j) => {
      const index = j === 0 ? begin : second;
      const role = closing ? 'kapanis' : j === 0 ? 'cumle1' : 'cumle2';
      if (index === undefined || line.bar !== Math.floor(index / 4) + 1 || line.beat !== 1 + index % 4 ||
          line.part !== bolum || line.role !== role || line.slot !== 's1') {
        throw new Error(`${line.id}: PA cümle yerleşimi güncel değil veya sığmıyor`);
      }
      const t0 = timeAt(timeline, index);
      const t1 = timeAt(timeline, j === 0 && second !== undefined ? second : first);
      if (t1 - t0 < required(line.text) || line.text.trim().split(/\s+/u).length > 16) {
        throw new Error(`${line.id}: PA okuma bütçesine sığmıyor`);
      }
      return { ...line, t0, t1, wipe_t1: timeAt(timeline, index + 0.5) };
    });
  });
  if (scheduled.length !== lines.length || new Set(scheduled.map(line => line.id)).size !== lines.length) {
    throw new Error('PA cümle kimlikleri veya ekran numaraları geçersiz');
  }
  return {
    fps, dur: timeAt(timeline, last + 1 + TAIL_BEATS), lines: scheduled,
    fade: { t0: timeAt(timeline, last), t1: timeAt(timeline, last + 1), tail_beats: TAIL_BEATS },
  };
}

export function generate(ep) {
  const read = name => JSON.parse(fs.readFileSync(path.join(ep, name), 'utf8'));
  const schedule = scheduleFor(read('script/narration.json'), read('timeline.json'), read('script/kanal.json').profil.kare.fps);
  const dir = fs.mkdtempSync(path.join(ep, 'script/.lines-'));
  try {
    fs.writeFileSync(path.join(dir, 'lines.json'), JSON.stringify(schedule, null, 2) + '\n');
    fs.renameSync(path.join(dir, 'lines.json'), path.join(ep, 'script/lines.json'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return schedule;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  try {
    generate(path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '..')));
  } catch (error) {
    console.error(`gen_lines: ${error.message}`);
    process.exitCode = 1;
  }
}
