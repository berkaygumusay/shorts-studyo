# Animation production brief

## Project

Build one code-drawn vertical episode in `<EP>` about `<KARAKTER>` in the human-selected lemo-opuscar style `<STIL>`. Read the channel class guide, the animation pipeline contract, `animasyon/lemo-opuscar/core/README.md`, and the selected style's `STYLE.md` and `DEMO.md`. Deliver within the episode folder.

## Inputs

- `bolum.json` identifies the channel, format profile and program. `script/kanal.json` provides the same profile and the branding to the page.
- `research/facts.json` holds the verified facts. `script/narration.json` supplies the chosen character's cover title and approved screen text. When present, `audio/voice/` supplies the clip and word timings.
- `stil/secim.json` records the human's palette and style choice. `script/onay.json` records the human's text and Cartesia approval.
- `sahne.html`, `kapak-sahne.html`, `bindirme.html`, `bindirme-kapak.html`, `src/zaman.js`, `src/metin.js`, `src/marka.js`, `src/kapak.js`, `tools/gen_lines.mjs` and `build.sh` provide the shared production contract. Montserrat and its OFL are under `fonts/`.

## Hard rules

- Work in `src/sahne.js` and add episode-local `src/*.js` modules where needed. Keep the profile, program badge and closing credit intact. Leave `src/marka.js` untouched.
- Draw the character in code. Match the film appearance through costume, color, symbols and props. Use reference images off-frame. Avoid any claim that the drawing is a portrait of the actor's face.
- Keep key objects within the profile's object band. Protect the narration box and keep the opening badge away from the center half of the object band. Preserve the separate 3:4 cover composition.
- Preserve the scene and text timing contract. Use the approved text and human-selected style. Send approval decisions to the human.
- `publish/final.mp4` is silent. Profile outputs determine which platform receives licensed music. Before It Drops Instagram is narration only.
- Every required check must exit 0. Fix the episode when a check fails. Leave the validators and thresholds intact.

## Process

1. Translate the style guide into concrete rules for composition, type, palette and motion. Identify which frames prove the character is recognizable.
2. Plan each scene around a verified narrative beat. Give the opening, the main reveal and the last illustration distinct compositions.
3. Inspect a few representative frames with `build.sh kare` and the cover with `build.sh cover`. Review them at phone size.
4. Run `build.sh check` and `build.sh proxy` before a full build. Address all failures in the scene or authorized episode inputs.
5. Run `build.sh`, inspect the 12-frame contact sheet and review the profile's deliverables. Report any check that could not run.

## Load

Use `nice -n 15`, two render workers, FFmpeg with two threads and `LEMO_FF_THREADS=2`. Run one render at a time and at most three full renders per episode.

## Report back

Give the episode and deliverable paths, rendered duration, style, a two-sentence description of the main reveal, the result and exit code of each executed check, and any unresolved issue. Mark unverified visuals or outputs explicitly.
