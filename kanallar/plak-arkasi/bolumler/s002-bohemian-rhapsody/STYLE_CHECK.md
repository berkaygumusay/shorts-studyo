# STYLE_CHECK — art-deco → verifiable rules (film s002 · Bohemian Rhapsody)

**v2 notes:** narration now one sentence at a time, Archivo condensed 500, −0.8 px, 54 px (rule-bent 2 updated). New deco devices: the back-wall fan splits into two halves hinged at the hub (§6 symmetric split) to reveal a stepped-arch doorway; a programme ribbon unrolls symmetrically from the axis (§5); a grand piano with a gold harp (§2 airbrush + gline). Every transition is still a camera move on the axis, a split, or a flash/light cut (no dissolve).

Source: `engine/lemo-opuscar/styles/art-deco/STYLE.md` (+ the approved intro poster's own check, `intro/STYLE_CHECK.md`).
"How checked" is what I look at on stills / strips / the contact sheet. Status is filled in the self-critique rounds (NOTES.md).

| # | Rule (STYLE.md §) | How it is checked | Status |
|---|---|---|---|
| 1 | Ground is warm lacquer black, never neutral grey-black (§2) | ground samples R ≥ G ≥ B (#0d0b09 / #060504 / #090706); the fade ends on #0b0907 / #090706 | in code + viewed (cover, end frame) |
| 2 | Gold is a banded metal gradient (§2) | every keyline/letter via `goldGrad`/`gline`; title banded vertical gradient | in code; viewed on cover |
| 3 | Signature stroke = engraved underline + gold line + hairline highlight (`gline`) (§2) | all keylines (proscenium, dial, fan, block card, header rules, scales, mic) via `gline`; no black outlines | in code; viewed |
| 4 | Volumes = hard edge + airbrush, light from the upper left, gold rim on the lit side (§2) | curtain pleats, pilasters, figures (two faceted planes: lit left / shade right, gold rim on the left edge), choir busts | viewed on 22.5, 36.6 |
| 5 | Motifs are structural, not stickers (§2) | sunburst = ground; stepped setbacks = proscenium/pelmet; the dial = the progress device; the fan = the back wall (the same dial) ; the notched double keyline = the narration card | viewed |
| 6 | Three constants: warm black, gold, ivory (§3) | palette audit per screen | viewed |
| 7 | ONE saturated accent, the only large saturated area (§3) | crimson curtain (and his cravat, a small touch of the same colour = the confession). The backdrop fan's lit panels are amber light — kept at 62 % so they don't compete as a colour field | viewed; bent slightly (amber light fields on screens 4–5, see below) |
| 8 | Six-digit hex everywhere (§3) | `grep -nE "#[0-9a-fA-F]{3}\b" src/*.js` → only in `deco.js` (copied unchanged; `mix()` expands) | grep |
| 9 | Titles are architecture, gold, with a sheen sweep (§4) | the title is carved in the entablature; v2: one sheen sweep on 1.2 (cover framing) | strip (v2r3_hook) |
| 10 | Everything unfolds from the centre (§5) | the curtain splits on the seam; every narration row opens from the axis; screen change = a symmetric split of the card; the end leaves close to the axis | strips |
| 11 | Bulbs have ignition overshoot ~1.6× settling ~0.18 s (§5) | `bulbLevel()` used for dial bulbs, fan bulbs, footlights, follow spots, bolts | in code; strip at 6.x (footlights) |
| 12 | Mechanical easing with a small settle (§5) | needle, camera dolly, scales, his steps: `settle()` (ease-in-out to 1.045, settle) | strips |
| 13 | The centre axis never drifts (§5, §6) | house and stage cameras are zooms about points on x = 540 only. Off-axis staging: screen 5 (mother left, son right; resolves to the axis when he walks into the centred door), screens 9–10 (piano left, microphone at x 680, shadow at x 620 — does NOT resolve: bent rule 7) | in code; viewed |
| 14 | Dials carry the plot (§4, §8) | crown dial needle + bulbs (screens 1, 2, 6) and the back-wall fan (screens 3–5) light section by section; no numerals | viewed |
| 15 | Transitions are splits / doors / shape matches, never a generic dissolve (§6) | 7.3 symmetric split of the curtain + dolly through the seam; dial → back-wall fan (shape match); 9.2 the fan splits into two leaves → doorway; 17.2 pull back + curtain closes; 18.2 leaves sliding shut; the text card changes by a symmetric split. Two stage-camera cuts hidden under light (10.4 flash, 14.1 light cut) | strips |
| 16 | Characters are deco: ~7 heads, tapered, faceted planes, almond/arc eyes, one-stroke nose (§2) | `stage.js man()/mother()`: 7.2 heads, two planes, arc eyes, one-stroke nose | viewed 22.5 |
| 17 | At an emotional peak the protagonist fills ≥ 1/3 of frame height (§6) | he is 560 stage px (×1.1 since 2026-11-17 → ~616 px) tall on screens 3–4 (frame 1920 → 32 %; of the picture area 180–1390 → 51 %) | viewed |
| 18 | Not a gold-foil slideshow / not Nouveau / not flat vector / not spy title (§1) | things move, have volume; no whiplash curves | viewed |
| 19 | Don't copy a poster layout (§ header, DIRECTOR §11) | contact sheet next to `styles/art-deco/poster.jpg` | viewed (different layout, different subject) |
| 20 | A gold point on pure black must not trip blackdetect (§9) | build.sh blackdetect (outside the fade window) = 0 | build log |

## Rules bent on purpose
1. **§4 Type.** Limelight / Poiret One / Josefin Sans / Italiana are not on disk (only OFL texts in the demo); no downloads. Title in **Cinzel** Bold (the name carved into the opera house, as in the approved intro poster), labels and narration in **Archivo** (header semi-expanded 600; v2 narration condensed **500**, −0.8 px tracking, **54 px**, so the longest row fits 800 px centred on the axis; closing line 700, 84 px).
2. **§4 Subtitle card.** The style's card unfolds from the centre and sits per line; the series rule is one fixed block at the foot. Kept: the lacquer card, the double notched gold keyline and the from-the-centre opening. v2 (G13): one sentence at a time; each sentence prints in a quarter beat by a symmetric split of the whole card from the axis (inside: the fresh card + the new sentence; outside: the old one). 54 px (style says ~40–42).
3. **§3 One accent.** The crimson of the curtain is the accent (the confession is behind it); the young man wears a small crimson cravat (the same thread). On screens 4–5 the back-wall fan's lit panels are amber light fields; their fill is held at 62 % and they are light, not a second paint colour.
4. **§11/§3 real names.** Song title, QUEEN, 1975 and the people named in the approved narration (Mercury, Brian May) appear under the series rule; no likeness: the figures are generic deco characters, not portraits.
5. **§5 Characters on twos.** Figures move on ones like the camera: their moves are short mechanical steps (half a beat with settle), no walk cycles that would need stepping.
6. **"No fade" — HC's silkscreen rule does not apply here**; the end is house lights going down (bulbs out in reverse, the seam dies) and two lacquer leaves sliding shut (the style's "leaves sliding shut over the live shot"), with the picture dimming under them.
7. **§5/§6 the axis.** Screens 9–10 stage a grand piano at left and the microphone at x 680 (its shadow at x 620): the composition stays off-axis for ~10 s (the cameras themselves stay on the axis). Accepted so the piano reads whole and does not collide with the microphone.
