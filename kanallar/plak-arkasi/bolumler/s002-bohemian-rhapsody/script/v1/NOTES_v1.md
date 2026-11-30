# NOTES — Bohemian Rhapsody film (Şarkıların Hikâyeleri No. 002, art-deco) · v1 (2026-11-16, production agent)

## 0. Changes for main-session review (data / checks)
1. **`research/facts.json` reshaped** from `{"_": note, "facts": [...]}` to the bare list `[...]` that the root `tools/factlint.py` iterates (with the dict it crashed: `AttributeError: 'str' object has no attribute 'get'`). Every fact object is byte-for-byte the same (asserted in the conversion); the original file with its `_` note is kept as `research/facts.dict-orig.json`. `grep` found no other consumer of the `facts` key (tools/, workflow/, templates/). `build.sh check` now also fails loudly if facts.json is not a list.
2. **`script/narration.json`**: only timing was added (`bar`, `beat`, `bars_hold`, `rows`, `image`, top-level `fade`; and `key: "Ama kimin?"` on the closing row = the gold words). Done by `tools/fill_timing.py`, which asserts every `text`, `id` and `facts` equals the approved copy `script/v0/narration.approved.json` (identical, including the ’ apostrophes). s2b was moved from 5.3 to 5.3.5 to balance screen 2 (60 % / 62 %).
3. **No check was changed.** `build.sh` is HC v7's with the episode strings and the facts-shape guard; blackdetect/freezedetect/tags/elst/audio logic unchanged. `textcheck`: a title that is passing (camera dolly) is reported `pass: true` and **only while wholly visible** (not under the header band or the block) — G10: a text hidden under the band is not reported.
4. `tools/probe.mjs` (debug: prints row widths/type size), `tools/review.sh` (still-based critique strips), `tools/fill_timing.py` are new and episode-local.

## 1. Style check
`STYLE_CHECK.md` (20 verifiable rules + 6 rules bent on purpose: fonts, the fixed block vs the per-line subtitle card, the amber backdrop vs "one accent", real names, figures on ones, the end).

