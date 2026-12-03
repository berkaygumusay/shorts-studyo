import { drawCover } from './kapak.js';
import { opakTuval, sahneGirdileri } from './sahne-girdileri.js';

const settings = await sahneGirdileri();
window.render = opakTuval(settings.profile, g => drawCover(g, settings));
window.render(0);
window.READY = true;
