# NOTES — "Yesterday" intro page (watercolor, No. 001)

## 1. Style check
See `STYLE_CHECK.md` (17 verifiable rules + 5 intentional breaks).

## 2. Concept — three options

**A. Half a bed (chosen).** Morning light on a bedroom wall, an upright piano beside the bed, two pillows. The page paints itself in with both pillows; then paper-coloured mist rises over the right half and washes the second pillow and that side of the blanket back toward paper, leaving a ghost and a dried tide line where the wet edge stopped. *Form = content:* watercolour's own eraser (the paper) performs the loss, and the picture literally becomes "half" — the song's feeling of being half of oneself — without any figure.

**B. The misted window.** A tall window fills the frame, morning light behind it, the glass fogged; the paper mist slowly takes the view through the glass. Strong vertical format, but "fog on glass" reads as weather, not as a person gone, and the picture has no second presence to lose.

**C. Two cups, one wiped.** A small still life on a bedside table: two cups, one being washed out. Very clear idea, but small and domestic; at grid size two cups read as "breakfast", and it misses the piano-by-the-bed backstory.

**Choice: A.** It is one image (a bed), it uses the style's native "mist erase" as the emotional action rather than as a transition, it keeps the backstory (the piano beside the bed) as a quiet supporting element, and it shows the absent person only through an object (the pillow), never a likeness. The erasure cuts *through* the pillow instead of removing it whole, so a still shows that something was there.

## 3. Build

- `index.html` + `src/main.js` (page contract: `window.DUR = 4`, deterministic `window.render(t)`, `window.READY`, `window.EV = []`, `window.TEXTS(t)`), `src/engine.js` (demo stroke engine, W/H changed), `src/paper.jpg` (from `src/paper.py`, 1080×1920).
- Render (from `engine/lemo-opuscar`): `nice -n 15 node core/render/still.mjs <this folder> 1 2.5 4 --size 1080x1920 --out <dir>`; header off: add `--q 'sig=0'`. `still.mjs` writes `t_<t>.jpg`; the files were copied to the names in `stills/`. `crop34.jpg` = PIL crop (0, 240, 1080, 1680) of `final.jpg`.
- **Timeline (0 → 4 s).** 0.1–1.0 header written in · 0.15–1.3 wall wash wiped in with a wavy brush edge (window light reserved as paper) · 0.4–1.6 piano (wash, then lid/key-slip/leg strokes, keys, an open book) · 0.6–1.5 floor · 0.65–1.4 headboard · 0.7–1.9 "Yesterday" written in (legible by ≈1.9) · 0.85–1.8 blanket · 1.35–2.15 pillow shading · 1.4–2.2 byline · 1.45–2.2 gold glaze on the window light · **2.5 = the whole bed, both pillows ("yesterday")** · 2.45–3.7 two paper-mist layers (a soft veil, then the wet wash) move in from the right and stop through the second pillow · 3.3–3.95 the tide line dries in along the stopped edge · 4.0 hold.
- **Layout.** Header centred on x = 500 at y 290 (measured width ≈ 700 px, spans ≈ x 148–845). Title left at x 92, baseline 528, IM FELL Italic 232 px (width-capped at 820 px). Byline baseline 622. Painting y ≈ 690–1670; everything that matters (bed, pillows, piano, light) sits in y 700–1500; all text ends above y 640, so the mist (clipped to y ≥ 652) never touches text.
- **Fonts.** Watercolor's Cormorant Garamond / Caveat / IBM Plex Mono are *not on disk* (the demo's `fonts/` was never fetched), so: IM FELL English Italic (closest on-disk face to both the elegant italic title serif and a pen hand) for title and byline; IM FELL English Roman for the series header (it has Ş İ Â); IM FELL only has old-style figures, so "001" read as "ooı" — the number is set in Cinzel's lining figures. Turkish glyphs checked by eye in a zoomed still.
- **Determinism.** Every stroke and wash is built in `init` under `withSeed`; `render(t)` uses no RNG. A bug was found and fixed: the window-light cut (`destination-out` + `fill()`) set no `fillStyle`, so it inherited whatever low-alpha stroke colour `drawS` had left on that reused canvas; the cut was full or partial depending on which frame had been rendered before. The reserve is now a pre-built black, pre-blurred mask canvas. Checked on the final code: t = 1, 2.5, 4 render identically (max pixel diff 0) in forward and reverse order; earlier also t = 3 across three orders.

