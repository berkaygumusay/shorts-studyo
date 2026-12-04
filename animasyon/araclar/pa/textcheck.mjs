// Güvenli alan + metin çakışması kontrolü. Kullanım (LIB içinden değil, her yerden):
//   node tools/textcheck.mjs <bölüm klasörü> [--step 0.1]
// window.TEXTS(t) kutularını okur. pass:true olmayan her metin: x0 ≥ 60, x1 ≤ 940, y0 ≥ 180, y1 ≤ 1700 (pass yalnız güvenli alandan muaf).
// (2026-11-17: güvenli alan y 260–1500'den y 180–1700'e; anlatım bloğu y 1400–1680 — Instagram önizlemesine göre, kullanıcı onayı.)
// Aynı anda görünen iki metin kutusu (pass dahil) üst üste binerse (4 px pay) çakışma sayılır.
// Stüdyo bindirmesinde her çıktı karesinde tek cümle görünür. Yarım vuruşluk silmede komşu iki cümleye izin verilir.
// Seri künyesi (2026-11-17'den beri üstte şerit yok; künye anlatım bloğunun içinde, alt kenarında): bölümde script/series.json varsa
// (header.place 'block-bottom'), id 'sig' kutusu her karede header.block içinde olmalı ve aynı anda görünen, onunla yatayda kesişen ve
// blokta onun üstünde duran her pass olmayan metin kutusunun alt kenarı künyenin üst kenarından en az header.gap px yukarıda bitmeli (KUNYE).
// series.json yoksa (giriş sayfaları) bu kural atlanır; series.json eski biçimdeyse (place yok / y var) kontrol çalışmaz (çıkış 2).
// Ayrıca metin alanı oranı raporlanır (kutuların toplam alanı / kare alanı; ortalama ve en yüksek; bilgi amaçlı, hata değil). Çıkış: 0 temiz, 1 hata var, 2 çalışmadı.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Tek kaynak: animasyon/profiller/reels-tr.json > metin (test_pa_profil.py bu satırı okur).
const SAFE = { x0: 60, x1: 940, y0: 180, y1: 1700 };
const FILM_SAFE = SAFE;
// Kapak: 3:4 kırpmada başlık bandı (PA-3).
const COVER_SAFE = { x0: 60, x1: 1020, y0: 290, y1: 1680 };

