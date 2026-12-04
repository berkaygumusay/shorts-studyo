#!/usr/bin/env bash
# Offline smoke test: syntax, skill files for every agent, skill installer, scheduler agent presets.
# Needs no network, GPU, agent CLI or API key. Run: tests/smoke.sh
set -euo pipefail
M="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
gec() { printf 'ok   %s\n' "$1"; }
dus() { printf 'FAIL %s\n' "$1"; exit 1; }

for f in "$M"/*.sh "$M"/zamanlayici/*.sh "$M"/tests/*.sh; do bash -n "$f" || dus "bash -n $f"; done; gec "shell syntax"
python3 - "$M" <<'PY' || dus "python syntax"
import sys, pathlib, ast
for p in list(pathlib.Path(sys.argv[1]).glob("bin/*.py")) + [pathlib.Path(sys.argv[1]) / "montaj/kur.py"]:
    ast.parse(p.read_text(encoding="utf-8"), str(p))
PY
gec "python syntax"
python3 -c 'import json,sys; json.load(open(sys.argv[1]))' "$M/ayar.json" || dus "ayar.json"; gec "ayar.json"

S="$M/.agents/skills/gta6-easteregg-shorts/SKILL.md"
head -1 "$S" | grep -qx -- '---' && grep -q '^name: gta6-easteregg-shorts$' "$S" && grep -q '^description: ' "$S" || dus "skill frontmatter"
grep -q '^<!-- MOTOR_KOKU -->' "$S" || dus "skill root marker"
[ "$(readlink "$M/.claude/skills/gta6-easteregg-shorts")" = ../../.agents/skills/gta6-easteregg-shorts ] || dus "claude skill link"
[ -f "$M/.claude/skills/gta6-easteregg-shorts/SKILL.md" ] || dus "claude skill link target"
grep -qx '@AGENTS.md' "$M/CLAUDE.md" || dus "CLAUDE.md -> AGENTS.md"
# yükleme kuralı (27 Kas, kullanıcı kararı): yalnız açık istekle ve Gizli; mesaj yok; zamanlayıcı onaysız açılmaz
grep -q 'açıkça istediğinde' "$M/AGENTS.md" && grep -q '\*\*Gizli\*\*' "$M/AGENTS.md" || dus "AGENTS.md upload rule"
grep -q 'mesaj göndermez' "$M/AGENTS.md" && grep -q 'zamanlayıcıyı kullanıcı onaysız açmaz' "$M/AGENTS.md" || dus "AGENTS.md message/scheduler rule"
gec "skill visible to Claude Code (.claude/skills), Codex and Antigravity (.agents/skills, AGENTS.md)"

Y="$M/.agents/skills/youtube-short-yukle/SKILL.md"
grep -qx 'name: youtube-short-yukle' "$Y" || dus "YouTube upload skill frontmatter"
grep -Fq '.agents/skills/youtube-short-yukle/SKILL.md' "$M/AGENTS.md" || dus "AGENTS.md -> YouTube upload skill"
gec "YouTube upload skill discoverable from AGENTS.md"

"$M/motor.sh" | grep -q 'motor.sh tara' || dus "motor.sh usage"; gec "motor.sh usage"

H="$T/home"; mkdir -p "$H"
HOME="$H" CODEX_HOME= CLAUDE_CONFIG_DIR= "$M/ajan-kur.sh" all >/dev/null
for d in .claude/skills .codex/skills .gemini/config/skills; do
  f="$H/$d/gta6-easteregg-shorts/SKILL.md"; [ -f "$f" ] || dus "install $d"
  grep -q "Motor kökü: \`$M\`" "$f" || dus "absolute root in $d"
done
mkdir -p "$H/.codex/skills/x"; echo mine > "$H/.codex/skills/x/SKILL.md"
HOME="$H" "$M/ajan-kur.sh" all --remove >/dev/null
[ -z "$(find "$H" -path '*gta6-easteregg-shorts*' -name SKILL.md)" ] || dus "remove"
[ -f "$H/.codex/skills/x/SKILL.md" ] || dus "foreign skill kept"
mkdir -p "$H/.codex/skills/gta6-easteregg-shorts"; echo mine > "$H/.codex/skills/gta6-easteregg-shorts/SKILL.md"
HOME="$H" "$M/ajan-kur.sh" codex >/dev/null 2>&1; grep -qx mine "$H/.codex/skills/gta6-easteregg-shorts/SKILL.md" || dus "no overwrite of foreign skill"
gec "ajan-kur.sh install / remove / no overwrite"

# scheduler presets: fake agents + fake scan, check the prompt arrives as the single last argument
R="$T/repo"; mkdir -p "$R/bin" "$R/zamanlayici" "$R/istemler"
cp "$M/motor.sh" "$R/"
cp "$M/bin/oyun.py" "$R/bin/"
cp "$M/zamanlayici/calistir.sh" "$R/zamanlayici/"
cp "$M/istemler/oto.md" "$R/istemler/"
K="$R/kanallar/easter-egg-lab/kuyruk"
printf '#!/bin/sh\necho stub\n' > "$R/bin/tara.py"; cp "$R/bin/tara.py" "$R/bin/dogrula.py"
chmod +x "$R/bin/tara.py" "$R/bin/dogrula.py"
mkdir -p "$T/bin"
# Ajan yönlendirmesi için flock taklidi. Gerçek kilit mekanizması bu testin dışında.
printf '#!/bin/sh\n[ "$1" = -n ] || exit 2\n: > "$2"\nshift 2\nexec "$@"\n' > "$T/bin/flock"
chmod +x "$T/bin/flock"
for a in claude codex agy; do
  printf '#!/bin/sh\nfor x; do son="$x"; done\nprintf "%%s|%%s\\n" "%s" "$(printf "%%s" "$son" | head -1)"\n' "$a" > "$T/bin/$a"; chmod +x "$T/bin/$a"
done
for a in claude:claude codex:codex antigravity:agy; do
  rm -f "$K"/oto-*.log
  PATH="$T/bin:$PATH" GTA6_AJAN="${a%%:*}" "$R/motor.sh" oto
  grep -q "^${a##*:}|İŞÇİ KOŞUSU" "$K"/oto-*.log || dus "preset ${a%%:*}"
  [ -f "$K/.uretim-kilit" ] && [ ! -e "$R/kuyruk" ] || dus "scheduler queue root"
done
rm -f "$K"/oto-*.log; PATH="$T/bin:$PATH" GTA6_AJAN= "$R/motor.sh" oto; grep -q 'atlandı' "$K"/oto-*.log || dus "no agent -> skip"
if PATH="$T/bin:$PATH" GTA6_AJAN=bogus "$R/motor.sh" oto; then dus "unknown agent should fail"; fi
(cd "$T" && PATH="$T/bin:$PATH" MOTOR_KUYRUK=ozel GTA6_AJAN=codex "$R/motor.sh" oto)
[ -f "$T/ozel/.uretim-kilit" ] && grep -q '^codex|İŞÇİ KOŞUSU' "$T"/ozel/oto-*.log || dus "relative scheduler queue override"
gec "scheduler presets: claude, codex, antigravity"
echo "all smoke checks passed"
