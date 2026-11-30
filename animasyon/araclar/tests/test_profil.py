import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest

from fixtures import ROOT, write
import ortak


class ProfileTest(unittest.TestCase):
    def setUp(self):
        self.ep = Path(self.enterContext(tempfile.TemporaryDirectory()))

    def test_episode_profile(self):
        write(self.ep / "bolum.json", {"profil": "animasyon/profiller/reels-tr.json"})
        config = ortak.profil(self.ep)
        self.assertEqual(config["metin"], {"x0": 60, "x1": 940, "y0": 180, "y1": 1700})
        self.assertEqual(config["nesne_bandi"], {"y0": 180, "y1": 1390})
        self.assertEqual(config["dil"], "tr")
        self.assertEqual(config["ciktilar"], [{"ad": "instagram", "muzik": False}])

    def test_legacy_default_warns(self):
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            config = ortak.profil(self.ep)
        self.assertEqual(err.getvalue().strip(), "UYARI: bolum.json yok, shorts-reels varsayıldı")
        self.assertEqual(config, json.loads((ROOT / "animasyon/profiller/shorts-reels.json").read_text()))
        self.assertEqual(config["ciktilar"], [{"ad": "youtube", "muzik": True},
                                             {"ad": "instagram", "muzik": False}])
