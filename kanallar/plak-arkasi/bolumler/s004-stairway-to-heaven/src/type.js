// type.js · the fixed narration block and its künye, drawn in screen space on the overlay canvas.
// The block is a dark slate set in a lead came (the window's own material): x 40–1040, y 1400–1680 on every frame (G3; 2026-11-17, Instagram preview — was 1236–1516).
// The sentence is printed by a band of light that sweeps across the slate in a quarter beat (things appear by being lit):
// ahead of the band the old sentence, behind it the new one.
// The series künye (2026-11-17: no header band at the top any more) is a quiet line along the slate's bottom edge, just above the
// inner gold fillet: centred, small, letter-spaced Cinzel caps in a muted gold (the old header gold at about half its weight).
// Size / inset / gap from script/series.json; the sentences keep ≥ gap px clear of its cap height (rows with their descenders).
export const BLOCK = [40, 1400, 1000, 280], CX = 540, TEXT_Y1 = 1700, CAP_W = 800;
export const FONT = '"IM Fell English"';
export const INK = { cumle1: '#efe4c6', cumle2: '#ecca82', close: '#efe4c6', key: '#f2c766' };
export function setFont(g, size, w = 400) { g.font = `${w} ${size}px ${FONT}`; }
// Lining figures (2026-11-17, batch re-render v2): IM Fell English has only old-style figures (no lnum; "1971" printed with 9 and 7
// descending). Every run of digits in a sentence is set in Cinzel instead (its default figures are lining; the film's carved title face),
// scaled so the figures stand at 97 % of IM Fell's cap height (IM Fell H .676 em, Cinzel figures .714 em → × .92), weight 500 to match
// IM Fell's colour. All sentence measuring and painting goes through these three helpers.
const NUM_K = .92, NUM_W = 500, NUM_RE = /(\d+)/;
const runs = (text) => text.split(NUM_RE).filter(Boolean).map(t => ({ t, num: /^\d+$/.test(t) }));
const runFont = (g, size, num) => { if (num) g.font = `${NUM_W} ${size * NUM_K}px Cinzel`; else setFont(g, size); };
export function measureMixed(g, text, size) {   // → { w, desc } (desc: the deepest ink below the baseline, over all runs)
  let w = 0, desc = 0;
  for (const r of runs(text)) { runFont(g, size, r.num); const m = g.measureText(r.t); w += m.width; desc = Math.max(desc, m.actualBoundingBoxDescent); }
  setFont(g, size); return { w, desc };
}
export function fillMixed(g, text, x, y, size) {
  for (const r of runs(text)) { runFont(g, size, r.num); g.fillText(r.t, x, y); x += g.measureText(r.t).width; }
  setFont(g, size);
}
const lead = (size) => Math.round(size * 1.16);