## 2. Concept — three options
**A. The house and the dial (chosen).** One opera house all film. Screens 1–2: the closed front (the intro poster): the confession is behind the curtain; the crown dial's needle sits on section 1 (a cappella), a follow spot hits the curtain and a shadow appears behind it, then splits in two (2.4 / 3.1 — "or at least so it seems"). Screen 2 is the house's own history: the needle runs the whole song once (Mercury wrote all six sections), QUEEN ◆ 1975 gets a sheen, then **nine footlights light one per half beat = nine weeks at number one** (counted light, no numerals). **7.1: the curtain splits on the seam and the camera dollies through it into the stage, whose back wall is the dial again as a giant six-panel fan** (match-cut on shape); its panels light as the story reaches each section: ballad (confession: the young man, his mother, one spot; he turns and walks out of the light), solo + opera (10.1 flash: chorus tiers rise, the scales of judgement tip on the beats), hard rock (11.3: fists up, thunderbolts), outro (12.1: gong rings, the chorus sinks, he bows: acceptance). Screen 5: light cut, the empty stage, one microphone; on 15.2 — when the real recording's piano and bass enter (`lyric_marks.ballad_in`) — **the young man's shadow appears on the back wall behind the microphone** (the author is absent, his character stands in his place: "he put a lot of himself into it"). 17.1 the camera pulls back out, the curtain closes, the crown bulbs go out one by one in reverse, the seam dies, two lacquer leaves slide shut: dark ground, logo space.
**B. The tribunal.** A deco balance on the axis as the whole film's device: the pans fill with weights as the story moves (confession, judgement, rebellion), ending level and empty. Strong for screen 4, but a scale reads "law firm" at phone size, and it can't carry the house/history screens or the approved intro poster's devices (dial, curtain, seam).
**C. The six-window façade.** The six sections as six lit windows of an opera house façade seen from the street (the architectural cutaway): each window is a scene; the camera climbs window to window. Uses the style's "architectural section", but six small scenes at phone size = six 16-px illustrations, and it abandons the approved poster's curtain/seam.
**Choice: A** — it keeps the approved poster as the cover and makes its three devices (dial, curtain, seam) do the storytelling: the dial is a real progress bar (and then the stage's back wall), the seam is literally where the camera enters the confession, the curtain closing is the end. One location means one consistent world; variety comes from light, camera and the stage's contents.

Signature shot: 7.1–7.3, the curtain parts on the seam and the camera passes through the light of the seam into the stage, where the crown dial reappears as the giant fan of the back wall.

## 3. Layout (re-composed poster, world = screen at the cover)
header band y 261–319 (seri.json: y 290, 30 px, band) · dial hub (540, 556) r 206 → top 350 · entablature 626–896: title Cinzel 108 px, two lines justified to 764 px, QUEEN ◆ 1975 at 872 · pelmet stepping to 944 on the axis · curtain 904–1196 · floor 1196, lip 1222 with nine footlight hoods · block 1236–1516 · below: flat lacquer (G4).
Camera: a zoom about a point on x = 540 only (axis never drifts). Screen 2 push 1.04 (title stays in x 60–940); dolly S_IN = 4.3 about F_IN (opening top lands just above the frame, its floor under the block; the valance hangs into the top of the frame above the header). Stage coordinates = screen pixels at the full push; at the cover they map into the opening, so the stage is the same drawing all the way in.

## 4. Block, reading budget (gen_lines)
Block x 40–1040, y 1236–1516: lacquer card, notched double gold keyline, a small gold diamond on the axis. Narration Archivo condensed 600, **52 px**, −0.6 px tracking (the widest row "Queen bu şarkıyı 1975’te yayımladı; sözünü" = 760 px at 52; without tracking it forced 50 px). Sentence 1 ivory, sentence 2 pale gold, closing line 80 px with "Ama kimin?" in gold. Rows open from the axis over half a beat (gold ticks ride the edges); a screen change is one symmetric split of the whole card (inside: the fresh card + new sentence 1, outside: the old screen).
```
ekran 1: 10.08 sn · 1. cümle 4.88 / 6.33 (%77) · 2. cümle 3.84 / 3.67 (%105)
ekran 2: 10.30 sn · 1. cümle 4.59 / 7.67 (%60) · 2. cümle 4.02 / 6.50 (%62)
ekran 3: 10.12 sn · 1. cümle 4.20 / 6.25 (%67) · 2. cümle 4.18 / 5.42 (%77)
ekran 4: 10.00 sn · 1. cümle 4.12 / 6.33 (%65) · 2. cümle 4.24 / 5.42 (%78)
ekran 5: 13.62 sn · 1. cümle 5.80 / 6.25 (%93) · 2. cümle 5.96 / 5.67 (%105)
ekran 6: 4.21 sn · tek cümle 3.79 / 2.83 (%134)
bütün cümleler arka arkaya: gereken 62.3 sn / film 61.3 sn (bilgi; sert kural satır başına SHORT/EARLY)
sönme 58.746 → 60.465 sn (1.72 sn) · boş koyu zemin 60.465 → 61.312 sn (0.85 sn)
```
Per-row hard rules (SHORT, EARLY, END) pass; whole-sentence budget does not fit on screen 2 (as in HC v7). Text unchanged; 18 bars fixed by the brief.

## 5. Schedule (bars.beats; all on the half-beat grid, beatcheck 0 off)
1.1 cover · 1.2 title sheen · 2.1 follow spot ignites on the curtain · 2.4 shadow behind the curtain · **3.1 it splits in two** · 4.1 push 4 % + 4.1.5/4.2 sheens · 5.1–5.3 needle runs the six sections (bulbs ignite as it passes), 5.3.5 snaps back · 5.3.5 pull back · 5.4.5–6.4.5 nine footlights · **7.1 curtain split + dolly in (to 7.3)**, needle → 2, 7.2 ballad panel · 7.3–9.1 slow creep · 8.1 her hand to her mouth · 8.3 he turns · **9.1/9.2/9.3 three steps out of the light**, she reaches · **10.1 flash**: solo/opera panels, chorus rows 10.1/10.2/10.3, scales drop, tip 10.2…11.2 · 11.3 rock panel, fists, bolts 11.3/11.3.5/11.4/11.4.5 · **12.1 outro panel, gong, chorus sinks, arms down, scales level and lift** · 13.1 light cut → 13.1.5 the mic in the spot, 13.1–14.1 slow pull · **15.1 spot flare · 15.2 the shadow** (piano/bass enter in the recording) · 16.1 the shadow lifts its head · 17.1 pull out (to 17.3), 17.2 curtain closes (to 17.3) · bulbs out 17.3 … 18.1.5 (6 → 1), footlights out 18.1, seam dies 18.1.5 · **18.2 fade: house dims, leaves shut (to 18.4)** · 18.4 → end flat dark ground (0.85 s).

## 6. Self-critique
### Round 1 (stills + 0.2 s strips: review/r1_*.jpg)
1. Full push showed the giant entablature/QUEEN ◆ 1975 above the header → push deepened 3.5 → 4.3 with the opening's top above the frame; screen 5's pull limited to 3.9.
2. Backdrop fan panels were huge amber fields competing with the crimson accent → panel light at 62 %, bulbs at full.
3. The first 3.7 s barely moved → title sheen on 1.2, crown bulb 1 beats with the pulse.
4. The shadow behind the curtain was hidden by the pelmet's drop → drop 44 → 30 px, shadow figure 205 px, standing on the hem.
5. Screen 3 was static for ~4 s → slow 4 % creep 7.3–9.1, released on 10.1.
6. The jump of the figures between screens 3 and 4 → 10.1 stage flash (bulb ignition curve) covers it.
7. The author's shadow on the back wall lost its head above the fan (dark on dark) → 600 → 520 px, head on the lit panels.
8. Bolts were thin and behind the chorus → larger zigzag, nearer the axis, drawn over the chorus.
9. Gold apron lines poked out at the block's margins at the full push → margins painted lacquer.
10. Moving titles overlapped the header band in textcheck → passing titles reported only while wholly visible (G10).
11. "Out of the light" was a visible dark rectangle → the figure's colours sink toward the ground instead (`dark`).
12. Confession pose: arms out like a scarecrow → forearms bend in, hands open in front of him.
13. textcheck safe-area: the title at the 6 % push reached x 943 → push 4 %.

Full render 1 (`out/build_r1.log.keep`): all checks exit 0; `blackdetect (outside the fade window from 58.746485 s): 0 | in the fade window: 59.87`; **`WARN freezedetect: 4 / 8 / 12 / 50 s`** (2–4 s stretches where only the seam/pulse moved).

### Round 2 (render-1 contact sheet, strip_block, strip_fade; new stills at 375 px)
1. freezedetect stretches 4–6.3, 8–10, 12–14, 50–54 s → the house's sunburst rays turn very slowly (0.014 rad/s, also on the stage back wall), the velvet breathes (each fold's highlight drifts), and on screen 5 a slow relay chase runs round the fan (one panel per half beat) once the shadow stands. Verified on a 2.5 s still sequence 4.0–6.5 s encoded with the same x264 settings: freezedetect finds nothing.
2. The fade let the centre strip (title, "Ama kimin?") stay fairly bright until the leaves met → the house dims ahead of the leaves (94 % in the first 60 % of the fade): nothing bright closes last (G5).
3. The chorus read as dark lumps → brighter gold rims on the heads, larger lit singing mouths.
4. The author's shadow on the back wall was a hard cut-out → soft-edged cast shadow (blur 3 px); the shadows on the curtain 1.5 px.
5. Seconds had crept into film.js (ray drift, velvet sway, bulb/footlight decays, flash and bolt decays) → all written in beats now (`pos(t)`, `beatsAfter(t0, n)`); the only seconds left are the style's filament curve `bulbLevel()` (1.6× flash settling ~0.18 s, STYLE §5). Header comment corrected.
6. The footlights' uplight cones switched off in one frame as the dolly crossed s = 2 → they fade with the camera scale (checked 21.2 / 21.3 / 21.4).
7. The back-wall rays turned as a rigid half fan (one side would run out of rays late in the film) → rotation wrapped every two ray steps (seamless: long/short rays alternate, the ends sit below the floor line); checked at 54 s.
8. Caption: the recording-start bullet (f5) dropped — its fact carries a studio-count conflict.
Verified, not fixes: the 29.8 frame has no rectangle; bars 4–6 strip (`review/r2_strip_history.jpg`: sheens, needle run + bulb chase, snap-back, pull-back, nine footlights) and r2 dolly/rock/ghost/cut/end strips viewed; lyric grep over EP text files: nothing.
9. Checked the 3:4 crop of the cover (y 240–1680): header, dial, title, QUEEN ◆ 1975 and curtain inside; the empty card and calm lacquer below.
10. Darkest frames before the fade (0.1, 6.5, 41.2–41.3 light cut, 58.7): fraction of pixels above luma 26 = 0.20 / 0.22 / 0.27–0.24 / 0.15 (blackdetect needs > 0.02).

