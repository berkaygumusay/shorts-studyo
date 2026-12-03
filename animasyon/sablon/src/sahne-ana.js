import { DEFAULT_PALETTE, drawScene } from './sahne.js';
import { frameAt, loadSchedule } from './zaman.js';
import { frozenCopy, opakTuval, sahneGirdileri } from './sahne-girdileri.js';

const [schedule, settings] = await Promise.all([loadSchedule(), sahneGirdileri(DEFAULT_PALETTE)]);
window.render = opakTuval(settings.profile, (g, time) => {
  const { t, sceneIndex, fade } = frameAt(schedule, time);
  if (fade < 1) drawScene(g, { ...settings, frame: frozenCopy({ t, sceneIndex, fade }) });
});
window.render(0);
window.READY = true;
