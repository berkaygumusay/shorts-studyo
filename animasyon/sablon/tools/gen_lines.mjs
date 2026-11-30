// Build the reading or voice schedule from episode-local inputs.
import { createHash } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { makeSchedule } from '../src/plan.mjs';

function main(ep) {
  const read = (file) => readFileSync(resolve(ep, file));
  const json = (file) => JSON.parse(read(file));
  const optional = (file) => {
    try {
      return json(file);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return undefined;
    }
  };
  const raw = read('script/narration.json');
  const approval = optional('script/onay.json');
  if (approval === undefined) {
    console.error('GEN: metin onaysız (yalnız deneme)');
  } else if (approval?.narration_sha256 !== createHash('sha256').update(raw).digest('hex')) {
    throw new Error('metin onaydan sonra değişmiş');
  }
  const durations = optional('audio/voice/dur.json');
  if (durations !== undefined && (!durations || typeof durations !== 'object' || Array.isArray(durations))) {
    throw new Error('klip süreleri geçersiz');
  }
  const result = makeSchedule(JSON.parse(raw), json('script/kanal.json').profil, durations ?? null,
    durations === undefined ? null : json('audio/voice/words.json'));
  const output = resolve(ep, 'script/lines.json');
  const pending = `${output}.${process.pid}.tmp`;
  writeFileSync(pending, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  try {
    renameSync(pending, output);
  } finally {
    rmSync(pending, { force: true });
  }
  console.log(`lines.json: ${result.lines.length} satır · ${result.dur} sn · ${result.mode}`);
}

const args = process.argv.slice(2);
if (args.length > 1 || args[0]?.startsWith('-')) {
  console.error('Kullanım: node tools/gen_lines.mjs [EP]');
  process.exitCode = 2;
} else {
  try {
    main(args[0] || fileURLToPath(new URL('..', import.meta.url)));
  } catch (error) {
    console.error(`GEN: ${error.message}`);
    process.exitCode = 1;
  }
}
