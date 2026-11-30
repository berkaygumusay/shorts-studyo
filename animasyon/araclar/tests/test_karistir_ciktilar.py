import hashlib
import os
import shutil
import subprocess
import unittest

from fixtures import TempRepoTest, prepare_mix_repo, style_fixture, write
from ortak import ffmpeg, ffprobe


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "ffmpeg/ffprobe bulunamadı")
class PlatformOutputsTest(TempRepoTest):
    def setUp(self):
        super().setUp()
        self.ep = self.ep.with_name("mix episode's cut")
        prepare_mix_repo(self.root, self.tools)
        self.library = self.root / "library"
        self.env = dict(os.environ, MOTOR_MUZIK=str(self.library), DENEME="1")
        self.meta = {"kanal": "x", "profil": "animasyon/profiller/shorts-reels.json"}
        write(self.ep / "bolum.json", self.meta)
        self.style = style_fixture(self.ep)
        narration = write(self.ep / "script/narration.json", {"lines": [
            {"id": "intro", "text": "Test"}, {"id": "end", "text": "Done"},
        ]})
        self.source = {"metin_sha256": hashlib.sha256(narration.read_bytes() + b"\0").hexdigest()}
        self.approval = self.source | {"onaylayan": "Test", "tarih": "2026-11-30"}

    def mix(self, expected=0, ep=None):
        result = subprocess.run(["sh", self.tools / "karistir.sh", ep or self.ep], env=self.env,
                                capture_output=True, text=True, timeout=60)
        self.expect(result, expected)
        return result

    def test_gates_fail_in_order_without_writing_any_files(self):
        ep = self.ep
        source = ep / "audio/voice/kaynak.json"
        music = ep / "audio/music.wav"
        self.assertIn("karistir: stil:", self.mix(1).stderr)
        write(ep / "stil/secim.json", self.style | {"id": "unknown"})
        self.assertIn("karistir: stil:", self.mix(1).stderr)
        write(ep / "stil/secim.json", self.style)
        self.assertIn("karistir: onay:", self.mix(1).stderr)
        write(ep / "script/onay.json", self.approval)
        write(source, {"metin_sha256": "wrong"})
        self.assertIn("karistir: ses:", self.mix(1).stderr)
        write(source, self.source)
        for identity in ("intro", "end"):
            (source.parent / f"{identity}.wav").touch()
        music.write_bytes(b"synthetic music")
        digest = hashlib.sha256(music.read_bytes()).hexdigest()
        info = {"kimlik": "piece", "ad": "Piece", "sanatci": "Artist", "boyut": music.stat().st_size,
                "lisans": {"tur": "CC0", "kaynak": "fixture"}, "sha256": digest}
        write(ep / "audio/music.json", info)
        self.assertIn("karistir: müzik:", self.mix(1).stderr)
        catalog = self.library / "kitaplik.json"
        track = info | {"tur": "muzik"}
        write(catalog, {"ogeler": [track | {"sha256": "wrong"}]})
        self.assertIn("karistir: müzik: katalog SHA-256", self.mix(1).stderr)
        write(catalog, {"ogeler": [track | {"lisans": {}}]})
        self.assertIn("karistir: müzik: katalog lisansı", self.mix(1).stderr)
        write(catalog, {"ogeler": [track]})
        write(ep.parent / "other" / "audio/music.json", {"kimlik": "piece"})
        self.assertIn("karistir: müzik: parça piece zaten other", self.mix(1).stderr)
        self.assertFalse((ep / "publish/youtube.mp4").exists())
        self.assertFalse((ep / "out").exists())

    def test_platforms_keep_master_silent_and_voice_only_needs_no_music(self):
        ep = self.ep
        write(ep / "stil/secim.json", self.style)
        write(ep / "script/onay.json", self.approval)
        write(ep / "audio/voice/kaynak.json", self.source)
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
        info = {"kimlik": "piece", "ad": "Piece", "sanatci": "Artist", "boyut": music.stat().st_size,
                "lisans": {"tur": "CC0", "kaynak": "fixture"}, "sha256": hashlib.sha256(music.read_bytes()).hexdigest()}
        meta = write(ep / "audio/music.json", info | {"tekrar_izin": True})
        write(self.library / "kitaplik.json", {"ogeler": [info | {"tur": "muzik"}]})
        write(ep.parent / "other" / "audio/music.json", {"kimlik": "piece"})

        def audio_tracks(path):
            return ffprobe(path, "-select_streams", "a", "-show_entries", "stream=index").get("streams", [])

        self.mix()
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

        # The full build mixes transactionally using a staged master and links to the real episode.
        write(ep / "audio/music.json", info)
        (ep.parent / "other/audio/music.json").unlink()
        stage = ep / "out/build.fixture/teslim"
        (stage / "publish").mkdir(parents=True)
        for item in ("bolum.json", "stil", "script", "audio"):
            (stage / item).symlink_to(ep / item)
        staged_master = stage / "publish/final.mp4"
        shutil.copyfile(master, staged_master)
        self.mix(ep=stage)
        # Byte equality is not stable across ffmpeg runs (threaded encode); compare the stream layout instead.
        staged_youtube = stage / "publish/youtube.mp4"
        self.assertTrue(staged_youtube.is_file())
        self.assertEqual(len(audio_tracks(staged_youtube)), 1)
        self.assertEqual(ffprobe(staged_youtube, "-show_entries", "format=duration")["format"]["duration"],
                         ffprobe(youtube, "-show_entries", "format=duration")["format"]["duration"])
        write(ep / "script/lines.json", schedule | {"dur": 2.2})
        self.assertIn("görüntü süresi zamanlamayla eşleşmiyor", self.mix(1).stderr)
        self.assertEqual(instagram.read_bytes(), narration_only)
        self.assertEqual(master.read_bytes(), original)
        write(ep / "script/lines.json", schedule)
        youtube.unlink()
        music.unlink()
        meta.unlink()
        write(ep / "bolum.json", self.meta | {"profil": "animasyon/profiller/reels-tr.json"})
        self.mix()
        self.assertEqual(instagram.read_bytes(), narration_only)
        self.assertFalse(youtube.exists())
        self.assertEqual(master.read_bytes(), original)
