// The line schedule drives the whole page, including the opening and the end card.
export async function readJSON(file, { optional = false } = {}) {
  const response = await fetch(file, { cache: 'no-store' });
  if (optional && response.status === 404) return null;
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return response.json();
}

export const loadSchedule = (optional = false) => readJSON('script/lines.json', { optional });
export const clamp = (x) => Math.max(0, Math.min(1, x));
export const easeInOut = (x) => x * x * (3 - 2 * x);

export function frameAt(schedule, time) {
  const { lines, fade } = schedule;
  const t = Math.max(0, Math.min(schedule.dur, time));
  const active = lines.findIndex((line) => t >= line.t0 && t < line.t1);
  return {
    t,
    line: lines[active],
    sceneIndex: active < 0 ? (t < lines[0].t0 ? 0 : lines.length - 1) : active,
    fade: clamp((t - fade.t0) / (fade.t1 - fade.t0)),
    program: t < fade.t0,
    programProgress: easeInOut(clamp((t - 1) / 0.4)),
    creditOpacity: easeInOut(clamp((t - fade.t1) / 0.5)),
  };
}