## 7. G1–G12
| # | How |
|---|---|
| G1 | One line: title/hook (1) → history (2) → the song's story (3: confession; 4: opera, rebellion, acceptance) → its meaning, the author (5) → closing (6). The picture follows the same line through one house. |
| G2 | Approved text, untouched (11 full sentences, two per screen, ≤ 16 words). |
| G3 | Fixed block x 40–1040, y 1236–1516 on every frame (cover: empty card), opaque lacquer, 52 px (not 53: the 42-character row needs −0.6 px tracking to fit 800 px at 52; 53 does not fit centred on the axis inside x 60–940). Key objects y 330–1222 (cover: dial top 350 … lip 1222; stage: figures 636–1196, fan 446–1012). |
| G4 | Below the block: flat lacquer (screen-space fill from 1516, 88 % → 100 %); the footlights and the pit reflection of the intro poster are above the block or removed. |
| G5 | Closing line 17.1 → 18.2 (3.79 s after landing; needs 2.83). Bulbs out 6 → 1 (17.3 … 18.1.5), footlights out 18.1, seam dies 18.1.5–18.2; fade 18.2 → 18.4: the house dims ahead of two lacquer leaves; 60.465 → 61.312 s flat dark ground (0.85 s). No untitled frame before the fade (the title is back on 17.3). |
| G6 | Not needed: everything fits 18 bars per row rule (whole-sentence budget is informational, screen 2 60 %/62 %). |
| G7 | `gen_lines` budget run before any film code (first run, then s2b moved to 5.3.5). |
| G8 | All timing from `timeline.json` (bar, beat); `ballad_in` (15.2) used for the shadow's entrance; no seconds in code. |
| G9 | `build.sh` encode = HC v7 (BT.709 tv, accurate swscale flags, no elst, 2 s GOP, CRF 17, faststart), tags/audio/elst/blackdetect/freezedetect checks. |
| G10 | No check loosened. Passing titles reported only while wholly visible; nothing hidden is reported; TEXTS stops at the fade. |
| G11 | No lyric anywhere (narration, captions, marks). |
| G12 | 0.2 s strips of every key action reviewed (review/r1_strip_*.jpg), contact sheet, strips of the block and the fade; `preview/sync_preview.mp4` built locally with the song. Not done by me: a real-time viewing with sound (I cannot play video); independent fact-check is the main session's step. |