// the künye's place and box, from script/series.json (place "block-bottom": baseline = the block's bottom edge − inset)
export function kunyeLayout(g, text, ser) {
  if (!ser || ser.place !== 'block-bottom' || 'y' in ser || !ser.block || BLOCK.some((v, i) => v !== ser.block[i])) throw new Error('script/series.json: the künye must be place "block-bottom" on this block (re-run tools/gen_lines.mjs)');
  const K = { text, size: ser.size, gap: ser.gap, y: BLOCK[1] + BLOCK[3] - ser.inset, ls: 4 };
  g.save(); g.font = `600 ${K.size}px Cinzel`; g.letterSpacing = K.ls + 'px'; g.textBaseline = 'alphabetic'; const m = g.measureText(text); g.restore();
  K.w = m.width - K.ls; K.cap = K.y - m.actualBoundingBoxAscent;
  K.box = [CX - K.w / 2, K.cap, CX + K.w / 2, K.y + Math.max(0, m.actualBoundingBoxDescent)];
  if (K.box[0] < 60 || K.box[2] > 940 || K.box[3] > TEXT_Y1) throw new Error(`künye ${K.box.map(Math.round)}: outside the safe area`);
  return K;
}
export function drawKunye(g, K) {
  g.font = `600 ${K.size}px Cinzel`; g.letterSpacing = K.ls + 'px'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const gr = g.createLinearGradient(0, K.cap, 0, K.y); gr.addColorStop(0, '#8d7b55'); gr.addColorStop(1, '#725329');   // #f2d28a → #c08a3a at 55 % on the slate
  g.fillStyle = gr; g.fillText(K.text, CX + K.ls / 2, K.y);
  g.letterSpacing = '0px';
}
// layout every sentence once: rows centred on x 540, inside the block, inside the safe area; one size for all (≥ 54 px).
// kunye (from kunyeLayout): the lowest row's ink, descenders included, must end ≥ kunye.gap px above its cap height; if a sentence
// would not, the one centre line of all sentences moves up just enough (lift), and a row that then leaves the block stops the film.
export function layoutSentences(g, sents, kunye, { minSize = 54, maxSize = 58, closeSize = 84 } = {}) {
  let SIZE = 0;
  const rowW = (t, size) => measureMixed(g, t, size).w;
  for (let size = maxSize; size >= minSize && !SIZE; size--) if (!sents.some(L => L.kind !== 'close' && L.rows.some(r => rowW(r.text, size) > CAP_W))) SIZE = size;
  const widest = Math.max(...sents.filter(L => L.kind !== 'close').flatMap(L => L.rows.map(r => rowW(r.text, minSize))));
  if (!SIZE) throw new Error(`narration: a row does not fit ${CAP_W} px at ${minSize} px (widest ${widest.toFixed(0)} px). The text is not changed here.`);
  let MIDY = BLOCK[1] + BLOCK[3] / 2;
  const rowY1 = kunye.cap - kunye.gap;                         // the lowest row's ink ends here at the latest
  const inkLow = (L) => Math.max(...L.rows.map(r => Math.max(r.box[3], r.y + r.desc)));
  const place = (L) => {
    const size = L.size; setFont(g, size);
    const n = L.rows.length, y0 = MIDY - (n - 1) * lead(size) / 2 + size * .3;
    L.rows.forEach((r, j) => {
      const m = measureMixed(g, r.text, size); r.w = m.w; r.desc = m.desc; r.x = CX - r.w / 2; r.y = y0 + j * lead(size);
      if (r.key) { const q = r.text.indexOf(r.key); if (q < 0) throw new Error(`${L.id}: key not in row`); r.pre = r.text.slice(0, q); r.post = r.text.slice(q + r.key.length); r.wPre = measureMixed(g, r.pre, size).w; r.wKey = measureMixed(g, r.key, size).w; }
      r.box = [r.x, r.y - size * .72, r.x + r.w, r.y + size * .24];
    });
    L.box = [Math.min(...L.rows.map(r => r.box[0])), L.rows[0].box[1], Math.max(...L.rows.map(r => r.box[2])), L.rows[n - 1].box[3]];
  };
  for (const L of sents) {
    let size = SIZE;
    if (L.kind === 'close') { size = closeSize; while (size > SIZE && rowW(L.rows[0].text, size) > CAP_W) size -= 2; }
    L.size = size; place(L);
  }
  const lift = Math.max(0, Math.ceil(Math.max(...sents.map(inkLow)) - rowY1));
  if (lift) { MIDY -= lift; sents.forEach(place); }
  for (const L of sents) for (const r of L.rows)
    if (r.box[0] < 60 || r.box[2] > 940 || Math.max(r.box[3], r.y + r.desc) > rowY1 || r.box[1] < BLOCK[1] + 10) throw new Error(`${L.id}: a row is outside the block / safe area, or closer than ${kunye.gap} px to the künye (cap ${kunye.cap.toFixed(1)}) ${r.box.map(Math.round)}`);
  const low = sents.reduce((a, L) => inkLow(L) > inkLow(a) ? L : a);
  const top = sents.reduce((a, L) => L.box[1] < a.box[1] ? L : a);
  return { SIZE, widest, lift, mid: MIDY, clear: +(kunye.cap - inkLow(low)).toFixed(1), lowest: low.id, highest: top.id, top: +top.box[1].toFixed(1) };
}
export function slate(g) {
  const [x, y, w, h] = BLOCK, gr = g.createLinearGradient(x, y, x + w * .3, y + h);
  gr.addColorStop(0, '#16141a'); gr.addColorStop(1, '#0c0b0e'); g.fillStyle = gr; g.fillRect(x, y, w, h);
  // the came: a dark lead frame with its pale flange, solder at the corners
  g.strokeStyle = '#26282d'; g.lineWidth = 10; g.strokeRect(x + 5, y + 5, w - 10, h - 10);
  g.strokeStyle = 'rgba(150,158,170,.35)'; g.lineWidth = 1.6; g.strokeRect(x + 5, y + 5, w - 10, h - 10);
  g.strokeStyle = 'rgba(214,170,84,.45)'; g.lineWidth = 1.2; g.strokeRect(x + 16, y + 16, w - 32, h - 32);
  for (const [cx, cy] of [[x + 5, y + 5], [x + w - 5, y + 5], [x + 5, y + h - 5], [x + w - 5, y + h - 5]]) { g.fillStyle = '#2c2e33'; g.beginPath(); g.ellipse(cx, cy, 9, 8, .4, 0, 7); g.fill(); g.fillStyle = 'rgba(160,168,178,.35)'; g.beginPath(); g.arc(cx - 2, cy - 2.5, 3, 0, 7); g.fill(); }
}
export function paintSentence(g, L) {
  setFont(g, L.size); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  for (const r of L.rows) {
    g.fillStyle = 'rgba(0,0,0,.6)'; fillMixed(g, r.text, r.x + 2, r.y + 3, L.size);
    if (!r.key) { g.fillStyle = INK[L.kind]; fillMixed(g, r.text, r.x, r.y, L.size); continue; }
    g.fillStyle = INK[L.kind]; fillMixed(g, r.pre, r.x, r.y, L.size); fillMixed(g, r.post, r.x + r.wPre + r.wKey, r.y, L.size);
    g.fillStyle = INK.key; fillMixed(g, r.key, r.x + r.wPre, r.y, L.size);
  }
}
// pc 0..1: the light band position (0 = just starting at the left edge, 1 = passed); old = the sentence it replaces (or null)
export function drawBlock(g, cur, old, pc) {
  slate(g);
  if (!cur) return;
  if (pc >= 1) { paintSentence(g, cur); return; }
  const [x, y, w, h] = BLOCK, e = pc * pc * (3 - 2 * pc), bx = x - 40 + (w + 80) * e;
  if (old) { g.save(); g.beginPath(); g.rect(bx, y, x + w - bx, h); g.clip(); paintSentence(g, old); g.restore(); }
  g.save(); g.beginPath(); g.rect(x, y, bx - x, h); g.clip(); paintSentence(g, cur); g.restore();
  const gr = g.createLinearGradient(bx - 70, 0, bx + 24, 0);   // the band of light passing over the slate
  gr.addColorStop(0, 'rgba(255,226,160,0)'); gr.addColorStop(.75, `rgba(255,232,180,${.32 * (1 - e * .5)})`); gr.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = gr; g.fillRect(Math.max(x + 10, bx - 70), y + 10, Math.min(94, bx + 24 - Math.max(x + 10, bx - 70)), h - 20);
}
