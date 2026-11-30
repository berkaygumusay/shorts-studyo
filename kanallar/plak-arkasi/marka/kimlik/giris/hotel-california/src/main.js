// Page contract: window.DUR, window.render(t) (deterministic), window.READY, window.EV, window.TEXTS.
// ?sig=0 hides the series header (default: shown).
import { makeRenderer, SIG_TEXT } from './poster.js';
const Q = new URLSearchParams(location.search);
await Promise.all([
  document.fonts.load(`900 100px ArchivoV`, 'HOTEL CALIFORNIA'),
  document.fonts.load(`600 40px ArchivoV`, SIG_TEXT + ' EAGLES 1976'),
]);
const R = makeRenderer(document.getElementById('c'), { sig: Q.get('sig') !== '0' });
window.FONTCHECK = R.M;
window.DUR = 4;
window.EV = [];
window.render = (t) => R.render(t);
window.TEXTS = (t) => R.texts(t);
window.READY = true;