## 8. Delivery (full render 3, `out/build_r3.log`; render 2 log kept as `out/build_r2.log.keep`) — `sh build.sh` EXIT 0
```
ızgara harita timeline.json (1/2 vuruş, ±0.001) · ızgara dışı: 0
kaynaksız sayı: 0
metin alanı: ortalama %7.1 · en yüksek %14.5 (kare alanına oran)
güvenli alan ihlali: 0 · çakışma: 0
readcheck: 29 OK, 0 BAD, 4 passing (title/artist/year while the camera dollies through)
done …/out/video.mp4 1839 frames 37s
blackdetect (outside the fade window from 58.746485 s): 0  | in the fade window: 59.63
freezedetect: no frozen stretch ≥ 2 s
```
ffprobe publish/final.mp4: one video stream only, 1080×1920, 30/1, 1839 frames, 61.30 s, yuv420p tv bt709/bt709/bt709 (build.sh: no audio, no elst).
Files: publish/final.mp4, publish/cover.jpg (frame 0.1), publish/caption.md, publish/alt_text.txt, review/contact.jpg, review/strip_block.jpg, review/strip_fade.jpg, review/r1_* and r2_* (still strips), preview/sync_preview.mp4 (local, with the song), stills/styleframes_375.jpg, CREDITS, STYLE_CHECK.md. Full renders used: 3 of 3.

## 9. Known issues / not solved
- Narration is 52 px, not the 53 px of G3 (see G3 row). 
- Whole-sentence reading budget is below 100 % on screens 1–4 (row rules pass; same as HC v7).
- On a screen change the old sentences stay visible outside the opening split for half a beat; TEXTS drops them at the screen's end (as HC).
- During the two camera travels (7.1–7.3 in, 17.1–17.3 out) the carved title passes huge across the top of the frame for ~1 s (reported as passing).
- The stage's crimson accent is small on screens 3–5 (his cravat); the amber fan dominates there by area (bent rule, STYLE_CHECK).
- The figures are simple polygon rigs (no walk cycle); his "turn" is a 3/4 narrowing.
- Not watched in real time with sound by me; Reels-editor sync not tested.
