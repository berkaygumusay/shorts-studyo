import { drawScene } from './sahne.js';
import { loadSchedule, readJSON } from './zaman.js';
import { frameAt } from './pa-zaman.js';
import { frozenCopy, opakTuval } from './sahne-girdileri.js';
import { paFonts } from './pa-yazi.js';

const [schedule, timeline, { profil }, style] = await Promise.all([
  loadSchedule(), readJSON('timeline.json'), readJSON('script/kanal.json'), readJSON('stil/secim.json'),
]);
const settings = frozenCopy({ profile: profil, palette: style.palet, style });
await paFonts(style.yazi_tipi);
window.render = opakTuval(profil, (g, time) => {
  const frame = frameAt(schedule, timeline, time);
  if (frame.fade < 1) drawScene(g, { ...settings, frame });
});
window.render(0);
window.READY = true;
