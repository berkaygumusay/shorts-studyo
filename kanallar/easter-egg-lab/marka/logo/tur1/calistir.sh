#!/bin/zsh
D=/Users/berkay/Developer/easter-egg-lab-marka/logo/tur1
Y=$1
ISTEM="$(cat $D/ortak.txt)

$(cat $D/$Y.txt)

TASK: Use your built-in image generation tool to generate TWO separate variations of this logo (two separate generations, slightly different blotch layouts/letter details). After each generation, copy the ORIGINAL generated PNG from ~/.codex/generated_images/... UNMODIFIED with plain cp (no sips, no resizing, no conversion) to $D/${Y}1.png and $D/${Y}2.png respectively. Do not create any other files. Finally print the two paths and their pixel sizes."
codex exec --skip-git-repo-check -m gpt-6.2-sol -c model_reasoning_effort=high -c 'service_tier="priority"' -c 'notify=[]' -s workspace-write --ephemeral -C $D "$ISTEM" </dev/null > $D/log_$Y.txt 2>&1
