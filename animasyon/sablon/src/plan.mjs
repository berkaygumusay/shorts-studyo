// Keep the same frame grid in the generator and the pre-production style preview.
const HOOK = 0.1;
const LATEST_HOOK = 0.2;
const BETWEEN_CLIPS = 0.15;
const LAST_CLIP_HOLD = 0.6;

export function makeSchedule(narration, profile, durations, words) {
  const { fps, azami_sure_sn: maximum } = profile.kare;
  if (!Number.isInteger(fps) || fps <= 0 || !Number.isFinite(maximum) || maximum <= 0) {
    throw new Error('profil kare hızı veya azami süre geçersiz');
  }
  const snapUp = (seconds) => Math.ceil(seconds * fps - 1e-8);
  const start = snapUp(HOOK);
  const ids = new Set();
  if (!Array.isArray(narration.lines) || !narration.lines.length) {
    throw new Error('anlatım satırı yok');
  }
  if (start / fps > LATEST_HOOK) throw new Error(`kanca geç (t0 ${start / fps} > 0.2)`);

  const mode = durations === null ? 'reading' : 'voice';
  let cursor = start;
  let clipEnd = 0;
  const lines = narration.lines.map(({ id, text, facts }, index) => {
    if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id) || ids.has(id) ||
        typeof text !== 'string' || !text.trim() || !Array.isArray(facts)) {
      throw new Error(`anlatım satırı geçersiz: ${id}`);
    }
    ids.add(id);
    const line = { id, kind: 'narration', text, facts, t0: cursor / fps };
    if (mode === 'voice') {
      const duration = durations[id];
      const lead = words?.[id]?.[0]?.start;
      if (!Number.isFinite(lead) || !Number.isFinite(duration) || lead < 0 || lead >= duration) {
        throw new Error(`klip süresi veya ilk kelime zamanı geçersiz: ${id}`);
      }
      // Clip starts use audio precision so the first word lands exactly on the display frame.
      const voiceAt = line.t0 - lead;
      if (voiceAt < clipEnd - 1e-8) throw new Error(`klip zamanları çakışıyor: ${id}`);
      const hold = index === narration.lines.length - 1 ? LAST_CLIP_HOLD : BETWEEN_CLIPS;
      Object.assign(line, { voice_at: voiceAt, lead });
      clipEnd = voiceAt + duration;
      cursor = snapUp(clipEnd + hold);
    } else {
      cursor += snapUp(Math.max(1.6, text.trim().split(/\s+/u).length / 2.7 + 0.5));
    }
    line.t1 = cursor / fps;
    return line;
  });
  const fade = { t0: cursor / fps, t1: (cursor + fps) / fps };
  const dur = (cursor + 3 * fps) / fps;
  if (dur > maximum) throw new Error(`süre ${dur} sn > azami ${maximum}`);
  return { mode, dur, fade, lines };
}
