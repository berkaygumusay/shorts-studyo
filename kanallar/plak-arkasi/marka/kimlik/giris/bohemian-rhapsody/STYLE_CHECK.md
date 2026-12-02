# STYLE_CHECK — art-deco → verifiable rules (intro page 002, Bohemian Rhapsody)

Source: `engine/lemo-opuscar/styles/art-deco/STYLE.md`. Each rule is checked by eye on `stills/final.jpg` (and the build stills).

| # | Rule (STYLE.md §) | How it is checked | Status |
|---|---|---|---|
| 1 | Ground is warm lacquer black, never neutral grey-black (§2) | sample ground pixels: R ≥ G ≥ B, no pure #000 areas next to gold points (§9 blackdetect) | viewed: final.jpg ground samples (13,9,6) (21,17,14) (11,10,8) (12,11,9) — warm, R>G>B, never #000; t=0 frame is a gold point + glow on the ray ground (mean ≈9/255, not pure black) |
| 2 | Gold is a banded metal gradient, not flat yellow (§2) | every gold line/letter uses `goldGrad` (dark–light–hot–light–dark) | in code (goldGrad on all keylines, banded vertical gradient on the title); viewed as banded metal in final.jpg |
| 3 | Signature stroke = engraved dark underline + gold line + hairline highlight (`gline`) (§2) | all keylines drawn with `gline`; no black cartoon outlines anywhere | in code (all keylines via gline); viewed in zooms of final: no black outlines |
| 4 | Volumes = hard edge + airbrush, one light direction (upper-left), gold rim on lit side (§2) | curtain pleats, pilasters, dial housing: hard-edged shapes with directional gradient; light from upper-left consistent | viewed: pleats, pilasters, dial housing are hard-edged with gradients lit from upper left; right side of curtain falls off darker |
| 5 | Motifs are structural, not stickers (§2) | sunburst = background behind crown; stepped setbacks = proscenium frame; dial = the progress device; gold band + fringe = curtain hem | viewed: sunburst = ground behind the crown, stepped setbacks = proscenium/pelmet, dial = progress device, fan ribs in the dial hub; (no chevron hem — hem is a gold band + fringe) |
| 6 | Three constants: warm black, gold, ivory (§3) | palette audit: only black/gold/ivory + one accent | viewed: black / gold / ivory light + crimson only (amber glass of the one lit segment is the bulb light) |
| 7 | ONE saturated accent, the only large saturated area (§3) | the crimson curtain is the only saturated area; nothing else saturated | viewed: the curtain is the only large saturated area |
| 8 | Six-digit hex everywhere (§3) | grep `#[0-9a-fA-F]{3}\b` in src → none | grep: main.js has only six-digit hex; deco.js (copied unchanged) has #000/#fff inside fan(), which this page never calls and whose mix() expands 3-digit hex anyway |
| 9 | Titles are architecture, drawn on in gold, then a sheen sweep (§4) | title sits in the proscenium entablature (carved name of the house), rises from the centre line, sheen sweep 2.6–3.4 s, settled at t=4 | viewed: title rises from its centre line (t=0.6 still), sheen sweep crossing at t=3.0 still, settled at t=4 |
| 10 | Everything unfolds from the centre (§5) | build: point → vertical axis hairline → frame lines spread outward symmetrically → title rises from its centre line | viewed in stills t=0, 0.3, 0.6, 1: gold point → axis hairline → frame lines spreading from the crown → title from its centre line |
| 11 | Bulbs have ignition overshoot (~1.6× flash settling ~0.18 s) (§5) | first dial bulb ignites at 2.2 s with 1.6× flash, settles by 2.4 s | viewed: t=2.24 still shows the segment at flash brightness (overshoot); t=2.5 settled; curve in code (1.6× at +0.035 s, ~1.06× at +0.18 s) |
| 12 | Mechanical easing; dials move like machinery with a small settle (§5) | needle swings with ease-in-out + small overshoot/settle into segment 1 | partly viewed: t=1.8 needle mid-sweep, t=2.5 settled on segment 1; overshoot/settle curve in code only (not frame-stepped) |
| 13 | Centre axis never drifts (§5, §6) | every element symmetric about x = 540 | viewed: everything mirrored about x=540 (only the upper-left light gradient is asymmetric, by intent) |
| 14 | Dials carry the plot; numbers without narration (§4, §8) | six-segment dial = six song sections; the needle + lit bulb = "we are in section 1" — no numerals drawn (text whitelist) | viewed: unlabelled six-segment dial, needle on 1, first bulb lit; no numerals |
| 15 | Not a gold-foil slideshow / not Art Nouveau / not flat vector / not 60s spy (§1) | volumes airbrushed, no whiplash curves or flowers, no silhouettes on flat colour | viewed: volumes airbrushed, no curves of Nouveau, no flat silhouettes |
| 16 | Don't copy a poster layout (§ header; DIRECTOR §11) | compare with `poster.jpg`: no title bar over stepped arch + diamond year badge combo | viewed side by side with poster.jpg (review sheets): different layout and subject |
| 17 | Gold point on pure black must not trip blackdetect (§9) | background wedges + glow lift the black slightly | viewed: t=0 frame has wedges + glow around the gold point |

## STYLE.md rules broken on purpose

1. **§4 Type (Limelight / Poiret One / Josefin Sans / Italiana).** These font files are **not on disk** (the demo's `fonts/` holds only their OFL licence texts and `fonts.css`; a search of the project and LIB found no TTF/WOFF of them) and downloads are not allowed. Substitutes from the project (`brand/kimlik/fonts/`, both OFL, both cover Ş İ Â Ğ):
   - Title: **Cinzel** (Bold) — a Roman inscriptional capital. Chosen on purpose for the concept: the title is the name carved into an opera house's proscenium, the "opera" half of "a rock band walks into an opera house". Its deco-ness comes from the gold metal fill, engraved keyline and the architecture around it, not from the letterform.
   - Header, artist, year: **Archivo** variable at width 125 (expanded) — a wide geometric-leaning sans that plays the role Josefin Sans plays in the style (tracked labels).
2. **§11/§3 "Never real names/lettering"** is overridden by the series rule only for the song title, artist name and year; no other real names, no lyrics, no likeness, no album/video imagery.
3. **§6 "At an emotional peak the protagonist fills ≥ 1/3 of frame"** — not applicable: the intro page has no character (the stage is empty, curtain closed) on purpose; the confessing narrator has not stepped out yet.
