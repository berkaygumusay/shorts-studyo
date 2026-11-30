import hashlib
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

    def test_reselecting_same_episode_does_not_count(self):
        self.meta.unlink()
        for _ in range(2):
            self.expect(self.cli("muzik_sec.py", self.ep, "piece", env=self.env), 0)

    def test_listing_includes_episode_paths(self):
        result = self.cli("muzik_sec.py", "liste", env=self.env)
        self.expect(result, 0)
        self.assertIn("x/older", result.stdout)
        self.assertIn("y/unrelated", result.stdout)
