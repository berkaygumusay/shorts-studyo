import os
import shutil
import subprocess

from fixtures import ROOT, TempRepoTest


class BuildCleanupTest(TempRepoTest):
    def test_cleanup_removes_platforms_and_cover_but_preserves_master(self):
        self.ep.mkdir(parents=True)
        build = self.ep / "build.sh"
        shutil.copyfile(ROOT / "animasyon/sablon/build.sh", build)
        publish = self.ep / "publish"
        publish.mkdir()
        for file in ("final.mp4", "youtube.mp4", "instagram.mp4", "cover.jpg", "notes.txt"):
            (publish / file).write_text("fixture")
        result = subprocess.run(["sh", build, "temizle"], env=dict(os.environ, DENEME="0"),
                                capture_output=True, text=True, timeout=10)
        self.expect(result, 0)
        self.assertEqual({file.name for file in publish.iterdir()}, {"final.mp4", "notes.txt"})
        self.assertEqual((publish / "final.mp4").read_text(), "fixture")
        (publish / "youtube.mp4").touch()
        (publish / "cover.jpg").touch()
        result = subprocess.run(["sh", build], env=dict(os.environ, DENEME="0"),
                                capture_output=True, text=True, timeout=10)
        self.expect(result, 1)
        self.assertEqual({file.name for file in publish.iterdir()}, {"final.mp4", "notes.txt"})
