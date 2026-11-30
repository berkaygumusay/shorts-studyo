import hashlib
import json
import os

from fixtures import TempRepoTest, write


class MusicRotationTest(TempRepoTest):
    def setUp(self):
        super().setUp()
        library = self.root / "library"
        wav = b"local music fixture"
        write(library / "kitaplik.json", {"ogeler": [{
            "kimlik": "piece", "ad": "Piece", "sanatci": "Artist", "tur": "muzik", "dosya": "piece.wav",
            "sure_sn": 3, "sha256": hashlib.sha256(wav).hexdigest(), "lisans": {"tur": "CC0", "kaynak": "fixture"},
        }]})
        (library / "piece.wav").write_bytes(wav)
        self.env = dict(os.environ, MOTOR_MUZIK=str(library))
        write(self.ep / "bolum.json", {"kanal": "x"})
        write(self.ep / "script/lines.json", {"dur": 2})
        self.other = self.ep.parent / "older"
        self.meta = write(self.other / "audio/music.json", {"kimlik": "piece"})
        write(self.root / "kanallar/y/bolumler/unrelated/audio/music.json", {"kimlik": "piece"})

    def test_other_episode_in_same_channel_rejected_unless_explicitly_allowed(self):
        result = self.cli("muzik_sec.py", self.ep, "piece", env=self.env)
        self.expect(result, 1)
        self.assertEqual(result.stderr.strip(),
                         "muzik_sec: parça piece zaten older bölümünde kullanıldı (tekrar yok; --tekrar-izin ile geç)")
        self.assertFalse((self.ep / "audio/music.json").exists())
        self.expect(self.cli("muzik_sec.py", self.ep, "piece", "--tekrar-izin", env=self.env), 0)
        self.assertIs(json.loads((self.ep / "audio/music.json").read_text())["tekrar_izin"], True)

    def test_missing_episode_metadata_fails_before_catalog(self):
        (self.ep / "bolum.json").unlink()
        result = self.cli("muzik_sec.py", self.ep, "piece", env=dict(self.env, MOTOR_MUZIK="/nonexistent"))
        self.expect(result, 1)
        self.assertEqual(result.stderr.strip(), "muzik_sec: bolum.json yok")

    def test_reselecting_same_episode_does_not_count(self):
        self.meta.unlink()
        for _ in range(2):
            self.expect(self.cli("muzik_sec.py", self.ep, "piece", env=self.env), 0)

    def test_listing_includes_episode_paths(self):
        result = self.cli("muzik_sec.py", "liste", env=self.env)
        self.expect(result, 0)
        self.assertIn("x/older", result.stdout)
        self.assertIn("y/unrelated", result.stdout)

    def test_music_selection(self):
        self.meta.unlink()
        library = self.root / "music library"
        library.mkdir()
        track = b"synthetic catalogue fixture"
        (library / "piece.wav").write_bytes(track)
        checksum = hashlib.sha256(track).hexdigest()
        license_info = {"tur": "CC0", "kaynak": "https://example.com/music", "not": "fixture"}
        item = {"kimlik": "piece", "ad": "Piece", "sanatci": "Artist", "tur": "muzik",
                "dosya": "piece.wav", "sure_sn": 3, "sha256": checksum, "lisans": license_info}
        env = dict(os.environ, MOTOR_MUZIK=str(library))
        for variant in [{"sure_sn": 2.4}, {"lisans": {}}, {"tur": "sfx"}, {"sha256": "wrong"}, {}]:
            with self.subTest(variant=variant):
                (library / "kitaplik.json").write_text(json.dumps({"ogeler": [item | variant]}), encoding="utf-8")
                result = self.cli("muzik_sec.py", self.ep, "piece", env=env)
                self.expect(result, 1 if variant else 0)
                if variant:
                    self.assertIn("muzik_sec: ", result.stdout + result.stderr)
                    self.assertFalse((self.ep / "audio/music.wav").exists())
                    self.assertFalse((self.ep / "audio/music.json").exists())
        self.assertEqual((self.ep / "audio/music.wav").read_bytes(), track)
        self.assertEqual(json.loads((self.ep / "audio/music.json").read_text()), {
            "kimlik": "piece", "ad": "Piece", "sanatci": "Artist", "lisans": license_info,
            "sha256": checksum, "boyut": len(track),
        })
        result = self.cli("muzik_sec.py", "liste", env=env)
        self.expect(result, 0)
        self.assertRegex(result.stdout.strip(), r"^piece  Piece — Artist  \[3 sn\]  CC0  \| bölümler: .+$")
