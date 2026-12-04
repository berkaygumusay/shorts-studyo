export async function paFonts(family) {
  const response = await fetch('fonts/izinli.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('PA izinli yazı tipi kaydı okunamadı');
  const fonts = await response.json();
  if (!Object.hasOwn(fonts, family)) throw new Error(`PA yazı tipi izinli değil: ${family}`);
  await Promise.all(Object.entries(fonts).map(async ([name, { asset, weight }]) => {
    const face = new FontFace(name, `url(fonts/${asset})`, { weight });
    await face.load();
    document.fonts.add(face);
  }));
  await document.fonts.ready;
}

export function textRuns(text, family, size, weight = 400) {
  return (family === 'IM Fell English' ? text.split(/([0-9]+)/u) : [text]).filter(Boolean).map(value => ({
    text: value,
    font: family === 'IM Fell English' && /^[0-9]+$/u.test(value)
      ? `500 ${size * 0.92}px "Cinzel"`
      : `${weight} ${size}px "${family}"`,
  }));
}

export function measure(g, text, family, size, spacing = 0) {
  const runs = textRuns(text, family, size);
  let width = 0, left = Infinity, right = -Infinity, ascent = 0, descent = 0;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.letterSpacing = `${spacing}px`;
  for (const run of runs) {
    g.font = run.font;
    const m = g.measureText(run.text);
    run.offset = width;
    left = Math.min(left, width - m.actualBoundingBoxLeft);
    right = Math.max(right, width + m.actualBoundingBoxRight);
    width += m.width;
    ascent = Math.max(ascent, m.actualBoundingBoxAscent);
    descent = Math.max(descent, m.actualBoundingBoxDescent);
  }
  return { text, runs, spacing, width: Math.max(width - spacing, right) - Math.min(0, left),
    left: Math.min(0, left), ascent, descent };
}

function rowAt(row, cx, baseline) {
  return { ...row, x: cx - row.width / 2 - row.left, baseline,
    x0: cx - row.width / 2, x1: cx + row.width / 2, y0: baseline - row.ascent, y1: baseline + row.descent };
}

export function drawRow(g, row) {
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.letterSpacing = `${row.spacing}px`;
  for (const run of row.runs) {
    g.font = run.font;
    g.fillText(run.text, row.x + run.offset, row.baseline);
  }
  g.letterSpacing = '0px';
}

// Türkçe soru eki (ayrı yazılan mı/mi/mu/mü ve kişi, zaman ekli biçimleri) önceki kelimeden kopmaz.
const V = '[ıiuü]';
const SORU_EKI = new RegExp(`^m${V}(?:y?${V}m|y?${V}z|s${V}n(?:${V}z)?|d${V}r(?:lar|ler)?`
  + `|yd${V}(?:m|n|k|n${V}z|lar|ler)?|ym${V}ş(?:${V}m|s${V}n|${V}z|s${V}n${V}z|lar|ler)?|ysa|yse)?`
  + '[?!.,;:…»”"\'’)]*$', 'iu');
const KISA_SON = 4;

export function kelimeler(text) {
  const words = [];
  for (const word of text.trim().split(/\s+/u).filter(Boolean)) {
    if (words.length && SORU_EKI.test(word)) words[words.length - 1] = `${words.at(-1)} ${word}`;
    else words.push(word);
  }
  return words;
}

function layoutAtSize(g, { id, text }, family, bounds, size, spacing, maxRows) {
  const { x0, x1, y0, y1 } = bounds;
  const fits = line => measure(g, line.join(' '), family, size, spacing).width <= x1 - x0;
  const lines = [];
  let current = [];
  for (const word of kelimeler(text)) {
    if (current.length && !fits([...current, word])) {
      lines.push(current);
      current = [word];
    } else {
      current.push(word);
    }
  }
  lines.push(current);
  // Son satırda tek kısa kelime kalırsa önceki satırdan bir kelime aşağı alınır; genişlik korunmazsa vazgeçilir.
  const last = lines.at(-1), prev = lines.at(-2);
  if (prev?.length > 1 && last.length === 1 && [...last[0].replace(/[^\p{L}\p{N}]/gu, '')].length <= KISA_SON) {
    const moved = [prev.at(-1), ...last];
    if (fits(moved)) lines.splice(-2, 2, prev.slice(0, -1), moved);
  }
  const rows = lines.map(line => measure(g, line.join(' '), family, size, spacing));
  const leading = rows.slice(1).map((row, i) => Math.max(size * 0.76, rows[i].descent + row.ascent + 4));
  const height = rows[0].ascent + leading.reduce((sum, gap) => sum + gap, 0) + rows.at(-1).descent;
  if (rows.length > maxRows || height > y1 - y0 || rows.some(row => row.width > x1 - x0)) return;
  let baseline = (y0 + y1 - height) / 2 + rows[0].ascent;
  return { id, text, size, rows: rows.map((row, i) => {
    if (i > 0) baseline += leading[i - 1];
    return rowAt(row, (x0 + x1) / 2, baseline);
  }) };
}

function fitGroup(g, lines, family, bounds, { min, max, spacing = 0, maxRows = 3 }) {
  let blocked = lines[0];
  for (let size = max; size >= min; size--) {
    const layouts = lines.map(line => layoutAtSize(g, line, family, bounds, size, spacing, maxRows));
    const missing = layouts.indexOf(undefined);
    if (missing < 0) return layouts;
    blocked = lines[missing];
  }
  throw new Error(`${blocked.id}: metin ${min}–${max} px ve en çok ${maxRows} satırla güvenli alana sığmıyor`);
}

export function fitText(g, id, text, family, bounds, options) {
  return fitGroup(g, [{ id, text }], family, bounds, options)[0];
}

export function blockLayout(g, groups, header, number, family) {
  const [x, y, w, h] = header.block;
  const cx = (60 + 940) / 2;
  const signature = `PLAK ARKASI · No. ${String(number).padStart(3, '0')}`;
  const sig = rowAt(measure(g, signature, family, header.size, 4), cx, y + h - header.inset);
  if (sig.x0 < Math.max(x, 60) || sig.x1 > Math.min(x + w, 940) || sig.y0 < y || sig.y1 > y + h) {
    throw new Error('künye güvenli alana veya bloğa sığmıyor');
  }
  const bounds = { x0: 60, x1: 940, y0: y + 10, y1: sig.y0 - header.gap };
  const layouts = groups.map(lines => {
    const sizes = lines[0].role === 'kapanis' ? { min: 80, max: 84 } : { min: 54, max: 64 };
    return fitGroup(g, lines, family, bounds, sizes).map((layout, i) => ({ ...lines[i], ...layout }));
  });
  return { layouts, sig, signature };
}
