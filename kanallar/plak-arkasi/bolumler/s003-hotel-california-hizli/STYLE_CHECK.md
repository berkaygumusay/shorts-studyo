# STYLE_CHECK — silkscreen-poster → Hotel California film (Şarkıların Hikâyeleri No. 001)

## Hızlı sürüm pilotu (2026-11-21) — what changed against the rows below
Checked on stills of the new code (style frames, contact sheet, 0.2 s strips: `review/hizli_v1/`). Rows 1–34 still hold except **row 20** (now: gen_lines VOICE/TIGHT instead of SHORT/LONGHOLD for voiced sentences; readcheck exit 1 on 4 narration rows, gated in build.sh — see H10) and **row 34** (the fade now follows s6a: 17.4,5 → 18.3, then the logo for 3 beats; the film is fade.to + 3 beats = 59.37 s); these rows add or bend:

| # | Rule (STYLE.md §) | Check in the fast version |
|---|---|---|
| H1 | ≤ 6 inks + paper (§3) | the four new pictures (`src/newscenes.js`, the s5c corridor) use only `PAL` (mid, far, near, rose, peach, sun) + paper; no new hex in scene code (grep) |
| H2 | No gradients: stepped bands (§1, §3) | dusk sky (beach) = flat bands + thinning stripes; the award halo = four stepped rings; the s5c passage = arches stepped paper → peach → rose → far → mid → near (the corridor's own "gradient", one ink per arch) |
| H3 | Fills only, no stroke() (§9) | `grep stroke src/newscenes.js` → none; the guitar strings, the tape, the meter needles, the pencil scribbles are thin filled ribbons; the runner's paper rim is a union of shifted fills |
| H4 | Registration 1–3 px per ink, trap, sheen (§1) | every new layer through `ink()` with `INK_REG[key] / k` (the view scale), `trap` + `sheen` on shapes; thin parts (strings, scribbles, needles) without trap |
| H5 | Accent rare: the light source (§3) | the sun ink only on: the award horn's throat + the record label (the "light" of that stage), the sun setting into the Pacific (beach), the record lamp on the tape deck (blinking, 11 px). Plus the existing sun/candles |
| H6 | Paper is a colour, the brightest (§3) | the spotlight core, the sound rings (award horn, guitar), the glint bars on the sea, the surf line, the strings, the meter faces, the sheet of lyrics, the light arches of s5c ("innocence") = bare paper |
| H7 | Layers change by squeegee, no dissolves / cuts (§6) | the new pictures enter by full-sheet pulls: award `up` (the curtain rises), beach `right`, demo `left`, passage `up`; `blade: false` on all (the 2026-11-17 decision) |
| H8 | Pulls linear, steps on the beat (§5) | new events on the half-beat grid from `AWARD_EV`, `BEACH_EV`, `DEMO_EV` (in `window.EV`, beatcheck); halo rings one per half beat, strums one per beat, pencil lines one per half beat, s5c steps one per beat |
| H9 | Don't copy a real poster / object / logo (§ intro) | the gramophone is a cabinet gramophone of our own drawing (box, record, crank, tulip horn) on a stage plinth — not the award's statuette; no logos; no text in the new pictures; the scribbles have no letters (no lyrics) |
| H10 | Reading rule (§4: "≥ max(1.8 s, speech + 0.6 s) with a voice") | **bent on purpose (user decision 2026-11-21)**: a voiced sentence holds its clip + 0.3 s, rounded up to the half beat (the clip ends ~0.11 s after the last word → ≥ 0.41 s after speech). G13's reading time is reported, not required (`gen_lines`, `out/readcheck.txt`) |
| H11 | Picture tempo (G14) | 15 sentences → 15 pictures (s1a/s1b share the push but s1b has its own re-ink), each with ≥ 1 event per bar; proxy and final `motioncheck` exit 0 |
| H12 | Three-row sentences | y1a, y1b take 3 rows (guide §4 allows ≤ 3, s004). y1b at 54 px with 0.2 px tracking instead of 0.6 (its third row is 821 px at 0.6, the block allows 816; a name split "Don / Henley" was the other choice) |


Verifiable rules from `LIB/styles/silkscreen-poster/STYLE.md`, checked on the film's stills (`stills/`, `review/`). Rows 1–18 are the intro poster's list (still valid for the opening frame); rows 19–34 are new for the film: captions, motion and beat-map timing.

| # | Rule (STYLE.md §) | Check |
|---|---|---|
| 1 | Opaque flat inks only, later ink covers earlier (§1) | no transparency between inks; no halftone, no line work |
| 2 | **No gradients**: skies and haze are stepped bands (§1, §3) | sky, ground, door glow, corridor = flat colours + stripes / nested arches |
| 3 | ≤ 6 inks, by role (§3) | `PAL` in `src/hotel.js`: mid, far, near, rose, peach, sun. Every scene uses only these + paper |
| 4 | Values step far (light) → near (dark); depth is value, never blur (§3) | no blur anywhere; the corridor's depth is ring size |
| 5 | Accent is rare: the light source (§3) | accent ink only on the sun, the candle flames and the far light |
| 6 | Paper is a colour, the brightest thing on the sheet (§3) | road, façade, the corridor's far end, the champagne glass, ice, bell arcs, mirror seams = bare paper (`paperFill`) |
| 7 | Text inks chosen by contrast (WCAG) (§3) | see "Contrast" below; everything ≥ 4.5:1 |
| 8 | Registration: each layer offset 1–3 px (§1) | one offset per ink (`INK_REG`), divided by the camera scale so it stays 1–3 px on screen |
| 9 | Overprint trap (§1) | `trap` on every shape ink |
| 10 | Ink thickness: light rim TL, dark rim BR, fills only (§1, §9) | `sheen`; silhouettes made of several outlines (woman, runner) are filled flat, so no internal lines |
| 11 | Paper stock, mottle ~55 %, pinholes ~75 % (§1, §2) | `inkFinish` once over the sheet, every frame |
| 12 | Hard edges; shapes as Path2D fills (§2) | yes |
| 13 | Condensed display for names; letter-spaced sans for labels (§4) | title wdth 62 / 900; header + artist tracked; captions wdth 75 / 700 |
| 14 | Headers printed into the sky; text printed last (§4) | title in the sky; bands and type are the last layers |
| 15 | Pulls linear, ragged front; **no fade anywhere** (§5) | every wipe is `wipeRegion` with linear progress. **v8 bent once, on request:** the closing fade is a transparent glaze of the near ink (alpha, eased in-out, 2.03 s) — see "Rules intentionally bent" |
| 16 | Accent starts half a beat after the main ink (§5) | hall sweep carries the accent in the same split-fountain bead (rule bent, see below) |
| 17 | Ink bead round (§9) | `squeegee` from `silk.js` |
| 18 | Don't copy a real poster / album cover | original composition; nothing from the album cover |
| 19 | **Subtitles are a printed strip (a band pull), never a floating caption** (§4) | v8: one fixed block of opaque near ink, x 40–1040, from y 1400 to the paper border (text area 1400–1680; was 1236–1516 until 2026-11-17), on every frame. ONE sentence at a time (G13); each sentence is printed by one squeegee pull across the block in half a beat (old sentence ahead of the blade, new one behind); it rides the scene's full-sheet pull when both start on the same beat |
| 20 | Reading rule (§4) + readcheck | `tools/gen_lines.mjs`: SHORT (≥ nonspace/15 + 1.5 s after landing), LONGHOLD (≤ 1.3 × that, half-beat rounding), END (no empty block between sentences); `readcheck.mjs` exit 0 |
| 21 | Info items print left to right on subdivisions of the beat (§5) | each sentence (both rows) prints left→right in half a beat, on the times in `narration.json` v8 |
| 22 | Layers change by squeegee; no dissolves, no bare cuts (§6) | scene changes = full-sheet pulls that print the next print behind the blade (down / right / up / left) or camera moves inside one print |
| 23 | Palette re-ink sweep ≈ 0.35 s, only blade + bead + a sliver of handle (§5) | sweeps last half a beat (≈ 0.41 s at this tempo), `handle: .4` |
| 24 | Split fountain = several inks in one pull (§8) | the pull that enters the hotel carries rose + peach + accent in one bead |
| 25 | Registration slip as a statement (§8) | the hook: CALIFORNIA slips out of register when the caption denies it |
| 26 | Paper as a colour (§8) | the glass, the ice, the bell's sound, the road |
| 27 | Camera stays inside the print (§6) | cameras scale the hotel world about fixed points; the paper border never moves |
| 28 | ≥ 5 % side margins for band text; labels ≥ 18 px (§4) | v8: 54 px (Archivo wdth 75 / 700, paper), closing row 80 px ("Ya çıkmak?" peach); rows centred on x 528, inside x 120–936; header 30 px |
| 29 | Stroke edge effects draw internal lines → fills only (§9) | no `stroke()` in scene code |
| 30 | Series template constant | header band (y 256–314) and the narration block (y 1400 →, since 2026-11-17) never move |
| 31 | Timing from the beat map only | no seconds in `src/`; every time is `TL.at(bar, beat)` from `timeline.json` (beats[] / downbeats[], not bpm) |
| 32 | Moves on beats / half-beats | `beatcheck.py --map timeline.json --sub 2` exit 0 on `script/lines.json` and `events.json` (189 events, all exported from the same table that drives `render`) |
| 33 | ±0.1 s tolerance | scene changes are 0.4 s pulls, camera moves ≥ 0.4 s with settle, hits are pulses with decay; no single-frame cut carries meaning |
| 34 | Ending | v8: no loop. The push goes into the dark print, the sheet goes down to the near ink (18.1.5 → 18.4) and stays empty to the end (0.81 s) for a later logo |

## Contrast (WCAG, computed from the ink hexes)
| Text | Ink on ink | Ratio |
|---|---|---|
| Narration, sentence 1 | paper `#F2E7D1` on near `#15112A` | 15.0 |
| Narration, sentence 2; closing key words | peach `#F5BF85` on near | 11.1 |
| Narration key word, header, plaque | peach `#F5BF85` on near | 11.1 |
| Connector label | near on peach | 11.1 |
| Title | peach on mid `#25214D` | 9.0 |
| EAGLES · 1976 | paper on mid (was rose, 3.9) | 12.2 |

## Rules intentionally bent
- **"Never copy … lettering, name"** → real names (HOTEL CALIFORNIA, Eagles, 1976, Don Felder, Henley, Frey, Los Angeles) appear under the series rule. No real lettering is imitated.
- **Font family** → Archivo variable stands in for Big Shoulders / Outfit (not on disk; no downloads).
- **Info band at the very foot** → the narration block sits at y 1400–1680 (Reels safe area, after the 2026-11-17 Instagram preview), so the sheet continues below it (road / stepped foot). That part is under the Reels UI.
- **Day palette** → night outside, the sunset bands inside the hotel (the concept).
- **Accent half a beat after its layer** → inside the hotel the accent rides in the same split-fountain pull; a separate accent pull every scene would add a move per bar for no meaning.
- **Opaque inks only** → v7: restored. The narration block is opaque near ink (v5–v6 strips were an 85 % overprint).
- **"There is no fade anywhere"** → v8, at the user's request ("ekran yavaşça sönsün") and after v7's stepped stripes read as a venetian blind and left the bright road closing last (G5): the end is one **transparent glaze of the near ink** over the whole art area, eased in and out over 2.5 beats (2.03 s). A glaze is a real screen-print layer (transparent base + ink); every value darkens together, so nothing bright closes last. It is the only alpha ramp in the film. The print under it is already the dark face of the poster (re-inked at 16.1), and the push keeps moving into its door during the fade (no still title-less frame).
- **Picture tempo (G14)** → every picture has a slow continuous camera move (drift, push, dolly or approach) besides its beat events; the style's "camera stays inside the print" still holds.
- **No ink "un-prints"** → the narration band leaves at the end by being printed over (the poster's inks pulled across it). Between cards the old words go under a fresh pull of band ink; within a screen (v6) the detail goes under the same kind of pull, which also prints the connector's label.
- **Brass bell** → the bell is peach, not near ink (it has to read in the close-up).