## 4. Self-critique

**Round 1** (what was viewed: the first three full-size renders; the 375 px / 3:4 / ~125 px sheet from the fifth render on. The poster had been viewed at the start but was not yet placed side by side.)
1. Everything was built from parallel "even" strokes → zig-zag picket-fence ends on piano, headboard, wall → rebuilt bodies as pooled 3-pass washes (`wash`) with strokes only for detail.
2. Mist edge was a smooth sine "S" and read as a design shape; tide line looked like a tear → lower-frequency noise, lens-shaped erasure, tide line broken into short, paler pieces.
3. Ghost of the second pillow too faint (picture read as "unfinished", not "erased") → graded mist (≈ 60 % at the edge → 97 % at the far right) so the pillow survives as a trace.
4. "1965" collided with the descender of "y" → one byline, "The Beatles · 1965".
5. Light patch was a flat gold parallelogram / then striped → four sash panes reserved as paper with a soft edge + a pooled gold wash; moved up so all four panes sit on the wall.
6. Piano read as a wardrobe → keyboard with grouped black keys, key cheek, curved console leg, open book on the desk; left end fades into the vignette.
7. Flat digital washes → a smooth "mottle" field takes pigment out unevenly in every wash.
8. Glaze on the headboard removed the posts (wrong clip) → glaze on the wall only.

**Round 2** (what was viewed: full-size renders 6–8, the poster side by side with the final at 375 px plus a zoomed crop, the header zoomed for Ş İ Â)
1. No ink accents next to the poster's crisp darks → thin INK/INK2 edge strokes on the headboard rail, the near side of the bed and the piano lid (only "lines" are edge strokes).
2. Pillows read as white plates → rounder ends, a warm-to-cool shading wash inside the reserve, lighter edge stroke.
3. Wall block had hard vertical sides → left/right edges thinned out toward paper.
4. Floor dry-brush streaks read as random planks → longer, paler strokes; the bed's shadow moved into the bed group so it doesn't float under an empty floor at t = 1.
5. Title reveal cut a glyph with a hard vertical line at t = 1 → soft wet left-to-right edge (gradient), same for header and byline.
6. Header number "001" in IM FELL old-style figures read "ooı" → Cinzel lining figures.
7. Tide line too subtle to read as a trace → a little darker.

