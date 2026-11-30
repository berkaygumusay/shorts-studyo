from datetime import datetime
import json

from fixtures import TempRepoTest, write


class StyleTest(TempRepoTest):
    def setUp(self):
        super().setUp()
        (self.root / "animasyon/lemo-opuscar/styles/art-deco").mkdir(parents=True)
        self.options = [{"id": identity, "ad": identity.title(), "lemo_stil": "art-deco",
                         "gerekce": "Test rationale", "ornek_kare_t": 0.1,
                         "palet": {"zemin": "#003344", "murekkep": "#FFFFFF", "vurgu": "#FFE150"}}
                        for identity in ("first", "second", "third")]
        self.choice = self.ep / "stil/secim.json"

    def dry(self, options):
        write(self.ep / "stil/oneriler.json", {"oneriler": options})
        return self.cli("stil_oner.py", self.ep, "--kuru")

    def test_aggregates_count_style_and_palette_errors(self):
        result = self.dry([self.options[0] | {"lemo_stil": "missing"},
                           self.options[1] | {"palet": self.options[1]["palet"] | {"vurgu": "#nope"}}])
        self.expect(result, 1)
        lines = result.stderr.strip().splitlines()
        self.assertEqual(len(lines), 3)
        self.assertTrue(all(line.startswith("STIL: ") for line in lines))
        self.assertIn("lemo_stil", result.stderr)
        self.assertIn("vurgu", result.stderr)

    def test_dry_validates_without_render_or_choice(self):
        result = self.dry(self.options)
        self.expect(result, 0)
        self.assertEqual(json.loads(result.stdout), {"kareler": [], "karsilastirma": None})
        self.assertFalse((self.ep / "review").exists())
        self.assertFalse(self.choice.exists())

    def test_only_explicit_selection_writes_choice(self):
        self.expect(self.dry(self.options), 0)
        self.expect(self.cli("stil_sec.py", self.ep, "missing", "--secen", "Ada"), 1)
        self.assertFalse(self.choice.exists())
        self.expect(self.cli("stil_sec.py", self.ep, "first", "--secen", "Ada"), 0)
        chosen = json.loads(self.choice.read_text())
        self.assertIsNotNone(datetime.fromisoformat(chosen.pop("tarih")).tzinfo)
        expected = {key: self.options[0][key] for key in ("id", "ad", "lemo_stil", "palet")}
        self.assertEqual(chosen, expected | {"secen": "Ada"})
        self.expect(self.dry(self.options), 0)
        self.assertEqual(json.loads(self.choice.read_text())["id"], "first")

    def test_missing_proposals_does_not_raise(self):
        for has_directory in (False, True):
            with self.subTest(has_directory=has_directory):
                if has_directory:
                    self.choice.parent.mkdir(parents=True)
                result = self.cli("stil_sec.py", self.ep, "first", "--secen", "Ada")
                self.expect(result, 1)
                self.assertEqual(result.stderr.strip(), "stil_sec: stil/oneriler.json yok")
                self.assertFalse(self.choice.exists())
