# How I build Shorts Studio with coding agents

A video and a news article can corroborate the same discovery. They still give an editor only one source of footage. That distinction is easy to miss when an agent sees a candidate marked “ready.”

I use this example to explain how I work with Codex and Claude Code on Shorts Studio, a Python and shell pipeline for producing short videos. The same repository supports two kinds of work. Coding agents help me change the software. During production, an agent uses that software to research a candidate, draft narration, and plan an edit.

## Give a new coding session a place to start

I keep shared instructions in [AGENTS.md](AGENTS.md). [CLAUDE.md](CLAUDE.md) points to the same file. The instructions direct a fresh session to the project notes, identify the command-line entry point, and spell out decisions that require my approval. The [production skill](.agents/skills/gta6-easteregg-shorts/SKILL.md) describes the steps for a specific job.

For a code change, I start with the smallest example that would expose a mistake. Here is a brief I could give an agent working on verification.

> Start with one video from channel A. Add an independent article supporting the same claim. Before changing the code, explain which counters should change. Show me a test that would fail if the article counted as footage. Use local fixtures and leave approval to the reviewer.

This gives me a way to review the proposed behavior before reading a patch. It also keeps a development task from turning into a live production run.

## Turn the distinction into a test

The repository includes this case in [test_dogrula.py](tests/test_dogrula.py). The test creates a temporary scan, passes an extra source to [the verifier](bin/dogrula.py), and reads the resulting JSON. These are the three fields I look at together.

| Field | Expected value | What an agent can infer |
| --- | --- | --- |
| `bagimsiz_kaynak` | 2 | Two sources support the candidate. |
| `video_kaynak` | 1 | Only one source supplies footage. |
| `durum` | `hazir` | The candidate is ready for human review. |

To run just that case from the repository root with pytest installed, use the following command.

```sh
python3 -m pytest -q tests/test_dogrula.py -k video_kaynak_ek_kaynagi_saymaz
```

When reviewing the diff, I check where each count is consumed. If the editor needs a second video, changing a label in the interface will not supply one. The next useful step is to find additional footage or pause the edit.

## Keep creative decisions separate from release checks

After I approve a candidate, the agent can work from transcripts and frame sheets to propose narration and a shot sequence. Scripts cut the excerpts and render the vertical video. [The validator](bin/kontrol.py) checks the resulting edit against rules for source balance, credits, captions, and timing.

Suppose a draft uses two clips from the same channel and gives that source too much screen time. My feedback to the agent is to identify the offending shots, revise the edit plan, and rerun the check. Changing the threshold would hide the very problem I asked it to catch.

The pipeline ends with a review package. I still watch the result. A validator can check that a credit exists. I have to judge whether the footage actually supports the narration.

## What I carry into the next session

I keep a short record of the decision, the example that exposed it, and the command that verifies it. If the same mistake can recur, I prefer a regression test. If the confusion concerns who may approve an action, I make that boundary explicit in the shared instructions. The [CI workflow](.github/workflows/checks.yml) also runs an installation and offline smoke test on pushes and pull requests.

That gives the next agent a concrete starting point. It can reproduce the decision, explain the evidence, and tell me exactly where it needs human judgment.
