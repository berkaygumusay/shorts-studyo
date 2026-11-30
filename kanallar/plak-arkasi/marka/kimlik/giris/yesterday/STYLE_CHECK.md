# STYLE_CHECK — Watercolor Brush → "Yesterday" intro page

Verifiable rules taken from `LIB/styles/watercolor/STYLE.md`. Each is checked by eye on `stills/final.jpg` (and the build stills) at full size and at 375 px.

| # | Rule (STYLE.md §) | How it is checked on this page |
|---|---|---|
| 1 | One warm fibrous paper sheet under everything, drawn first every frame (§1, §2) | `src/paper.jpg` (from `src/paper.py`, the demo generator resized to 1080×1920) is the first draw call of `render(t)` |
| 2 | Paper is also the eraser: paper-coloured mist washes things away (§1, §5 "Mist erases") | the erasure is a clipped copy of `paper.jpg` with a wavy edge — never a flat fill |
| 3 | Everything is individual brush strokes: ribbon at partial opacity + bristle tracks with flying white (§1, §2) | a thin pooled wash under each body, then visible `mk()` / `drawS()` dry-brush passes with bristle tracks on top (11 across the blanket, 8 along the headboard, 4 on the piano, plus wall/floor passes and all edges/folds/keys); no `strokeRect`, no vector outline |
| 4 | Washes darken at pooled edges (3 jittered passes) (§2) | v2: every wash goes through `paintWash`: the 3‑pass jittered wash + a pooled dark rim + wet-in-wet charges + backrun blooms + granulation in a seeded paper-tooth/mottle field; shadows and light are soft wet glazes (`glow`) |
| 5 | No vector outlines; a darker edge stroke along a form is the only "line" (§1) | headboard / piano / blanket edges are `edgeOf`-style strokes, nothing else |
| 6 | Things paint themselves in, structure before detail (§1, §5) | order: wall wash wipe → piano body → headboard → blanket body → folds → pillows' shadows → accents |
| 7 | Paper is the white; never paint pure white (§3) | pillows, sheet fold, piano keys and the light patch are reserved paper (paper image or untouched), no `#fff` anywhere |
| 8 | Darker = more passes, 3–5 hues + ink (§3) | hues: wall warm grey, blanket slate blue, wood brown, morning gold (+ ink) |
| 9 | One accent reserved for one element (§3) | morning gold is used only for the light (wall panes, the shaft across the bed and floor, its touch on the piano's music) |
| 10 | Ink = warm near-black `#2b2520` / brown `#3d3129` for text and edges only (§3) | text and darkest edges only |
| 11 | Elegant serif for the title, hand for notes, small tracked caps for labels (§4) | substitutes, see "Breaks" |
| 12 | Text never covered; labels never cover the subject (§6 framing) | title block sits on clean paper above the painting; mist never touches text |
| 13 | Generous paper margins; one hero subject per view (§6) | one bed, vignetted to paper on every side |
| 14 | Pure function of `t`, every stroke built under a fixed seed (§2, §9) | all strokes built in `init` inside `withSeed`; `render(t)` uses no RNG |
| 15 | Cache finished objects as sprites (§2, §9) | finished groups are cached as canvases; only groups still being painted are drawn stroke by stroke |
| 16 | Smooth easing, nothing jitters (§5) | `ss` / `eio` / `eo` only |
| 17 | Transitions: brush-edge wipes, mist; no hard cuts/dissolves (§6) | wall = wavy brush-edge wipe, title = soft left-to-right reveal, erasure = paper mist moving in from the right (sideways, not rising: it stops mid-bed) |

## Rules this page breaks on purpose

1. **No annotation layer** (§1 "An annotation layer…", §8 "Specimen + note"). The brief forbids notes, labels and numbers on this page; the only text is title, artist, year and series header. The quiet title is kept.
2. **Real names on screen** ("Yesterday", "The Beatles"). The series rule overrides the style's generic restraint for the song title and artist.
3. **Typefaces are substitutes.** Cormorant Garamond, Caveat and IBM Plex Mono are not on disk (the demo's `fonts/` folder was never fetched) and nothing may be downloaded. IM FELL English Italic (core subset, Latin only) stands in for both the elegant title serif and the handwriting hand; IM FELL English Roman (full TTF, has Ş İ Â Ğ) stands in for the tracked label caps of the series header, with the figures "001" in Cinzel because IM FELL has only old-style figures. See NOTES.md.
4. **An interior, not a naturalist subject.** The style's references are field journals and landscapes; here the "specimen" is a bed in morning light. Grammar kept (one specimen on a paper sheet, painted in), subject changed for the song.
5. **"Numbers are real; the palette can carry data"** (§1, §3) does not apply: the palette carries mood (morning), not data. The year 1965 is the only number.
6. **Two small non-stroke helpers**: the pillows' inside shading is a gradient wash clipped to the paper reserve, and the window-light reserve has a pre-blurred soft edge. Both are tints inside / around reserved paper, not outlines or white paint.
7. **v2: the ghost under the mist is a blurred copy of the painting** (5 px at 27 %). Blur is not a brush mark, but it shows the picture going soft as memory does, and it removes the hard seams a crisp ghost gave.
