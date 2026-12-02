// cover.js · publish/cover.jpg of "Stairway to Heaven" (index.html?cover=1). Not part of the film: main.js enters here only with ?cover=1.
// The film's own first frame (film.js state at 0.1 s: the same wall, window, light and compositor) with three changes: no narration
// block and künye over it, so the lancet simply goes on down the wall (the top landing, the flight under it, the night glass); the camera
// a little closer; the carved title 10 % larger against the film's cover (camera × type size).
import { makeFilm } from './film.js';
import { renderScene } from './scene.js';
import { STEPS, TITLE as TY } from './window.js';

const K = 1.10, Z0 = .925;                                       // the title's scale against the film's cover framing (zoom .925, size 132)
const Z = .955, CAM_Y = 1;                                       // the carved caps from y ≈ 300; the top landing ends inside the 3:4 band (above y 1680)
const R = K * Z0 / Z;                                            // what is left for the type size in world units

export function startCover(Cx, C, comp, data) {
  const F = makeFilm(Cx, C, comp, data), st0 = F.state(.1);
  const X = Object.fromEntries(data.texts.texts.map(q => [q.id, q.text]));
  // the inscription panel of window.js follows these baselines (the page only ever draws the cover in this mode)
  TY.y3 = -383; TY.y2 = TY.y3 - 69 * R; TY.y1 = TY.y2 - 128 * R;
  const title = [
    { text: X.title1, y: TY.y1, size: 132 * R, ls: 8 * R },
    { text: X.title2, y: TY.y2, size: 132 * R, ls: 8 * R },
    { text: X.artist, y: TY.y3, size: 42 * R, ls: 10 * R, w: 700 },
  ];
  const FS0 = STEPS.findIndex(s => s.kind === 'front');
  const state = {
    ...st0, cam: [0, CAM_Y, Z], title, overlay: null,
    sweep: [st0.sweep[0], st0.sweep[1], st0.sweep[2], (TY.y1 + TY.y3) / 2 - 30], sweepH: 180,            // the parked band of light covers the whole larger title
    // the top landing carries the front stair's light on; the flight under it only faintly (its top step lies behind the landing: the light map adds up, so it stays low)
    stepLight: (i) => i >= FS0 ? st0.stepLight(i) : i === FS0 - 1 ? [1.25, 1.12, .82] : i === FS0 - 2 ? [.14, .12, .1] : i >= FS0 - 9 ? [.55, .5, .42] : null,
  };
  window.DUR = 1; window.EV = []; window.TEXTS = () => [];
  window.render = () => renderScene(Cx, C, comp, state);
  window.render(0);
  window.READY = true;
}
