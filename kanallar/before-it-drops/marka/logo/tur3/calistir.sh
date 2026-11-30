#!/bin/zsh
D=${0:A:h}; Y=$1
ISTEM="$(cat $D/ortak.txt)

$(cat $D/$Y.txt)

TASK: Use your built-in image generation tool to generate ONE avatar logo for this direction. After generation, copy the ORIGINAL generated PNG from ~/.codex/generated_images/... UNMODIFIED with plain cp to $D/${Y}.png. Do not create any other files. Finally print the path and its pixel size."
codex exec --skip-git-repo-check -m gpt-6.2-sol -c model_reasoning_effort=high -c 'service_tier="priority"' -c 'notify=[]' -s workspace-write --ephemeral -C $D "$ISTEM" </dev/null > $D/log_$Y.txt 2>&1
echo "$Y exit $?"
