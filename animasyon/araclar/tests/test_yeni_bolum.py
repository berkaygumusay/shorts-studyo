from datetime import datetime
import json
import os
import shutil
import subprocess

from fixtures import ROOT, TempRepoTest, write


class NewEpisodeTest(TempRepoTest):
    def setUp(self):
        super().setUp()
        for path in ("animasyon/sablon", "montaj/font"):
            shutil.copytree(ROOT / path, self.root / path)
        self.profile_path = "animasyon/profiller/shorts-reels.json"
        self.profile = {"kare": {"w": 1080}, "dil": "en"}
        write(self.root / self.profile_path, self.profile)
        write(self.root / "kanallar/x/kanal.json", {
            "siniflar": {"film-dizi": {"acik": True, "program_adi": "Before the Premiere"},
                         "spor": {"acik": False, "program_adi": "Before Kickoff"}},
            "kapanis_kunyesi": "Before It Drops", "dil": "en", "animasyon_profili": self.profile_path,
        })

    def test_copies_template_fonts_and_local_profile(self):
        result = self.cli("yeni_bolum.py", "x", self.ep.name)
        self.expect(result, 0)
        self.assertEqual(result.stdout.strip(), str(self.ep))
        self.assertEqual((self.ep / "tools/gen_lines.mjs").read_bytes(),
                         (ROOT / "animasyon/sablon/tools/gen_lines.mjs").read_bytes())
        for asset in ("Montserrat.ttf", "Montserrat-OFL.txt"):
            self.assertEqual((self.ep / "fonts" / asset).read_bytes(),
                             (ROOT / "montaj/font" / asset).read_bytes())
        meta = json.loads((self.ep / "bolum.json").read_text())
        self.assertIsNotNone(datetime.fromisoformat(meta.pop("olusturuldu")).tzinfo)
        self.assertEqual(meta, {"kanal": "x", "bolum": self.ep.name, "sinif": "film-dizi",
                                "program_adi": "Before the Premiere", "kapanis_kunyesi": "Before It Drops",
                                "dil": "en", "profil": self.profile_path})
        self.assertEqual(json.loads((self.ep / "script/kanal.json").read_text()), {
            "program_adi": "Before the Premiere", "kapanis_kunyesi": "Before It Drops", "profil": self.profile,
        })

    def test_copies_channel_brand_palette_to_local_summary(self):
        palette = {"zemin": "#2B0130", "krem": "#FEF6D4", "kivilcim": "#FE5001"}
        channel_path = self.ep.parents[1] / "kanal.json"
        channel = json.loads(channel_path.read_text())
        write(channel_path, {**channel, "marka_paleti": palette})

        self.expect(self.cli("yeni_bolum.py", "x", self.ep.name), 0)
        summary = json.loads((self.ep / "script/kanal.json").read_text())
        self.assertEqual(summary.get("marka_paleti"), palette)

    def test_does_not_replace_existing_episode(self):
        marker = write(self.ep / "bolum.json", {"existing": True})
        self.expect(self.cli("yeni_bolum.py", "x", self.ep.name), 1)
        self.assertEqual(json.loads(marker.read_text()), {"existing": True})

    def test_invalid_name_and_missing_channel_exit_two(self):
        self.expect(self.cli("yeni_bolum.py", "x", "../escape"), 2)
        self.expect(self.cli("yeni_bolum.py", "missing", self.ep.name), 2)
        self.assertFalse(self.ep.exists())

    def test_closed_class_exit_one(self):
        result = self.cli("yeni_bolum.py", "x", self.ep.name, "--sinif", "spor")
        self.expect(result, 1)
        self.assertEqual(result.stderr.strip(), "yeni_bolum: sınıf kapalı: spor")
        self.assertFalse(self.ep.exists())

    def test_full_build_requires_both_human_gates_before_render(self):
        self.expect(self.cli("yeni_bolum.py", "x", self.ep.name), 0)
        command = ["sh", self.ep / "build.sh"]
        env = {**os.environ, "DENEME": "0"}
        result = subprocess.run(command, capture_output=True, text=True, env=env, timeout=10)
        self.expect(result, 1)
        self.assertEqual(result.stderr.strip(), "build: stil seçilmedi (stil_sec.py)")
        write(self.ep / "stil/secim.json", {"id": "fixture"})
        result = subprocess.run(command, capture_output=True, text=True, env=env, timeout=10)
        self.expect(result, 1)
        self.assertEqual(result.stderr.strip(), "build: metin onaylanmadı (script/onay.json)")
        self.assertFalse((self.ep / "out").exists())
