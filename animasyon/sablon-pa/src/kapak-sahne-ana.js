import { drawCover } from './kapak.js';
import { readJSON } from './zaman.js';
import { frozenCopy, opakTuval } from './sahne-girdileri.js';
import { paFonts } from './pa-yazi.js';

const [{ profil }, style] = await Promise.all([readJSON('script/kanal.json'), readJSON('stil/secim.json')]);
const settings = frozenCopy({ profile: profil, palette: style.palet, style });
await paFonts(style.yazi_tipi);
window.render = opakTuval(profil, g => drawCover(g, settings));
window.render(0);
window.READY = true;
