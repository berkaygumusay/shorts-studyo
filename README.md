[English](README.md) · [Türkçe](README.tr.md)

# GTA 6 Easter Egg Shorts Engine

**New GTA 6 easter egg found? This engine checks it against two sources, builds a credited vertical Short, and leaves it for your review. It never uploads.**

A shell + Python pipeline with an agent skill that works the same way in **Claude Code, Codex and Antigravity**. The scripts do the cutting, rendering and rule checks, and your coding agent writes the script and edit plan.

[![Checks](https://github.com/berkaygumusay/shorts-studyo/actions/workflows/checks.yml/badge.svg)](https://github.com/berkaygumusay/shorts-studyo/actions/workflows/checks.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE) ![Python 3.10+](https://img.shields.io/badge/python-3.10%2B-blue) ![Agents](https://img.shields.io/badge/agents-Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20Antigravity-6f42c1) ![Status](https://img.shields.io/badge/status-beta-orange)

## How it works

```mermaid
flowchart LR
  T["Scan<br/>YouTube search<br/>(motor.sh tara)"] --> V["Verify<br/>≥ 2 independent sources<br/>(motor.sh dogrula)"]
  V --> H{"You approve<br/>(motor.sh onayla)"}
  H --> C["Collect<br/>short excerpts · credits<br/>transcript · frame sheets"]
  C --> W["Agent writes<br/>script + edit plan"]
  W --> R["Render 9:16<br/>captions · cards · music"]
  R --> K{"Rule check<br/>(kontrol.py)"}
  K -- pass --> P["Review package<br/>kanallar/easter-egg-lab/inceleme/"]
  K -- fail --> W
```

Every package goes through a **human gate twice**: once when you approve a candidate, and again when you watch the result and upload it yourself.

## Why not just clip it yourself?

| | Clipping by hand | With this engine |
|---|---|---|
| Is the easter egg real? | One video, take it or leave it | Needs ≥ 2 independent sources; mods, old games, fakes flagged |
| Credits | Easy to forget | `clip: @channel` on screen + links in the description, checked |
| Excerpt length | Whatever looks good | ≤ 4 s in a row per source, no source > 55 %, ≥ 2 sources |
| Source audio | Often left in | Always muted; your own narration and music |
| Spoilers / nudity | Noticed late | Blocklist on titles, plus frame sheets for you to check |
| Upload | Instant | Never automatic; you review first |

## Install (about a minute)

```sh
git clone https://github.com/berkaygumusay/shorts-studyo && cd shorts-studyo
./install.sh
```

`install.sh` checks `python3` (3.10+), `ffmpeg`, `yt-dlp` and [`uv`](https://docs.astral.sh/uv/), prints the install command for anything missing (it never uses `sudo`), caches the Python dependencies through `uv`, and builds the git-ignored animation environment (`animasyon/lemo-opuscar/.venv`, `node_modules`, headless Chromium) plus `arayuz/node_modules`. Run it again whenever those folders are missing (a fresh worktree, a removed worktree, a cache prune). Options:

```sh
./install.sh --whisper        # also download faster-whisper now (else: on first transcription)
./install.sh --agent all      # also install the skill globally for claude, codex and antigravity
```

Transcription is bundled (`bin/transkript.py`, faster-whisper). It uses an NVIDIA GPU when one is present and the CPU otherwise.

## Existing Easter Egg Lab data

The default data roots are under `kanallar/easter-egg-lab/`. Close Shorts Stüdyo and stop the scheduler before migrating an existing checkout. From the repository root, run `python3 bin/eel_tasi.py --kuru` and review its output before running `python3 bin/eel_tasi.py --uygula`. The migration manifest supports `python3 bin/eel_tasi.py --geri` as long as the migrated data is unchanged. Resolve active roots with `python3 bin/oyun.py yol <root>`.

## Use it with your agent

Open the folder in your agent and say **"run the GTA 6 easter egg Shorts engine"** (or "find new GTA 6 easter eggs"). All three load the skill from the repo:

| Agent | Start | Reads |
|---|---|---|
| Claude Code | `claude` in this folder | `CLAUDE.md` → `AGENTS.md`, `.claude/skills/` |
| Codex | `codex` in this folder | `AGENTS.md`, `.agents/skills/` |
| Antigravity | open as workspace, or `agy` in this folder | `AGENTS.md`, `.agents/skills/` |

Want it from any folder? `./ajan-kur.sh all` copies the skill to `~/.claude/skills`, `~/.codex/skills` and `~/.gemini/config/skills`. `./ajan-kur.sh all --kaldir` removes only what it installed.

Text-to-speech: `./motor.sh seslendir <job>` uses Cartesia and reads only `CARTESIA_API_KEY`. In Shorts Studio the app's secret broker supplies the key only when synthesis requires a paid call; cached audio needs no key. Anything else that produces `kanallar/easter-egg-lab/isler/<job>/ses/anlatim/ham.mp3` works too; add your own TTS with `claude mcp add`, `codex mcp add` or `agy mcp add`.

## Run it by hand

```sh
./motor.sh tara                    # scan for new easter eggs       -> kanallar/easter-egg-lab/kuyruk/TARAMA-*.md
./motor.sh dogrula                 # two-source rule                 -> kanallar/easter-egg-lab/kuyruk/ONAY.md
./motor.sh onayla <candidate_id>   # YOU approve
./motor.sh topla <job> <candidate_id>   # download, credits, transcript, frame sheets
#   agent: istemler/yaz.md (script) -> TTS -> istemler/kurgu.md (cekimler.json)
./motor.sh sik <job>               # tighten narration to ~3.5 words/s
./motor.sh zaman <job>             # word timings
./motor.sh bitir <job>             # render + rule check + package  -> kanallar/easter-egg-lab/inceleme/<date>-<job>/
./motor.sh muzik-gecici <job>      # placeholder music bed, marked temporary (swap for licensed music before publishing)
```

### Other games

GTA 6 is the default. For another game, scan with a game name and a content type (types live in `ayar.json > turler`; some are not generatable yet):

```sh
./motor.sh tara --oyun "<game>" [--kisa-ad X] [--takma X] [--yayinci X] --tur easter-egg
./motor.sh dogrula --oyun "<game>"    # queue: kanallar/easter-egg-lab/kuyruk/<game-slug>/, ids: <game-slug>--<topic>
```

Set `ayar.oyun` ({ad, kisa_ad, takma_adlar, yayinci}) in the job's `cekimler.json`: the hook must name the game in its first sentence, the top band reads `<TOPIC> IN <SHORT NAME>?` (`--kisa-ad` only affects the band; `<game-slug>` is the lowercase ASCII slug of the full `--oyun` name, e.g. `red-dead-redemption-2`), and the "Not affiliated with …" line follows the publisher. Without `ayar.oyun` everything behaves as GTA 6.

Run `./motor.sh` with no arguments for the full list. Command names are Turkish. The [reference](docs/REFERANS.md) explains every command, rule and style key.

## Local server (the native app's back end)

The native macOS app is the only interface; there is no web UI. `./motor.sh arayuz` is the local HTTP/JSON server the app starts and supervises; it listens on `127.0.0.1` only (default port 4317, `ARAYUZ_PORT` to change it). It drives the same pipeline in two human-gated steps: you choose a topic (that click is the engine's approval), then you approve the script (that click starts the paid voice and render). The agent is always the real, sandboxed Claude agent (macOS only, needs a token in the Keychain, see [arayuz/README.md](arayuz/README.md)); there is no fake-agent mode, so every run spends your Claude subscription. Nothing is uploaded or sent. The server serves no pages: `GET /` is a 404 and the one-time token line on stdout is read by the app, not opened in a browser. Setup, sign-in and the security model: [arayuz/README.md](arayuz/README.md).

## Native macOS app (Shorts Stüdyo)

`./motor.sh masaustu` builds (only when the sources changed) and opens the native macOS app "Shorts Stüdyo", which starts and supervises `./motor.sh arayuz` itself. The app is built into `~/Library/Caches/shorts-studyo/<hash of the repo path>/` (override with `STUDYO_CIKTI`), never into the repo. If `./motor.sh arayuz` or the app is already running, nothing is rebuilt and the existing app is opened. `ARAYUZ_*`, `MOTOR_*`, `UV_OFFLINE` and `STUDYO_SUNUCU` from your shell are passed on (`open --env`). `STUDYO_SUNUCU=duman` (with `ARAYUZ_TEST=1 UV_OFFLINE=1`) runs the fake demo server instead of the real engine; `STUDYO_DEPO` names the repo when the app is run without the packaged `Info.plist`. Nothing is uploaded or sent. Details: [masaustu/README.md](masaustu/README.md).

## Scheduler (off by default)

A systemd timer template scans three times a day. It produces videos only if you pick an agent:

```sh
GTA6_AJAN=codex ./motor.sh oto        # or claude / antigravity; one manual run
```

The [reference](docs/REFERANS.md#zamanlayıcı-varsayılan-kapalı) covers installing the timer. It never approves candidates and never uploads.

## Copyright habits (read this)

- Credit the discoverer: `clip: @channel` on screen, with the channel and link in the description and pinned comment.
- Use short excerpts only, mute the source audio, never use in-game radio music, and add your own narration, captions and analysis layers.
- Ask clip owners for permission: `./motor.sh izin <job>` prints the messages. **The engine never sends them; you do.**
- **Credits are not a licence.** Content ID claims or strikes can still happen. These rules are rules of thumb, not legal advice. You are responsible for what you publish.
- No spoilers, cutscenes or nudity. Look at the frames yourself.

## Limits

> **Beta.** Built and used on Linux (Arch) with an NVIDIA GPU. macOS should work but is untested, and Windows needs WSL.

- Scanning covers YouTube only. News checks happen in the agent step.
- Framing and arrow/circle positions are set by the agent from frame sheets, not detected automatically.
- The audio is measured (LUFS, freezes) but nobody listens to it except you.

## Documentation

| Guide | Language |
|---|---|
| [Reference: commands, rules, cekimler.json, style, host mode](docs/REFERANS.md) | Turkish |
| [Agent skill](.agents/skills/gta6-easteregg-shorts/SKILL.md) | Turkish |
| [Step prompts](istemler/) | Turkish |
| [Permission request template](kanallar/easter-egg-lab/izin/SABLON.md) | English messages, Turkish notes |

## License and issues

[MIT](LICENSE). Based on the MIT-licensed work of fornhere (see LICENSE). The bundled Montserrat font is under the [SIL OFL 1.1](montaj/font/Montserrat-OFL.txt). Not affiliated with Rockstar Games. Found a problem? [Open an issue](https://github.com/berkaygumusay/shorts-studyo/issues).
