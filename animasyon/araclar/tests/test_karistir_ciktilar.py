import hashlib
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from fixtures import TOOLS, write
from ortak import ffmpeg, ffprobe


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "ffmpeg/ffprobe bulunamadı")
class PlatformOutputsTest(unittest.TestCase):
    def test_platforms_keep_master_silent_and_voice_only_needs_no_music(self):
        ep = Path(self.enterContext(tempfile.TemporaryDirectory(prefix="mix episode's ")))
        write(ep / "bolum.json", {"profil": "animasyon/profiller/shorts-reels.json"})
        schedule = {"dur": 2, "mode": "voice", "fade": {"t0": 49 / 30}, "lines": [
            {"id": "intro", "kind": "narration", "t0": 0.1, "t1": 0.6, "voice_at": 0},
            {"id": "end", "kind": "narration", "t0": 0.6, "t1": 49 / 30, "voice_at": 0.53},
        ]}
        write(ep / "script/lines.json", schedule)
        write(ep / "audio/voice/dur.json", {"intro": 0.45, "end": 0.5})
        write(ep / "audio/voice/words.json", {
            "intro": [{"w": "Test", "start": 0.1, "end": 0.4}],
            "end": [{"w": "Done", "start": 0.07, "end": 0.45}],
        })
        master = ep / "publish/final.mp4"
        master.parent.mkdir()
        ffmpeg("-f", "lavfi", "-i", "color=c=gray:s=1080x1920:r=30:d=2", "-c:v", "libx264",
               "-preset", "ultrafast", "-threads", "2", "-bf", "0", "-pix_fmt", "yuv420p",
               "-vf", "setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709",
               "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709",
               "-color_trc", "bt709", "-use_editlist", "0", "-movflags", "+faststart", master)
        original = master.read_bytes()
        ffmpeg("-f", "lavfi", "-i", "sine=frequency=600:sample_rate=48000:duration=0.35",
               "-af", "adelay=100", ep / "audio/voice/intro.wav")
        ffmpeg("-f", "lavfi", "-i", "sine=frequency=400:sample_rate=48000:duration=0.43",
               "-af", "adelay=70", ep / "audio/voice/end.wav")
        music = ep / "audio/music.wav"
        ffmpeg("-f", "lavfi", "-i", "sine=frequency=170:sample_rate=48000:duration=3", music)
        meta = write(ep / "audio/music.json", {"lisans": {"tur": "CC0", "kaynak": "fixture"},
                                               "sha256": hashlib.sha256(music.read_bytes()).hexdigest()})

        def mix(expected=0):
            result = subprocess.run(["sh", TOOLS / "karistir.sh", ep], capture_output=True, text=True, timeout=60)
            self.assertEqual(result.returncode, expected, result.stdout + result.stderr)
            return result

        def audio_tracks(path):
            return ffprobe(path, "-select_streams", "a", "-show_entries", "stream=index").get("streams", [])

        mix()
        youtube = ep / "publish/youtube.mp4"
        instagram = ep / "publish/instagram.mp4"
        self.assertTrue(youtube.is_file())
        self.assertTrue(instagram.is_file())
        self.assertEqual(len(audio_tracks(youtube)), 1)
        self.assertEqual(len(audio_tracks(instagram)), 1)
        narration_only = instagram.read_bytes()
        self.assertNotEqual(youtube.read_bytes(), narration_only)
        self.assertEqual(master.read_bytes(), original)
        self.assertEqual(audio_tracks(master), [])
        write(ep / "script/lines.json", schedule | {"dur": 2.2})
        self.assertIn("görüntü süresi zamanlamayla eşleşmiyor", mix(1).stderr)
        self.assertEqual(instagram.read_bytes(), narration_only)
        self.assertEqual(master.read_bytes(), original)
        write(ep / "script/lines.json", schedule)
        youtube.unlink()
        music.unlink()
        meta.unlink()
        write(ep / "bolum.json", {"profil": "animasyon/profiller/reels-tr.json"})
        mix()
        self.assertEqual(instagram.read_bytes(), narration_only)
        self.assertFalse(youtube.exists())
        self.assertEqual(master.read_bytes(), original)
