import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function readingIssues({ lines, fps }) {
  return lines.flatMap(line => {
    const need = [...line.text].length / 12 + 1;
    const allotted = line.t1 - line.t0;
    if (allotted < need) return [`${line.id}: görünürlük ${allotted.toFixed(2)} sn, gereken ${need.toFixed(2)} sn`];
    // PA-2 counts the entrance wipe in the allotted interval. Every output
    // frame from the end of the wipe to the handoff must show the full text.
    const first = Math.ceil(line.wipe_t1 * fps);
    const end = Math.ceil(line.t1 * fps);
    const rowsAt = time => window.TEXTS(time).filter(({ id }) => id === line.id || id.startsWith(line.id + ':'));
    const full = rowsAt(line.wipe_t1);
    if (!full.length || full.some(box => box.clipped) || full.map(box => box.text).join(' ') !== line.text.trim().replace(/\s+/gu, ' ')) {
      return [`${line.id}: cümle TEXTS içinde eksik`];
    }
    let frames = 0;
    for (let frame = first; frame < end; frame++) {
      const boxes = rowsAt(frame / fps);
      if (boxes.length === full.length && full.every((row, i) => {
        const box = boxes[i];
        return !box.clipped && row.id === box.id && row.text === box.text &&
          row.x0 === box.x0 && row.x1 === box.x1 && row.y0 === box.y0 && row.y1 === box.y1;
      })) frames++;
    }
    return frames > 0 && frames === end - first ? [] : [`${line.id}: tam görünür ${frames}/${end - first} kare`];
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const dir = process.argv[2];
  const { openDemo, closeServer } = await import(pathToFileURL(path.join(process.env.LIB, 'core/render/page.mjs')));
  const { lines, fps } = JSON.parse(readFileSync(path.join(dir, 'script/lines.json'), 'utf8'));
  const { browser, page } = await openDemo(path.join(dir, 'bindirme.html'), { w: 1080, h: 1920, gl: false });
  try {
    const bad = await page.evaluate(readingIssues, { lines, fps });
    for (const issue of bad) console.error(`readcheck: ${issue}`);
    console.log(`readcheck: ${lines.length} cümle · ${bad.length} ihlal`);
    if (bad.length) process.exitCode = 1;
  } finally {
    await browser.close();
    closeServer();
  }
}
