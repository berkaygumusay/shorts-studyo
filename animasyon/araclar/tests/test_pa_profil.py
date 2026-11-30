import json
from pathlib import Path
import re
import unittest


ROOT = Path(__file__).resolve().parents[3]
CHANNEL = ROOT / "kanallar/plak-arkasi"
TOOLS = ROOT / "animasyon/araclar/pa"
PROFILE = ROOT / "animasyon/profiller/reels-tr.json"
EPISODES = sorted(path for path in (CHANNEL / "bolumler").iterdir() if path.is_dir())
NUMBER = r"[+-]?\d+(?:\.\d+)?"


class PlakArkasiProfileTest(unittest.TestCase):
    def setUp(self):
        self.profile = json.loads(PROFILE.read_text(encoding="utf-8"))

    def test_text_safe_area_matches_profile(self):
        source = (TOOLS / "textcheck.mjs").read_text(encoding="utf-8")
        safe = re.search(r"^\s*const\s+SAFE\s*=\s*\{([^}]+)\}", source, re.MULTILINE)
        self.assertIsNotNone(safe, "textcheck.mjs: SAFE tanımı bulunamadı")
        limits = dict(re.findall(rf"\b([xy][01])\s*:\s*({NUMBER})\s*(?=,|$)", safe[1]))
        self.assertEqual({key: float(value) for key, value in limits.items()}, self.profile["metin"])

    def test_motion_band_defaults_match_profile(self):
        source = (TOOLS / "motioncheck.py").read_text(encoding="utf-8")
        for key in ("y0", "y1"):
            with self.subTest(option=f"--{key}"):
                option = re.search(
                    rf"\badd_argument\(['\"]--{key}['\"][^)]*\bdefault\s*=\s*({NUMBER})\s*(?=,|\))",
                    source,
                )
                self.assertIsNotNone(option, f"motioncheck.py: --{key} varsayılanı bulunamadı")
                self.assertEqual(float(option[1]), self.profile["nesne_bandi"][key])

    def test_voice_limits_match_profile(self):
        source = (TOOLS / "voicecheck.py").read_text(encoding="utf-8")
        limits = re.search(
            rf"^\s*if\s+abs\(I\s*([+-])\s*({NUMBER})\)\s*>\s*({NUMBER})"
            rf"\s+or\s+TP\s*>\s*({NUMBER})\s*:",
            source,
            re.MULTILINE,
        )
        self.assertIsNotNone(limits, "voicecheck.py: LUFS ve true peak denetimi bulunamadı")
        operator, offset, tolerance, peak = limits.groups()
        target = -float(offset) if operator == "+" else float(offset)
        self.assertEqual(target, self.profile["ses"]["lufs"])
        self.assertEqual(float(tolerance), self.profile["ses"]["lufs_tol"])
        self.assertEqual(float(peak), self.profile["ses"]["tp_max"])

    def test_channel_resolves_profile_and_tools(self):
        channel = json.loads((CHANNEL / "kanal.json").read_text(encoding="utf-8"))
        profile = ROOT / channel["animasyon_profili"]
        tools = ROOT / channel["araclar"]
        self.assertTrue(profile.is_file(), profile)
        self.assertEqual(profile.resolve(), PROFILE)
        self.assertTrue(tools.is_dir(), tools)
        self.assertEqual(tools.resolve(), TOOLS)

    def test_episode_builds_omit_old_engine_and_root_tools_paths(self):
        self.assertTrue(EPISODES, "Plak Arkası bölüm klasörü bulunamadı")
        for episode in EPISODES:
            with self.subTest(episode=episode.name):
                build = (episode / "build.sh").read_text(encoding="utf-8")
                self.assertNotIn("engine/lemo-opuscar", build)
                self.assertNotRegex(build, r"\$(?:ROOT|\{ROOT\})/tools/")

    def test_episode_line_generators_resolve_series_identity(self):
        self.assertTrue(EPISODES, "Plak Arkası bölüm klasörü bulunamadı")
        series = CHANNEL / "marka/kimlik/seri.json"
        self.assertTrue(series.is_file(), series)
        for episode in EPISODES:
            with self.subTest(episode=episode.name):
                source = (episode / "tools/gen_lines.mjs").read_text(encoding="utf-8")
                reference = re.search(
                    r"\bpath\.resolve\(\s*EP\s*,\s*['\"]([^'\"]*marka/kimlik/seri\.json)['\"]\s*\)",
                    source,
                )
                self.assertIsNotNone(reference, "gen_lines.mjs: seri künyesi yolu bulunamadı")
                self.assertEqual((episode / reference[1]).resolve(), series)
