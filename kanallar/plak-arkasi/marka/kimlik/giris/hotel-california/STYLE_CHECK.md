# STYLE_CHECK — silkscreen-poster → Hotel California intro (No. 003)

Verifiable rules taken from `LIB/styles/silkscreen-poster/STYLE.md`. Each line is checked on the final still (`stills/final.jpg`).

| # | Rule (STYLE.md §) | Check on the still |
|---|---|---|
| 1 | Opaque flat inks only, later ink covers earlier (§1) | no transparency between inks; no halftone, no line work |
| 2 | **No gradients**: skies and haze are stepped bands (§1, §3) | sky, ground and door glow are flat colours + thinning stripes |
| 3 | ≤ 6 inks, assigned by role (sky1, sky2, far, mid, near, accent) + optional lit-face ink (§3) | count the inks in `PAL` (src/poster.js) |
| 4 | Values step far (light) → near (dark); depth is value, never blur (§3) | foreground darkest, horizon lightest of the night inks; no blur anywhere |
| 5 | Accent is rare: the light source / the one route / the key item (§3) | accent ink only on the sun (the road's centre dashes are `near`) |
| 6 | Paper is a colour, the brightest thing on the sheet (§3) | the road, the corridor floor, the light behind the sun and the stucco façade are bare paper |
| 7 | Text inks chosen by contrast (WCAG) against the ink underneath (§3) | `pickInk` ≥ 4.5 for small text, ≥ 3 for display |
| 8 | Registration: each layer offset 1–3 px; slivers of bare paper (§1) | one offset per ink, length clamped to 1.2–3 px; thin paper slivers at ink edges |
| 9 | Overprint trap: faint multiply ghost under each ink (§1) | darker sliver where ink laps over ink |
| 10 | Ink thickness: light rim TL, dark rim BR, fills only (§1, §9) | `ink(... sheen)`; no strokes on unioned paths |
| 11 | Paper: cream stock, fibres; mottle ~55 % multiply, pinholes ~75 % (§1, §2) | `inkFinish` once over the sheet |
| 12 | Hard edges everywhere; shapes as Path2D fills (§2) | no anti-aliased soft shapes, no shadows-with-blur |
| 13 | Condensed display face for names; letter-spaced sans for labels (§4) | title in a condensed heavy cut; header/artist line tracked out |
| 14 | Headers printed into the sky, tracked out; text printed last (§4) | title + header sit on the night sky and arrive in the last pulls |
| 15 | Pulls linear and steady, ragged squeegee front; no fade anywhere (§5) | render(t): wipe clips with linear p; no alpha ramps |
| 16 | Accent ink starts half a beat after the main ink of its layer (§5) | sun pull starts 0.4 s after the near pull starts (near 1.9–2.4, sun 2.3–2.7), on its own small screen inside the door |
| 17 | Ink bead round, not jagged (§9) | squeegee from `silk.js` |
| 18 | Don't copy a real poster's composition / lettering / logo (header) | original composition; no album-cover elements |

## Rules intentionally bent

- **"Never copy … lettering, name … never name a real agency"** → the poster carries real names (HOTEL CALIFORNIA, Eagles, 1976). Allowed by the series rule (song title, artist, things named in the song). No real lettering is imitated; the type is Archivo set by us.
- **Font family** → STYLE.md suggests Big Shoulders Display / Outfit; those files are not on disk and downloading is not allowed. Substitute: **Archivo variable** (wdth 62–125, wght 100–900, already in `brand/kimlik/fonts/`): wdth 62 / wght 900 for CALIFORNIA (the condensed display face), wdth 125 / wght 800 for HOTEL (expanded, tracked — a deliberate contrast cut), wdth 112.5 / wght 600–700 for the tracked labels (header, EAGLES · 1976). Same roles, one family.
- **Paper border vs. full bleed** → a portrait sheet normally has a dark info band at the foot. Here the foot of the frame is the road coming at the viewer (and is covered by the Reels UI anyway), so the information sits in the sky like a full-bleed print; a narrow paper border is kept so it reads as a poster object.
- **"Day palette" travel-poster convention** → the sky is a night palette; the sunset bands that a travel poster puts in the sky are moved *inside the hotel door*. This is the concept, not a slip (see NOTES.md).
