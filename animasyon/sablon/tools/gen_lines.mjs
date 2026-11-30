// Build the reading or voice schedule from episode-local inputs.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { makeSchedule } from '../src/plan.mjs';

function isoDate(value) {
  const parts = typeof value === 'string' && value.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?(?:Z|[+-](\d{2}):?(\d{2}))?)?$/u,
  );
  if (!parts || parts[0] !== value) return false;
  const [year, month, day, hour, minute, second, offsetHour, offsetMinute] =
    parts.slice(1).map((part) => Number(part ?? 0));
  const calendar = new Date(`${parts[1]}-${parts[2]}-${parts[3]}T00:00:00Z`);
  return year > 0 && calendar.getUTCMonth() + 1 === month && calendar.getUTCDate() === day
    && hour < 24 && minute < 60 && second < 60 && offsetHour < 24 && offsetMinute < 60;
}

function approvalIssue(raw, digest) {
  if (raw === undefined) return 'onay.json yok';
  let approval;
  try {
    approval = JSON.parse(raw);
  } catch {
    return 'onay.json okunamadı';
  }
  if (!approval || typeof approval !== 'object' || Array.isArray(approval)) return 'onay.json nesne olmalı';
  if (Object.hasOwn(approval, 'narration_sha256')) {
    return 'eski onay şeması: narration_sha256 geçersiz, metin_sha256 gerekli';
  }
  if (typeof approval.onaylayan !== 'string' || !approval.onaylayan.trim()) return 'onaylayan boş veya geçersiz';
  if (!isoDate(approval.tarih)) return 'tarih geçerli bir ISO 8601 değeri olmalı';
  return approval.metin_sha256 === digest ? '' : 'metin onaydan sonra değişmiş';
}

function validateVoice(directory, readOptional, narration, digest, issue) {
  const raw = readOptional('audio/voice/kaynak.json');
  if (raw === undefined) throw new Error('audio/voice/kaynak.json yok');
  let source;
  try {
    source = JSON.parse(raw);
  } catch {
    throw new Error('audio/voice/kaynak.json okunamadı');
  }
  if (source?.metin_sha256 !== digest) throw new Error('kaynak.json metin özeti eşleşmedi');
  if (issue) throw new Error(issue);
  const ids = Array.isArray(narration?.lines) ? narration.lines.map((line) => line?.id) : [];
  if (!ids.length || ids.some((id) => typeof id !== 'string' || !/^[A-Za-z0-9]/u.test(id) || /[^A-Za-z0-9_-]/u.test(id))) {
    throw new Error('anlatım satır kimlikleri geçersiz');
  }
  const expected = new Set(ids.map((id) => `${id}.wav`));
  if (expected.size !== ids.length) throw new Error('anlatım satır kimlikleri yineleniyor');
  const actual = new Set(readdirSync(directory).filter((name) =>
    name.toLowerCase().endsWith('.wav') && statSync(resolve(directory, name), { throwIfNoEntry: false })?.isFile()));
  const missing = [...expected].filter((name) => !actual.has(name)).sort();
  if (missing.length) throw new Error(`eksik WAV: ${missing.join(', ')}`);
  const extra = [...actual].filter((name) => !expected.has(name)).sort();
  if (extra.length) throw new Error(`fazladan WAV: ${extra.join(', ')}`);
}

function main(ep) {
  const read = (file) => readFileSync(resolve(ep, file));
  const json = (file) => JSON.parse(read(file));
  const readOptional = (file) => {
    try {
      return read(file);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return undefined;
    }
  };
  const durationsRaw = readOptional('audio/voice/dur.json');
  let narration;
  try {
    const raw = read('script/narration.json');
    const say = readOptional('script/say.json') ?? Buffer.alloc(0);
    const digest = createHash('sha256').update(raw).update(Buffer.from([0])).update(say).digest('hex');
    const approval = readOptional('script/onay.json');
    const issue = approvalIssue(approval, digest);
    narration = JSON.parse(raw);
    if (durationsRaw !== undefined) {
      validateVoice(resolve(ep, 'audio/voice'), readOptional, narration, digest, issue);
    } else if (approval === undefined) {
      console.error('GEN: metin onaysız (yalnız deneme)');
    } else if (issue) {
      throw new Error(issue);
    }
  } catch (error) {
    if (durationsRaw !== undefined) {
      throw new Error(`ses metinle uyuşmuyor (${error.message}) — tts_cartesia.py ile yeniden üret`);
    }
    throw error;
  }
  const durations = durationsRaw === undefined ? undefined : JSON.parse(durationsRaw);
  if (durations !== undefined && (!durations || typeof durations !== 'object' || Array.isArray(durations))) {
    throw new Error('klip süreleri geçersiz');
  }
  const result = makeSchedule(narration, json('script/kanal.json').profil, durations ?? null,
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
