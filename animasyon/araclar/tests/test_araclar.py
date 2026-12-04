"""Offline BID-A tests: python -m unittest discover -s animasyon/araclar/tests -v."""

import base64
import contextlib
import hashlib
import importlib
import io
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import wave


from fixtures import prepare_mix_repo, style_fixture


TOOLS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLS))


class EpisodeTest(unittest.TestCase):
    def setUp(self):
        self.tools = TOOLS
        self.temp = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.ep = self.temp / "test episode's cut"
        self.narration = {"lines": [{"id": "intro", "text": "Hello", "facts": ["intro-fact"]}]}
        self.lines = {"dur": 2, "fade": {"t0": 1.5, "t1": 2}, "lines": [
            {"id": "intro", "kind": "narration", "text": "Hello", "t0": 0.2, "t1": 1.3}
        ]}
        self.narration_path = self.write("script/narration.json", self.narration)
        self.write("script/lines.json", self.lines)

    def write(self, name, data):
        path = self.ep / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data), encoding="utf-8")
        return path

    def approve(self):
        say = self.ep / "script/say.json"
        digest = hashlib.sha256(self.narration_path.read_bytes() + b"\0"
                                + (say.read_bytes() if say.exists() else b"")).hexdigest()
        return self.write("script/onay.json", {
            "metin_sha256": digest, "onaylayan": "Ada", "tarih": "2026-11-30T10:00:00+03:00",
        })

    def cli(self, script, *args, env=None):
        launcher = ["sh"] if script.endswith(".sh") else [sys.executable]
        return subprocess.run([*launcher, self.tools / script, *args], cwd=self.temp,
                              env=env, text=True, capture_output=True, timeout=90)

    def assert_exit(self, result, code):
        self.assertEqual(result.returncode, code, result.stdout + result.stderr)

    def test_shared_config(self):
        ortak = importlib.import_module("ortak")
        path = "animasyon/profiller/shorts-reels.json"
        self.write("bolum.json", {"profil": path})
        self.assertEqual(ortak.profil(self.ep), json.loads((TOOLS.parents[1] / path).read_text()))

    def test_english_numbers(self):
        nums = importlib.import_module("factlint").nums
        self.assertEqual(nums("10,000 and 1,000,000; 11.2 in the 1990s."), {10000, 1e6, 11.2, 1990})
        self.assertNotIn(2.5, nums("2,5"))

    def test_fact_sources_and_narration_refs(self):
        self.lines["lines"][0]["text"] = "10,000 in the 1990s, then 11.2."
        self.write("script/lines.json", self.lines)
        fact = {"id": "intro-fact", "claim": "10,000 in the 1990s", "number": 11.2,
                "sources": [{"url": "https://example.com/a"}, {"url": "https://www.example.com/b"}]}
        self.write("research/facts.json", [fact])
        result = self.cli("factlint.py", self.ep)
        self.assert_exit(result, 1)
        self.assertIn("ONESRC intro-fact", result.stdout)
        fact["sources"][1]["url"] = "https://example.org/b"
        self.write("research/facts.json", [fact])
        self.assert_exit(self.cli("factlint.py", self.ep), 0)
        self.narration["lines"][0]["facts"] = ["missing"]
        self.write("script/narration.json", self.narration)
        result = self.cli("factlint.py", self.ep)
        self.assert_exit(result, 1)
        self.assertIn("NOFACT intro: missing", result.stdout)
        self.narration["lines"][0]["facts"] = []
        self.write("script/narration.json", self.narration)
        result = self.cli("factlint.py", self.ep)
        self.assert_exit(result, 1)
        self.assertIn("NOFACTS intro", result.stdout)
        self.narration["lines"][0]["facts"] = [fact["id"]]
        self.write("script/narration.json", self.narration)
        fact.update(status="unknown", sources=[])
        self.write("research/facts.json", [fact])
        result = self.cli("factlint.py", self.ep)
        self.assert_exit(result, 1)
        self.assertIn("UNKNOWN intro: intro-fact", result.stdout)
        self.assertNotIn("ONESRC", result.stdout)

    def test_offline_tts_estimate(self):
        empty_path = self.temp / "no-executables"
        empty_path.mkdir()
        env = dict(os.environ, PATH=str(empty_path))
        env.pop("CARTESIA_API_KEY", None)
        self.narration["lines"][0]["say"] = "Hi"
        self.write("script/narration.json", self.narration)
        result = self.cli("tts_cartesia.py", "tahmin", self.ep, "--voice", "test-voice", env=env)
        self.assert_exit(result, 0)
        self.assertEqual(result.stdout.splitlines()[-1],
                         "tahmin: 2 ücretli karakter (önbellekte 0) · Cartesia ≈ 1 kredi/karakter")
        self.write("script/say.json", {"intro": "Welcome"})
        result = self.cli("tts_cartesia.py", "tahmin", self.ep, "--voice", "test-voice", env=env)
        self.assert_exit(result, 0)
        self.assertEqual(result.stdout.splitlines()[-1],
                         "tahmin: 7 ücretli karakter (önbellekte 0) · Cartesia ≈ 1 kredi/karakter")

    def test_tts_estimate_cache_language(self):
        cache = self.ep / "audio/voice/.cache"
        cache.mkdir(parents=True)
        key = hashlib.sha1(json.dumps(["Hello", "test-voice", "sonic-3.6", None, None, "en"]).encode()).hexdigest()[:16]
        with wave.open(str(cache / f"{key}.wav"), "wb") as wav:
            wav.setparams((1, 2, 44100, 0, "NONE", "not compressed"))
            wav.writeframes(b"\0\0")
        (cache / f"{key}.json").write_text("[]", encoding="utf-8")
        for lang, paid, cached in [("en", 0, 5), ("es", 5, 0)]:
            result = self.cli("tts_cartesia.py", "tahmin", self.ep, "--voice", "test-voice", "--lang", lang)
            self.assert_exit(result, 0)
            self.assertIn(f"tahmin: {paid} ücretli karakter (önbellekte {cached})", result.stdout)

    def rejected_tts(self, args, message):
        script = TOOLS / "tts_cartesia.py"
        with patch.object(sys, "argv", [str(script), *map(str, args)]), \
                patch("urllib.request.urlopen", side_effect=AssertionError("network")) as network, \
                patch("subprocess.run", side_effect=AssertionError("keychain")) as keychain, \
                contextlib.redirect_stderr(io.StringIO()) as err:
            with self.assertRaises(SystemExit) as stopped:
                runpy.run_path(str(script), run_name="__main__")
            self.assertEqual(stopped.exception.code, 2)
            self.assertIn(message, err.getvalue())
            network.assert_not_called()
            keychain.assert_not_called()

    def test_tts_approval_stops_before_network_and_keychain(self):
        args = [self.ep, "--voice", "test"]
        prefix = "onay yok ya da metin onaydan sonra değişmiş: script/onay.json ("
        self.write("onay.json", json.loads(self.approve().read_text()))
        (self.ep / "script/onay.json").unlink()
        self.rejected_tts(args, prefix + "onay.json yok")
        self.rejected_tts([*args, "--onay", self.ep / "onay.json"], "unrecognized arguments: --onay")
        self.write("script/onay.json", {"narration_sha256": hashlib.sha256(self.narration_path.read_bytes()).hexdigest()})
        self.rejected_tts(args, prefix + "eski onay şeması")

    def test_tts_rejects_changed_pronunciation_before_network(self):
        self.write("script/say.json", {"intro": "Hello"})
        self.approve()
        self.write("script/say.json", {"intro": "Hi"})
        self.rejected_tts([self.ep, "--voice", "test"], "script/onay.json (metin onaydan sonra değişmiş)")

    def test_approval_requires_name_and_iso_date(self):
        ortak = importlib.import_module("ortak")
        path = self.approve()
        approved = json.loads(path.read_text())
        self.assertEqual(ortak.metin_ozeti(self.ep), approved["metin_sha256"])
        self.assertTrue(ortak.onay_gecerli(self.ep)[0])
        for invalid in ({"onaylayan": "  "}, {"tarih": "2026-02-30"}, {"tarih": "dün"}):
            with self.subTest(invalid=invalid):
                self.write("script/onay.json", approved | invalid)
                self.assertFalse(ortak.onay_gecerli(self.ep)[0])

    def test_tts_say_needs_paid_flag_and_estimate_needs_voice(self):
        self.rejected_tts(["say", "Hello", "--voice", "test"],
                          "say: ücretli deneme; --ucretli ile çağır (insan onayıyla)")
        self.rejected_tts(["tahmin", self.ep], "required: --voice")

    def test_voice_matches_current_approval_and_exact_wav_ids(self):
        ortak = importlib.import_module("ortak")
        approved = json.loads(self.approve().read_text())
        valid = {"metin_sha256": approved["metin_sha256"]}
        self.assertFalse(ortak.ses_gecerli(self.ep)[0])
        self.write("audio/voice/kaynak.json", {"metin_sha256": "wrong"})
        self.assertFalse(ortak.ses_gecerli(self.ep)[0])
        self.write("audio/voice/kaynak.json", valid)
        self.assertFalse(ortak.ses_gecerli(self.ep)[0])
        (self.ep / "audio/voice/intro.wav").touch()
        (self.ep / "audio/voice/extra.wav").touch()
        self.assertFalse(ortak.ses_gecerli(self.ep)[0])
        (self.ep / "audio/voice/extra.wav").unlink()
        self.assertTrue(ortak.ses_gecerli(self.ep)[0])
        (self.ep / "script/onay.json").unlink()
        self.assertFalse(ortak.ses_gecerli(self.ep)[0])

    def test_tts_approved_with_mocked_response(self):
        tts = importlib.import_module("tts_cartesia")
        approval = json.loads(self.approve().read_text())
        (self.ep / "audio/voice").mkdir(parents=True)
        (self.ep / "audio/voice/removed.wav").touch()
        event = {"type": "timestamps", "word_timestamps": {"words": ["Hello"], "start": [0.01], "end": [0.08]}}
        audio = {"type": "chunk", "data": base64.b64encode(b"\0\0" * 4410).decode()}
        response = b"".join(b"data: " + json.dumps(part).encode() + b"\n" for part in (audio, event, {"type": "done"}))
        argv = ["tts_cartesia.py", str(self.ep), "--voice", "mock"]
        with patch.object(sys, "argv", argv), patch("urllib.request.urlopen", return_value=io.BytesIO(response)) as network, \
                patch.object(tts, "api_key", return_value="mock-only"), contextlib.redirect_stdout(io.StringIO()):
            with patch.dict(os.environ, {"STUDYO_CARTESIA_ONBELLEK": "1"}):
                self.assertEqual(tts.main(), 75)
                network.assert_not_called()
            self.assertEqual(tts.main(), 0)
            with patch.dict(os.environ, {"STUDYO_CARTESIA_ONBELLEK": "1"}):
                self.assertEqual(tts.main(), 0)
            network.assert_called_once()
            self.assertEqual(json.loads(network.call_args.args[0].data)["language"], "en")
        voice = self.ep / "audio/voice"
        self.assertTrue((voice / "intro.wav").is_file())
        self.assertFalse((voice / "removed.wav").exists())
        source = json.loads((voice / "kaynak.json").read_text())
        self.assertEqual(source.pop("tarih")[:2], "20")
        self.assertEqual(source, {"metin_sha256": approval["metin_sha256"], "voice": "mock",
                                  "model": "sonic-3.6", "lang": "en", "speed": None, "emotion": None})
        estimate = self.cli("tts_cartesia.py", "tahmin", self.ep, "--voice", "mock")
        self.assert_exit(estimate, 0)
        self.assertIn("tahmin: 0 ücretli karakter (önbellekte 5)", estimate.stdout)
        self.assertEqual(json.loads((voice / "dur.json").read_text()), {"intro": 0.1})
        self.assertEqual(json.loads((voice / "words.json").read_text()), {
            "intro": [{"w": "Hello", "start": 0.01, "end": 0.08}],
        })

    def test_tts_missing_key_does_not_start_security_or_network(self):
        self.approve()
        fake = self.temp / "security"
        fake.write_text('#!/bin/sh\ntouch security_called\nexit 1\n')
        fake.chmod(0o755)
        env = {**os.environ, "CARTESIA_API_KEY": "", "PATH": f"{self.temp}:{os.environ.get('PATH', '')}"}
        result = self.cli("tts_cartesia.py", self.ep, "--voice", "mock", env=env)
        self.assert_exit(result, 1)
        self.assertIn("Cartesia API anahtarı yok: CARTESIA_API_KEY ver (Stüdyo uygulaması anahtarı kendisi verir)", result.stderr)
        self.assertFalse((self.temp / "security_called").exists())

    def test_grid_for_lines_and_events(self):
        self.lines["lines"][0]["t0"] = -0.05
        self.write("script/lines.json", self.lines)
        self.write("events.json", {"ev": [{"type": "type", "t": 1 / 30 + 0.0009}]})
        self.assert_exit(self.cli("izgaracheck.py", self.ep), 0)
        self.write("events.json", {"ev": [{"type": "type", "t": 0.05}]})
        result = self.cli("izgaracheck.py", self.ep)
        self.assert_exit(result, 1)
        self.assertIn("event type", result.stdout)
        (self.ep / "events.json").unlink()
        self.lines["lines"][0]["t0"] = 0.05
        self.write("script/lines.json", self.lines)
        self.assert_exit(self.cli("izgaracheck.py", self.ep), 1)

    def test_usage(self):
        for name in ("ortak.py", "tts_cartesia.py", "factlint.py", "motioncheck.py", "ses_izi.py", "muzik_sec.py",
                     "karistir.sh", "sescheck.py", "teslimcheck.py", "izgaracheck.py"):
            for args in [(), ("--help",)]:
                with self.subTest(name=name, args=args):
                    result = self.cli(name, *args)
                    self.assert_exit(result, 2)
                    self.assertRegex(result.stdout + result.stderr, r"usage|[Kk]ullanım")

    def ffmpeg(self, *args):
        if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
            self.skipTest("ffmpeg/ffprobe bulunamadı")
        result = subprocess.run(["nice", "-n", "15", "ffmpeg", "-v", "error", "-y", "-threads", "2",
                                 "-filter_threads", "2", *args], capture_output=True, text=True, timeout=60)
        self.assert_exit(result, 0)

    def video(self, size="1080x1920", audio=0):
        final = self.ep / "publish/final.mp4"
        final.parent.mkdir(parents=True, exist_ok=True)
        mapping = ["-map", "0:v"] + [part for _ in range(audio) for part in ["-map", "1:a"]]
        self.ffmpeg("-f", "lavfi", "-i", f"testsrc2=s={size}:r=30", *(
            ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"] if audio else []), *mapping,
            "-t", "2", "-c:v", "libx264", "-preset", "ultrafast", "-bf", "0", "-threads", "2",
            "-vf", "setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709",
            "-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709",
            "-color_trc", "bt709", "-c:a", "aac", "-use_editlist", "0", "-movflags", "+faststart", final)
        return final

    def test_delivery_dimensions(self):
        self.video(audio=1)
        self.assert_exit(self.cli("teslimcheck.py", self.ep), 0)
        self.video(size="720x1280", audio=1)
        result = self.cli("teslimcheck.py", self.ep)
        self.assert_exit(result, 1)
        self.assertIn("BAD", result.stdout)
        self.assertIn("720", result.stdout)

    def test_soundcheck_rejects_two_tracks(self):
        self.video(size="720x1280", audio=2)
        result = self.cli("sescheck.py", self.ep)
        self.assert_exit(result, 1)
        self.assertIn("ses izi: 2", result.stdout)

    def test_motioncheck_rejects_static_picture(self):
        final = self.ep / "publish/final.mp4"
        final.parent.mkdir(parents=True)
        self.ffmpeg("-f", "lavfi", "-i", "color=s=1080x1920:r=30:d=2", "-c:v", "libx264", "-threads", "2",
                    "-preset", "ultrafast", final)
        result = self.cli("motioncheck.py", self.ep)
        self.assert_exit(result, 1)
        self.assertIn("SHARE", result.stdout)

    def test_raw_voice_and_full_mix(self):
        root = self.temp / "mix-repo"
        self.tools = root / "animasyon/araclar"
        shutil.copytree(TOOLS, self.tools, ignore=shutil.ignore_patterns("tests", "__pycache__"))
        prepare_mix_repo(root, self.tools)
        ep = root / "kanallar/x/bolumler" / self.ep.name
        ep.parent.mkdir(parents=True)
        shutil.move(self.ep, ep)
        self.ep = ep
        self.narration_path = ep / "script/narration.json"
        self.write("bolum.json", {"kanal": "x", "profil": "animasyon/profiller/shorts-reels.json"})
        self.write("stil/secim.json", style_fixture(ep))
        approved = json.loads(self.approve().read_text())
        self.write("audio/voice/kaynak.json", {"metin_sha256": approved["metin_sha256"]})
        self.write("audio/voice/words.json", {"intro": [{"w": "Hello", "start": 0.1, "end": 0.55}]})
        self.ffmpeg("-f", "lavfi", "-i", "sine=frequency=500:sample_rate=44100:duration=0.5",
                    "-af", "adelay=100", self.ep / "audio/voice/intro.wav")
        library = root / "music"
        library.mkdir()
        env = dict(os.environ, MOTOR_MUZIK=str(library))
        final = self.video()
        original = final.read_bytes()
        result = self.cli("karistir.sh", self.ep, env=env)
        self.assert_exit(result, 1)
        self.assertIn("karistir: müzik: lisanslı müzik yok (muzik_sec.py)", result.stdout + result.stderr)
        self.ffmpeg("-f", "lavfi", "-i", "sine=frequency=160:sample_rate=48000:duration=3", self.ep / "audio/music.wav")
        music = {"kimlik": "piece", "ad": "Piece", "sanatci": "Artist",
                 "boyut": (self.ep / "audio/music.wav").stat().st_size, "lisans": {"tur": "CC0", "kaynak": "https://example.org"},
                 "sha256": hashlib.sha256((self.ep / "audio/music.wav").read_bytes()).hexdigest()}
        self.write("audio/music.json", music)
        (library / "kitaplik.json").write_text(json.dumps({"ogeler": [music | {"tur": "muzik"}]}))
        voice = self.ep / "voice.wav"
        self.assert_exit(self.cli("ses_izi.py", self.ep, voice), 0)
        with wave.open(str(voice), "rb") as wav:
            self.assertEqual(wav.getparams()[:4], (2, 2, 48000, 96000))
        self.lines["lines"][0]["voice_at"] = 0.17
        self.write("script/lines.json", self.lines)
        self.assert_exit(self.cli("ses_izi.py", self.ep, voice), 1)
        del self.lines["lines"][0]["voice_at"]
        self.write("script/lines.json", self.lines)
        result = self.cli("karistir.sh", self.ep, env=env)
        self.assert_exit(result, 0)
        self.assertIn("0.0000 0.0333 0.0667 0.1000 ok", result.stdout)
        stem = self.ep / "out/voice.wav"
        youtube = self.ep / "publish/youtube.mp4"
        self.assertTrue(stem.exists())
        self.assert_exit(self.cli("sescheck.py", self.ep, youtube), 0)
        delivery = self.cli("teslimcheck.py", self.ep, youtube)
        self.assert_exit(delivery, 0)
        self.assertIn("ok süre: 2 sn (", delivery.stdout)
        self.assert_exit(self.cli("teslimcheck.py", self.ep, final, "--sessiz"), 0)
        self.assert_exit(self.cli("karistir.sh", self.ep, env=env), 0)
        self.assertEqual(final.read_bytes(), original)
        audio_master = youtube.read_bytes()
        final.write_bytes(audio_master)
        self.assert_exit(self.cli("karistir.sh", self.ep, env=env), 1)
        self.assertEqual(final.read_bytes(), audio_master)
        final.write_bytes(original)
        clean_stem = stem.read_bytes()
        with wave.open(str(stem), "rb") as wav:
            params = wav.getparams()
            samples = wav.readframes(wav.getnframes())
        with wave.open(str(stem), "wb") as wav:
            wav.setparams(params)
            wav.writeframes(samples[:-4] + b"\x00\x20\x00\x20")
        result = self.cli("sescheck.py", self.ep, youtube)
        self.assert_exit(result, 1)
        self.assertIn("BAD kapanış", result.stdout)
        stem.write_bytes(clean_stem)
        self.write("audio/music.json", music | {"sha256": "wrong"})
        result = self.cli("sescheck.py", self.ep, youtube)
        self.assert_exit(result, 1)
        self.assertIn("BAD müzik SHA-256 eşleşmedi", result.stdout)


if __name__ == "__main__":
    unittest.main()
