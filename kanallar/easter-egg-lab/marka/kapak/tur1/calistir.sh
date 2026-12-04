#!/bin/zsh
D=/Users/berkay/Developer/easter-egg-lab-marka/kapak/tur1
Y=$1
ISTEM="$(cat $D/ortak.txt)

$(cat $D/$Y.txt)

TASK: Use your built-in image generation tool, with ref_logo.png as the reference image, to make TWO separate generations in the widest landscape size available:
- ${Y}_mono: strictly two-tone, only pure #000000 and #FFFFFF.
- ${Y}_sari: identical design idea, but add exactly ONE small accent in signal yellow #FFD400 (for example a few of the decorative marks, or a short underline) — the logo and the title stay white; yellow is under 5% of the image.
After each generation copy the ORIGINAL PNG from ~/.codex/generated_images/... UNMODIFIED with plain cp (no sips, no resizing) to $D/${Y}_mono.png and $D/${Y}_sari.png. Create no other files. Print paths and pixel sizes."
codex exec --skip-git-repo-check -m gpt-6.2-sol -c model_reasoning_effort=high -c 'service_tier="priority"' -c 'notify=[]' -s workspace-write --ephemeral -C $D --image $D/ref_logo.png -- "$ISTEM" </dev/null > $D/log_$Y.txt 2>&1
