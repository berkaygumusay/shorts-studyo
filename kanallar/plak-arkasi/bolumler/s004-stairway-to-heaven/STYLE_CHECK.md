# STYLE_CHECK — Stairway to Heaven (No. 003) · stained-glass

Verifiable rules from `engine/lemo-opuscar/styles/stained-glass/STYLE.md`. ✔ = met in the three style frames (`stills/sf1–3`), ◐ = planned for the build (not yet visible in a still), ✱ = bent on purpose (reason given).

| # | Rule (STYLE.md §) | How it is checked / met |
|---|---|---|
| 1 | Cut pieces of coloured glass in dark lead cames; one colour = one piece (§1, §2) | ✔ every shape is a `piece()` with its own lead; quarries, steps, rays, figures are separate pieces |
| 2 | Glass glows only when lit from behind; unlit = dark and milky (§1) | ✔ ✱ (v2: the sky floor was raised ×2.5 so unlit glass reads as dim jewel colour, not near-black — the film was too dark for the phone and for motioncheck; lit pieces stay 3–4× brighter) backlight = weak sky + a **light map** painted piece by piece (src/comp.js `Lm`); unlit pieces stay dark and milky under sky light + haze (sf2: the steps above the light front, the hearth, the far quarries). The border lights as a ring only (fixed: it had lit the whole lancet) |
| 3 | The room is always there: stone, splayed embrasure, iron saddle bars (§1) | ✔ ashlar wall, five-band splayed embrasure, sill, saddle bars across the lancet (v2: placed off the faces and laps) |
| 4 | **Secular**: no crosses, saints, halos, angels, church iconography (§1, brief) | ✔ (main session to confirm) the "heaven" is a pointed doorway of white glass with rays of pale gold glass, no figure in it; the ray fan converges behind the door (no disc behind anything — the first version had a grey ring behind the door's head, removed); saddle bars are horizontal only (no cross shapes); the lady is a court lady (gold hair net, fillet, purse), no veil + blue mantle, no halo; the two musicians are generic figures, no likeness |
| 5 | Hue-preserving tone mapping; blue stays jewel blue, a white light burns white (§2) | ✔ compositor ported unchanged (TONE pass) |
| 6 | Every piece textured: streaks, hue drift, aged edges, thickness variation; shader bubbles/scratches fading below ~0.6× zoom (§2) | ✔ `glass.js` ported unchanged; shader `glassTex` unchanged (fine features fade at the 0.29 zoom of sf3) |
| 7 | Lead: one planar network (leads under a piece erased), thinner on small pieces, flange line (§2) | ✔ (`erase` in `Pass.piece`; lead 3–7 units by piece size). ◐ solder blobs at lead joins of the big pieces (steps, rays) |
| 8 | Grisaille: tapered trace lines, matting inside the lead, scraped highlights in the piece's own colour (§2) | ✔ steps: riser shadow edge, underside line, scraped tread highlight; figures: fold lines, faces; quarries: a painted curl each |
| 9 | Faces: almond eye, heavy upper lid, big pupil, brow flowing into the nose; expression by swapping the face piece, never morphing (§2) | ✔ v2 `face()`: both eyes (far eye smaller), heavy lids, big pupils, brow → nose, mouth, jaw shade; moods calm/proud/smile/write/play are swaps on the beat (calm → proud at 3.1.5, smile in s5b); close-ups s1a (z 3.1), s5a (z 4.3), s5b (z 3.2) |
| 10 | Backgrounds: hand-cut lozenge quarries (jittered shared lattice, motif each); border = coloured band with pearls + white fillet with a running vine (§2) | ✔ cobalt quarries (46 units), ruby band with gold pearls, white fillet with vine |
| 11 | Two hues carry the picture (one deep, one hot), others as touches; flesh darker than you think (§3) | ✔ deep = cobalt night, hot = gold stair/light; touches: ruby (gown, drum, border), green (the other road, a tunic), murrey, white. Flesh `#a8775c` (v2: darker, so lit faces do not burn white) |
| 12 | A story light may take a colour no glass uses (§3) | ✔ the hearth fire (amber/orange point light on glass and stone) in s5a; the free daylight white in s6 |
| 13 | The sun's colour is the clock (§3) | ✔ blue-white dawn (cover, s1), harsh gold (s3a: bought light), soft dawn white (s3b), hot red-orange (s4b finale), dusk with the hearth (s5a), white noon (s6), grey (clouds, fade) |
| 14 | Titles: incised Roman capitals (Cinzel 600), dark cut, light lower lip, gilding, revealed by a band of light; ≥ 30 px (§4) | ✔ title carved on the inscription panel above the arch, gilded, lit by a parked sweep light (sf1: ~119 px) |
| 15 | Motion: light and camera on ones; figures step (§5) | ✔ ✱ figures step at 8 fps on the 30 fps grid (pose time quantised to 1/8 s) and land on beats |
| 16 | Glass never bends or morphs; things appear by being lit, not faded (§5) | ✔/◐ everything appears by its light key ramping; the disc slides rigidly; the other road's stones slide in along the lead (re-leading) |
| 17 | Transitions: moving light, shafts, a crack, darkness; never a dissolve, wipe or flip (§6) | ✔ the camera never cuts: tilts and trucks along the lancet with the light; the 16.4 "one voice" blackout is a light cut, not an edit |
| 18 | Framing: subjects big (close-ups 1.3–2.3× a lancet width); revealed thing near centre ≥ 1/8 frame width with glow (§6) | ✔ sf2 at 1.22× (the lancet fills the width); station close-ups planned at 1.6–2.6× |
| 19 | Carved text in a dark wide is unreadable → push in, park a light on it (§9) | ✔ sweep light parked on the title in sf1; in sf3 the title is small and is reported `pass` (not timed) unless it is given its own span |

## Rules bent on purpose
1. **Subtitles**: the style's parchment banderole (§4) is replaced by the series' fixed dark block (G3, `VIDEO-URETIM-KILAVUZU.md` §7) — here a dark slate set in a lead came (the window's own material) — and **54 px** instead of ~44 px (G3 / phone legibility). The style's face, IM Fell English, is kept. The sentence is printed by a band of light crossing the slate in a quarter beat (style: things appear by being lit).
2. **Three rows** in the block (user decision 2026-11-17, now allowed by the guide): the approved sentences do not fit two rows at ≥ 54 px in any face.
3. **No floor projection / no full shafts**: the window sits high in a portrait wall; the floor patch (§2, §8 "glass projects onto stone") is not used. Light in the air is shown as dust motes only.
4. **Figures at 8 fps on a 30 fps film** (§5 says 8 fps on a 24 fps film).
5. **Series header**: Cinzel 600 30 px on the series band (seri.json), gilded; not carved (it is the series' fixed mark, the same on every episode).
6. Real names on screen (title, LED ZEPPELIN · 1971) under the series rule (`brand/kimlik/SARKI-HIKAYELERI.md`).
