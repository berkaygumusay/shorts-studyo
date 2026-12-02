# NOTES — intro page 002 · Bohemian Rhapsody · art-deco

## 1. Style check
See `STYLE_CHECK.md` (17 verifiable rules, 3 intentional breaks: fonts not on disk → Cinzel + Archivo; series name rule; no character on the intro page).

## 2. Concept — three options (form = content)

**A. The house before the curtain rises (chosen).** A black-lacquer opera proscenium on the centre axis. The house's name, BOHEMIAN RHAPSODY, is carved in gold into the entablature like an opera-house inscription. Above it, in the crown, a semicircular deco dial of **six segments = the six sections of the song** (a cappella intro, ballad, solo, opera, hard rock, outro); its needle rests on segment 1 and only that segment's bulb is lit. Below, a crimson velvet curtain, closed; a thin warm light leaks through the seam on the centre axis — the show (the confession) is behind it. The dial is the series' "where are we in the song" device for the rest of the video; the seam is where the style's own threshold transition (symmetric split) will open the film.

**B. The tribunal scales.** A deco balance on the axis, its beam a stepped gold bar carrying the title; two pans hang level, empty — the trial for his soul not yet begun; six weights stacked at the base = six sections. Strong for the opera section, but as an opening it states the middle of the story, and a balance at phone size reads as "law firm".

**C. Six-panel fan.** A half-sunburst fan split into six lacquer panels, the first lit, a lone ribbon microphone standing in its glow on an empty stage. The mic = the a-cappella voice alone. Readable, but the mic + spotlight is a rock-poster cliché and loses the "opera house" half of the idea; the fan alone is close to the style's stock title-sunburst.

**Choice: A.** It holds the whole song in one image (rock title carved into an opera house; six-part dial; a closed curtain = the confession not yet spoken; the seam = the threshold) with three elements on one axis — crown dial, carved name, curtain — and leaves the dial and the seam as working devices for the video. It avoids the demo poster's grammar (no title bar over a stepped arch, no diamond year badge, no full-frame sunburst).

Accent: crimson velvet curtain (#A8202B family) — the only large saturated area; everything else gold / lacquer / ivory. (The demo used burgundy for a uniform; here the colour belongs to the curtain/the stage the story happens on.)

## 3. Build (render(t), DUR = 4)
- 0.00–0.45 a gold point at the dial hub; the centre-axis hairline drops to the stage.
- 0.15–1.10 proscenium keylines draw outward symmetrically from the axis; lights come up on the curtain.
- 0.30–1.00 title rises out of its centre line (readable by t ≈ 1).
- 1.00–2.10 dial segments engrave; needle swings from rest and settles on segment 1 (mechanical, small overshoot).
- 2.20 segment-1 bulb ignites (1.6× flash, settles ~0.18 s); seam light leak comes up 2.3–3.1.
- 2.60–3.40 one sheen sweep across the title. t = 4 fully settled.
- Header fades/tracks in 0.6–1.15 (readable ≥ 3.3 s within DUR); `?sig=0` hides it.

Layout as built: header y≈290 (Archivo 26 px, expanded, gold) · crown dial hub (540, 640), r 244 · entablature y 726–1100 with the title (Cinzel Bold 130 px, two lines justified to 784 px, x 148–932) and QUEEN ◆ 1975 · pelmet with a stepped drop to the axis · curtain y 1130–1620 · stage floor 1620, apron with nine unlit footlight hoods, lip 1672 · lacquer pit reflection below (outside the 3:4 crop).

## 4. Self-critique

Reviewed each round as: full frame, 375 px phone width, the 3:4 crop (y 240–1680) and a 120 px profile-grid thumbnail, next to `styles/art-deco/poster.jpg`.

**Round 1** (render r1/r2)
1. Needle ran across the first bulb, hiding the one lit thing → needle shortened to stop inside the segment ring, pointing at segment 1.
2. Lit segment read as flat beige → amber glass radial gradient centred on the bulb + bloom; 1.6× ignition flash kept.
3. Hub pad was a black hole → small lacquer fan with gold ribs (deco fan motif), drawn under the needle.
4. QUEEN · 1975 crowded the title, title nearly touched x 940 → entablature taller (726–1100), title width 784, sub-line at y 1056.
5. Velvet looked like glossy satin → softer, narrower highlight per fold; darker overall; light falls off to the right (upper-left light).
6. Seam was a hard white line through hem and fringe → a hairline gap that widens to ~14 px at the floor, ivory light brightest low, gold rims on both leaf edges, light pool on the floor.
7. Pelmet steps were too shallow to read → 18 px ziggurat steps down to the axis + a small ray fan, double keyline.
8. Axis construction line crossed the title at t = 1 → drawn behind the entablature; the hub spark is drawn above the dial.
9. Pilaster capitals (chevrons) read as "W" marks → stepped three-line capital; flutes start below it.
10. Dead black under the stage → lacquer pit reflection (16 %) fading out; nine dark footlight hoods on the apron (counted light for later).

**Round 2** (render r3/r4, then a motion check at t = 0, 0.05, 0.3, 0.6, 1, 1.8, 2.24, 2.5, 3.0, 4)
1. The dial — the form=content device — was too small at phone size and in the grid thumbnail → crown dial enlarged ~15 % (r 214 → 244), bulbs 14 → 16 px, keyline gradient bounds widened to match.
2. Footlight hoods were cut by the 3:4 crop's bottom edge (1680) → whole stage raised 28 px (floor 1620, lip 1672); the stage now closes inside the crop.
3. **t = 0 crashed** (a zero-length double keyline in `offsetPoly`) → keyline skipped until it has length; t = 0 now renders.
4. t = 0 showed a floating near-black slab (the unlit curtain box) and no gold point → the stage box fades in from the ground (0.15–0.7 s), the gold point + glow is on screen from frame 0, seam rims fade in with the lights.
5. The ◆ between QUEEN and 1975 popped in at full opacity while the words were still ghosts (visible in build_1) → diamond follows the line's fade.
6. The small ray fan in the pelmet read as a sticker (STYLE rule 5) → removed; the stepped drop alone points to the axis.
7. readcheck: the header held 3.24 s, needs 3.30 s → header fades in at 0.6–1.15 s; `readcheck.mjs` exit 0 (all five texts OK).
8. Header side-rules could not fit at 26 px inside 60–940 → dropped; single centred rule below.

Final stills: `stills/final.jpg`, `final_nosig.jpg`, `build_1.jpg`, `build_2.5.jpg`, `crop34.jpg`.

## 5. Known issues
- The style's own faces (Limelight, Poiret One, Josefin Sans, Italiana) are not on disk; Cinzel/Archivo substitute (see STYLE_CHECK). If those files are added later, the header/artist line would be a quick swap to Josefin Sans; the title stays Cinzel by concept.
- The dial is unlabelled on purpose (text whitelist); "six sections" is carried by count + the lit first segment, so viewers learn it as the video advances.
- Header at 26 px is small at phone width (≈9 px type size, ≈6 px cap height at 375 px) — legible in the 375 px view, deliberately secondary.
- Needle overshoot/settle and bulb flash were checked on single frames (1.8, 2.24, 2.5), not frame-stepped; no video was rendered (stills only, by brief).
