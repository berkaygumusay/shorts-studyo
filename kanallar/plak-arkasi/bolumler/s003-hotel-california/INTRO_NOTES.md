# NOTES — Hotel California intro page (No. 003, silkscreen-poster)

## 1. Style check
See `STYLE_CHECK.md` (18 verifiable rules + the rules bent on purpose).

## 2. Concept — three options (form = content)

**A. The sunset is inside.** A night desert under a dark, stepped indigo sky. A Mission-style hotel sits on the horizon; its arched door holds the *whole travel-poster sunset* — the stepped bands that belong in a poster's sky — as nested arches receding like an endless corridor, with the sun (the only accent ink) setting at the end of it. The road is bare paper and runs straight into that sun. Wrong thing: the sun is inside the hotel, the sky outside has none. The medium's own gradient substitute (stepped bands) becomes the infinite corridor = you can't get to the end of it.

**B. The road that loops.** A classic sunset-band travel poster; the highway leaves the hotel door, swings round the foreground in a U and comes back into the same door. Readable at thumbnail size, but overt (a gag rather than unease) and the loop fights the vertical frame.

**C. The mirrored print.** The poster is printed twice on one sheet, the lower half upside-down across a paper horizon (mirrors on the ceiling): the hotel and its reflection. Elegant, but at 375 px it reads as a symmetric pattern, and the title must sit across the mirror line.

**Chosen: A.** One image, one wrong thing that you feel before you name it: the warmth and the "welcome" are all on the inside, the outside is night. It uses the style's native grammar (stepped bands, paper as the brightest colour, a rare accent for the one light source) to carry the song's arc: curiosity (the light at the end of the road) → enchantment (the sunset rings) → trapped (the corridor of doors never ends).

## 3. Build
- `index.html` + `src/main.js` (page contract: `DUR=4`, deterministic `render(t)`, `READY`, `EV=[]`, `TEXTS(t)`; `?sig=0` hides the header) + `src/poster.js` (scene, pulls, type) + `src/silk.js` (the style's print engine, copied unchanged).
- Inks (`PAL`): mid `#25214D` night sky · far `#54468A` lower sky / shade faces / ground stripes · near `#15112A` ground, windows, bell, door depth · rose `#DD5266` + peach `#F5BF85` the sunset bands (only inside the door; peach is also the type ink) · accent `#F08A1C` the sun, once. Paper `#F2E7D1` = road, corridor floor, light behind the sun, stucco façade.
- Geometry: the door (356–724 × 860–1400) is scaled about one vanishing point (540, 1272) to make 8 nested arches; the road and the corridor floor are one paper trapezoid from that point to the foot of the sheet; the half sun sits on it.
- Pull order (t, s): rose 0–0.5 → peach 0.42–0.9 → far 0.9–1.4 → mid 1.4–1.9 → near 1.9–2.4 → accent sun 2.3–2.7 (own small screen inside the door) → HOTEL 2.8–3.0 → CALIFORNIA 2.95–3.2 → EAGLES · 1976 3.2–3.36 → header 3.3–3.46 → hold. Linear wipes, ragged front, no alpha ramps. t=1: the sunset door alone on bare paper with the squeegee crossing; t=2.5: the night is printed, the sun is being pulled.
- Type: Archivo VF (on disk). CALIFORNIA wdth 62 / wght 900 auto-fit to 800 px (x 140–940); HOTEL wdth 125 / wght 800, tracked 34; EAGLES · 1976 and the header wdth 112.5 / 600–700, tracked. Header centred at (540, 290), x ≈ 210–870. Contrast on the night ink: peach 9.0, rose 3.9 (40 px bold, display), paper 12.2.
- Checked by eye (zoomed still): Ş, İ (with dot), Â render correctly in the header.

## 4. Self-critique

Round 1 (items 1–4 from the first full-size renders; items 5–7 after viewing the full-size still, the 375 px version, the 3:4 grid crop and the side-by-side with `poster.jpg`):
1. CALIFORNIA rendered in the wide default cut: `ctx.font` reset `fontStretch` → set the font first, then `fontStretch` (now truly condensed).
2. The bell gable collided with the title → hotel moved down (door base 1400, VP 1272), title block 330–610.
3. The road was buried under the ground ink → road knocked out of the ground; it is now the paper path from the viewer into the sun.
4. The sun was drawn as a lower half (a bowl) → upper half, set on the floor line, with a paper halo (larger last doorway).
5. Ground and sky stripes ran the wrong way (dark thinning toward the viewer) → `far` stripes over `near` thin toward the viewer; `mid` stripes over `far` thin toward the horizon.
6. "H O T E L" justified to 800 px read as loose letters → expanded cut, fixed tracking, centred.
7. Accent pull was a full-sheet pull that hadn't reached the door at t=2.5 → own small screen inside the door, so the build still shows the sun arriving.

Round 2 (from the full-size still, the 375 px version, the 3:4 crop and zooms of the header and the door edge):
1. Edge columns beside the façade showed a violet smear with no horizon → ground stripes start at the façade foot, so a dark desert band reads at the horizon on both edges.
2. Hotel floated on the stripes → near-ink foot shadow under the façade.
3. Cornice shadow line cut through the curved parapet → only on the side walls.
4. EAGLES · 1976 weak in the grid tile → 40 px, wght 700; header 25 → 27 px.
5. Bell a dot at 375 px → larger opening and bell.
6. Registration too tight to see → amplitude 2.2 → 2.6 px; slivers now visible at ink edges.
7. Lone bright star outside the 3:4 crop → moved low left of the artist line (inside the crop).
8. A hairline seam ran across the sky at y≈690 and the stars stopped dead there (the first night stripe was reprinted over night ink) → the night ink now simply continues into its first band; only the thinner stripes are printed over the violet.
9. Registration was seeded per shape (pieces of one ink slipped against each other) and could exceed 3 px → one offset per ink, length 1.2–3 px.

Final check (after round 2, on the shipped files): `stills/final.jpg`, a 375 px resize of it, `stills/crop34.jpg`, the side-by-side with `poster.jpg`, a zoom of the sky seam area and of the door rings; `final_nosig.jpg`, `build_1.jpg`, `build_2.5.jpg` opened at full size. Re-rendering after the code cleanup gave pixel-identical stills (deterministic).

## 5. Known issues
- All type lands between 2.8 and 3.46 s, so inside DUR = 4 it holds well under STYLE §4's reading time (≥ chars/12 + 1 s). Fine for a cover still; the video needs a longer hold once the beat map exists.
- At t = 1 the violet squeegee is crossing the sheet but has not yet reached any violet shape (the first violet is at y ≈ 735).
- Without the title, the bell-gable façade could read as a mission church rather than a hotel.
- EAGLES · 1976 in rose is 3.9:1 on the night ink: passes for large/bold display text (40 px, wght 700), not the 4.5:1 small-text threshold.
- The STYLE's named faces (Big Shoulders / Outfit) are not on disk; Archivo VF stands in.

Compared with `poster.jpg` (demo): different subject, vertical sheet, no ticket stub, no sun rings in the sky, warm inks only inside one opening; shares only the medium's grammar (flat night inks, paper-white path, condensed title in the sky).