**Round 3** (a review pointed out the hero had lost the style's stroke signature; viewed: final at 375 px next to the poster, zoomed crops)
1. Bed and headboard were polygon washes with texture → washes thinned, and 11 staggered `brush`-profile dry-brush passes with bristle tracks laid across the blanket and 8 along the headboard's arch (alpha ≈ .4–.5, varied start and end points).
2. Vertical brush strokes on the headboard and the piano made teardrop/spire shapes → grain runs horizontally along the panels instead.
3. The piano showed through the surviving half of the blanket (read as a render fault) → under the bed's own wipe, the area of the bed over the piano is repainted with what is behind it (paper + wall + floor washes) before the blanket is laid.
4. Byline starts at 1.4 s (was 1.55) so it is on screen ≥ 2.5 s within the 4 s page.

At ~125 px (profile grid) the title and the bed both read; the faded right half reads as fading, not as a missing render. Final check: `stills/final.jpg`, `stills/final_nosig.jpg` (nothing else moves), `stills/crop34.jpg`.

## 5. Known issues
- The piano's upper panel dry-brush bars can read a little like vents.
- Pillows are still fairly flat; the title face is a substitute (see Fonts).
- The page's painting still has less fine dry-brush detail than the demo poster; texture comes mostly from washes + mottle.

---

## v2 — improvement round (after review beside the other two intro pages)

v1 stills are kept in `stills/v1/`, v1 code in `src/main_v1.js`. `stills/*.jpg` are now v2. The concept is unchanged.

**What changed in the build**
- **Pigment layer** on top of the demo stroke engine (`paintWash`, `glow`, `dry` in `src/main.js`). Every wash now has:
  - a pooled dark edge (rim = shape − blur(shape), tinted, laid source-atop);
  - wet-in-wet charges of a darker colour drifting into the wet wash;
  - a few backrun blooms (pale centre, frilly rim);
  - granulation through a seeded paper-tooth + mottle field.
  Shadows and light are soft wet glazes. Quilt, headboard and floor get dry-brush passes with a thin body and strong bristle tracks (flying white). Layer order: light wash → shadow glaze → light lifted / gold glaze → strokes → accents.
- **Piano**:
  - an upright seen slightly from its right side: case, side panel with the keyboard arm, fallboard;
  - a white-key run (reserved paper) with black keys in twos and threes;
  - an open book on the music stand with staves, three brass pedals, and a plinth;
  - no texture bars.
- **Pillows**:
  - cast shadows on the sheet and on the headboard;
  - a soft shadow wash inside each pillow and warm light on top;
  - a hollow with a rim in the first pillow.
- **Quilt folds**: each fold is a soft leaf-shaped shadow stroke plus a tapered crease. They are no longer straight ruled lines.
- **Morning light**:
  - four panes thrown on the wall (gold, wet-in-wet, with a warm haze);
  - one diagonal shaft across the quilt (blue lifted out, gold glazed in), over the drape and onto the floor;
  - a little warmth on the piano's music.
- **The halving**: the whole picture is painted into one pigment layer. The mist mask erases it to paper, and a blurred copy of the same picture (5 px, 27 %) stays under the mist as a memory ghost. The headboard's vertical grain lines are gone. The tide line is faint, broken, and drawn only where pigment was.
- **Composition**:
  - The scene is larger and full-bleed left and right: wall ≈ y 690–1500, bed x 210–1030, floor to ≈ y 1740.
  - The piano runs off the left edge, which anchors the painting.
  - The wall's top edge melts into the paper. Text is unchanged.
- **Determinism**: t = 1, 2.5 and 4 are pixel-identical in forward and reverse render order (max diff 0).

**Self-critique v2, round 1** (viewed: v2 at full size, at 375 px and as the 3:4 crop / ~125 px thumbnail, beside `stills/v1/final.jpg` and `poster.jpg`)
1. Blooms came out as spiky starbursts → rounder, low-amplitude outlines, softer lift, thinner rim.
2. Dry-brush bars on the piano read as vents again → removed; the piano is wash only plus a few structural strokes.
3. Black keys were pill-shaped strokes → crisp little washes.
4. Folds were long straight dark lines; drape folds made diamond shapes → short S-curved soft shadow + crease; thin tapered drape folds.
5. The wall's ragged top looked like a mountain range → lower amplitude, plus a fade into the paper.
6. At thumbnail size the right half looked out of focus rather than gone → ghost 36 % → 27 %, wet-front strength .72 → .80.
7. The scene was muddy compared with the poster's clean paper → wall wash .6 → .5 and less cool shade; piano lighter so its granulation shows.
8. Gold over blue went green → the light lifts the quilt's blue more (.5 → .75) before the gold goes on.

**Self-critique v2, round 2** (viewed: same set, plus a zoom of the bed)
1. Pillow shading still weak → underside wash .55 → .72, hollow .6 → .78, cast shadow on the sheet .55 → .68.
2. The wall's top edge was a straight soft horizontal band → a slow irregular top line.
3. The left side felt cold and heavy → the morning light catches the piano's music (soft gold glaze).
4. The floor's gold patch competed with the bed → .38 → .30.
5. Checked the build stills: at t = 1 the wall wipe, piano, headboard, pillow reserves and window light are in, and the title is half written. At t = 2.5 the whole bed shows with both pillows and the light.

**Known issues (v2)**
- The piano's lower case is still a large dark block.
- Gold over the blue quilt still shifts slightly toward ochre/green, as real glazing does.
- The page is denser and more mid-toned than the demo poster; there is less clean paper.
- The tide line is very faint at phone size.
- Title faces are substitutes (unchanged).