export function checkTexts({ step, SAFE, PAD, KUN, cover, schedule }) {
  if (typeof window.TEXTS !== 'function') return { none: true };
  const safe = {}, over = {}, kun = {}; let areaSum = 0, areaMax = 0, n = 0, kunSeen = 0, kunMin = Infinity;
  const ids = new Set(schedule?.lines.map(line => line.id));
  const sentenceId = box => box.id.split(':')[0];
  const count = schedule ? Math.round(window.DUR * schedule.fps) : Math.floor((cover ? 0 : window.DUR) / step) + 1;
  for (let frame = 0; frame < count; frame++) {
    const t = schedule ? frame / schedule.fps : frame * step;
    window.render(t);
    const bx = window.TEXTS(t) || [];
    const ar = bx.reduce((s, b) => s + Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0), 0) / (1080 * 1920);
    areaSum += ar; areaMax = Math.max(areaMax, ar); n++;
    for (const b of bx) if (!b.pass && (b.x0 < SAFE.x0 || b.x1 > SAFE.x1 || b.y0 < SAFE.y0 || b.y1 > SAFE.y1))
      safe[b.id] ??= { id: b.id, t: +t.toFixed(2), box: [b.x0, b.y0, b.x1, b.y1].map(Math.round) };
    for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) {
      const a = bx[i], c = bx[j];
      if (a.x0 < c.x1 - PAD && c.x0 < a.x1 - PAD && a.y0 < c.y1 - PAD && c.y0 < a.y1 - PAD) over[a.id + ' × ' + c.id] ??= +t.toFixed(2);
    }
    const k = KUN && bx.find(b => b.id === 'sig');
    const sentences = bx.filter(box => ids.has(sentenceId(box)));
    if (schedule) {
      const index = schedule.lines.findLastIndex(line => line.t0 <= t);
      const current = schedule.lines[index];
      const previous = schedule.lines[index - 1];
      const allowed = new Set();
      const active = current && t < current.t1;
      if (active) {
        allowed.add(current.id);
        if (t < current.wipe_t1 && previous?.t1 === current.t0) allowed.add(previous.id);
      }
      const visible = [...new Set(sentences.map(sentenceId))];
      if (visible.some(id => !allowed.has(id))) over[`anlatım: ${visible.join(' × ')}`] ??= +t.toFixed(2);
      if (!k && (active || sentences.length)) kun['sig eksik'] ??= { t: +t.toFixed(2), box: [] };
    }
    if (k) {
      kunSeen++;
      const [x, y, w, h] = KUN.block;
      if (k.x0 < x || k.x1 > x + w || k.y0 < y || k.y1 > y + h) kun['sig blokta değil'] ??= { t: +t.toFixed(2), box: [k.x0, k.y0, k.x1, k.y1].map(Math.round) };
      for (const b of schedule ? sentences : bx) {
        if (!schedule && (b === k || b.pass || b.x1 <= k.x0 || b.x0 >= k.x1 || b.y0 < y || b.y0 >= k.y0)) continue;
        const d = k.y0 - b.y1; kunMin = Math.min(kunMin, d);
        if (schedule && b.y0 < y + 10 - 1e-6) kun[b.id + ' blok üst sınırını aşıyor'] ??= { t: +t.toFixed(2), box: [b.x0, b.y0, b.x1, b.y1].map(Math.round) };
        if (d < KUN.gap - (schedule ? 1e-6 : 0)) kun[b.id + ' künyeye ' + d.toFixed(1) + ' px'] ??= { t: +t.toFixed(2), box: [b.x0, b.y0, b.x1, b.y1].map(Math.round) };
      }
    }
  }
  return { safe: Object.values(safe), over: Object.entries(over), kun: Object.entries(kun), kunSeen, kunMin, area: { mean: areaSum / n, max: areaMax } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const LIB = process.env.LIB || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../lemo-opuscar');
  const { openDemo, closeServer } = await import(path.join(LIB, 'core/render/page.mjs'));
  const args = process.argv.slice(2), dir = path.resolve(args[0] || '.');
  const step = +(args[args.indexOf('--step') + 1] || 0.1) || 0.1;
  const cover = args.includes('--kapak');
  const overlay = args.includes('--bindirme');
  const SAFE = cover ? COVER_SAFE : FILM_SAFE;
  const entry = cover ? path.join(dir, 'bindirme-kapak.html') : overlay ? path.join(dir, 'bindirme.html') : dir;
  const schedule = overlay && !cover ? JSON.parse(fs.readFileSync(path.join(dir, 'script/lines.json'), 'utf8')) : null;
  const series = path.join(dir, 'script/series.json');
  let KUN = null;
  if (fs.existsSync(series)) {
    const h = JSON.parse(fs.readFileSync(series, 'utf8')).header || {};
    if (h.place !== 'block-bottom' || 'y' in h || !Array.isArray(h.block) || !(h.gap > 0)) { console.log('script/series.json: künye biçimi eski ya da eksik (place "block-bottom", block, gap bekleniyor) — tools/gen_lines.mjs çalıştırın'); process.exit(2); }
    if (!cover) KUN = { block: h.block, gap: h.gap };
  }
  const { browser, page } = await openDemo(entry, { w: 1080, h: 1920, gl: false });
  let r;
  try {
    r = await page.evaluate(checkTexts, { step, SAFE, PAD: 4, KUN, cover, schedule });
  } finally {
    await browser.close();
    closeServer();
  }
  if (r.none) { console.log('window.TEXTS yok'); process.exit(2); }
  for (const s of r.safe) console.log(`SAFE  ${s.id} t=${s.t} kutu=${s.box}`);
  for (const [k, t] of r.over) console.log(`OVER  ${k} t=${t}`);
  for (const [k, v] of r.kun) console.log(`KUNYE ${k} t=${v.t} kutu=${v.box}`);
  if (KUN) console.log(r.kunSeen ? `künye: ${r.kunSeen} karede, blokta; cümle kutusu ile en az ${Number.isFinite(r.kunMin) ? r.kunMin.toFixed(1) : '—'} px (kural ≥ ${KUN.gap})` : 'künye (sig) TEXTS\'te hiç görünmedi');
  console.log(`metin alanı: ortalama %${(r.area.mean * 100).toFixed(1)} · en yüksek %${(r.area.max * 100).toFixed(1)} (kare alanına oran)`);
  console.log(`güvenli alan ihlali: ${r.safe.length} · çakışma: ${r.over.length}${KUN ? ` · künye ihlali: ${r.kun.length}` : ''}`);
  process.exitCode = r.safe.length || r.over.length || r.kun.length || (KUN && !r.kunSeen) ? 1 : 0;
}
