from array import array
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
import wave


ANIMASYON = Path(__file__).resolve().parents[2]
ARACLAR = ANIMASYON / "araclar"
PYTHON = ANIMASYON / "lemo-opuscar/.venv/bin/python"
FFMPEG = shutil.which("ffmpeg")
HZ = 48_000


@unittest.skipUnless(FFMPEG and shutil.which("ffprobe") and PYTHON.is_file(), "PA ses araçları kurulu değil")
class PaVoiceTest(unittest.TestCase):
    def run_tool(self, *args, env=None):
        result = subprocess.run(args, capture_output=True, text=True, env=env, timeout=45)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        return result.stdout

    def test_voice_mux_checks_beats_and_only_reads_song_for_preview(self):
        with tempfile.TemporaryDirectory(prefix="pa-voice-") as tmp:
            ep = Path(tmp)
            for alt in ("script", "audio/voice", "publish", "bin"):
                (ep / alt).mkdir(parents=True)
            (ep / "bolum.json").write_text(json.dumps({"profil": "animasyon/profiller/reels-tr.json"}))
            (ep / "timeline.json").write_text(json.dumps({"song_start": 0.5}))
            lead = 0.04
            lines = [
                {"id": f"s{i}", "kind": "narration", "t0": t0, "t1": t0 + 1.5,
                 "voice_at": t0 - lead, "voice": 0.94, "lead": lead}
                for i, t0 in enumerate((0, 2, 4))
            ]
            (ep / "script/lines.json").write_text(json.dumps({"dur": 6.5, "lines": lines, "fade": {"t0": 5.5}}))
            (ep / "audio/voice/words.json").write_text(json.dumps({row["id"]: [{"start": lead}] for row in lines}))
            (ep / "audio/voice/dur.json").write_text(json.dumps({row["id"]: row["voice"] for row in lines}))
            tone_length = round(0.9 * HZ)
            for i, row in enumerate(lines):
                samples = array("h", [0]) * round(HZ * lead)
                samples.extend(
                    int(6_000 * math.sin(2 * math.pi * (440 + 55 * i) * sample / HZ)
                        * min(1, (tone_length - sample) / (0.03 * HZ)))
                    for sample in range(tone_length)
                )
                if sys.byteorder != "little":
                    samples.byteswap()
                with wave.open(str(ep / f"audio/voice/{row['id']}.wav"), "wb") as audio:
                    audio.setparams((1, 2, HZ, 0, "NONE", "not compressed"))
                    audio.writeframes(samples.tobytes())
            final = ep / "publish/final.mp4"
            self.run_tool(FFMPEG, "-v", "error", "-f", "lavfi", "-i", "color=s=1080x1920:r=30:d=6.5",
                          "-vf", "setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709",
                          "-c:v", "libx264", "-preset", "ultrafast", "-threads", "2", "-bf", "0",
                          "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709",
                          "-color_trc", "bt709", "-movflags", "+faststart", "-use_editlist", "0", final)
            song = ep / "audio/song.flac"
            self.run_tool(FFMPEG, "-v", "error", "-f", "lavfi", "-i", "sine=frequency=990:sample_rate=48000",
                          "-t", "8", song)

            commands = ep / "ffmpeg.jsonl"
            wrapper = ep / "bin/ffmpeg"
            wrapper.write_text('#!/bin/sh\nexec "$PA_TEST_PYTHON" "$PA_TEST_WRAPPER" "$@"\n')
            wrapper.chmod(0o700)
            logger = ep / "ffmpeg.py"
            logger.write_text(
                "import json, os, sys\n"
                "with open(os.environ['PA_TEST_COMMANDS'], 'a') as log:\n"
                "    print(json.dumps(sys.argv[1:]), file=log)\n"
                "os.execv(os.environ['PA_TEST_FFMPEG'], ['ffmpeg', *sys.argv[1:]])\n"
            )
            env = dict(os.environ, PATH=f"{wrapper.parent}{os.pathsep}{os.environ['PATH']}",
                       PA_TEST_PYTHON=sys.executable, PA_TEST_WRAPPER=str(logger),
                       PA_TEST_COMMANDS=str(commands), PA_TEST_FFMPEG=FFMPEG)
            mux = self.run_tool("sh", ARACLAR / "pa/voice_mux.sh", ep, song, env=env)
            self.assertIn("PA_KONTROL voicecheck gecti", mux)
            preview = ep / "preview/sync_preview.mp4"
            self.assertTrue(preview.is_file())
            self.assertEqual(list((ep / "publish").iterdir()), [final])
            ffmpeg_calls = [json.loads(line) for line in commands.read_text().splitlines()]
            song_calls = [argv for argv in ffmpeg_calls if str(song) in argv]
            self.assertEqual(len(song_calls), 1)
            self.assertEqual(Path(song_calls[0][-1]).name, preview.name)
            self.assertIn("amix=", " ".join(song_calls[0]))
            self.assertIn("voicecheck: ok", self.run_tool(PYTHON, ARACLAR / "pa/voicecheck.py", ep))
            self.assertIn("ok moov mdat önünde: True",
                          self.run_tool(PYTHON, ARACLAR / "teslimcheck.py", ep, "--pa"))
