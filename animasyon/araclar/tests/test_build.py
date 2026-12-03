import json
import os
import shutil
import signal
import subprocess

from fixtures import ROOT, TempRepoTest, prepare_mix_repo, write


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


class BuildWatchdogTest(TempRepoTest):
    def test_check_proxy_and_layer_stills_fail_on_a_render_that_outlives_done(self):
        prepare_mix_repo(self.root, self.tools)
        render = self.root / "animasyon/lemo-opuscar/core/render"
        render.mkdir(parents=True)
        (render / "video.mjs").touch()
        template = ROOT / "animasyon/sablon"
        shutil.copytree(template, self.root / "animasyon/sablon")
        shutil.copytree(template, self.ep)
        font = self.root / "montaj/font/Montserrat.ttf"
        font.parent.mkdir(parents=True)
        shutil.copyfile(ROOT / "montaj/font/Montserrat.ttf", font)
        profile = "animasyon/profiller/shorts-reels.json"
        write(self.ep / "bolum.json", {"profil": profile})
        write(self.ep / "script/kanal.json", {"profil": json.loads((self.root / profile).read_text())})
        fake_bin = self.root / "bin"
        fake_bin.mkdir()
        node = fake_bin / "node"
        node.write_text('''#!/bin/sh
case "$1" in
    */tools/gen_lines.mjs)
        printf '%s\\n' '{"dur":1,"lines":[]}' > "${1%/tools/gen_lines.mjs}/script/lines.json" ;;
    core/render/video.mjs|core/render/still.mjs)
        printf '%s\\n%s\\n' "$$" "$1" > "$RENDER_PID"
        printf 'done fixture\\n'
        exec /bin/sleep 600 ;;
    *) exit 9 ;;
esac
''')
        node.chmod(0o755)
        for command in ("ffmpeg", "ffprobe"):
            (fake_bin / command).symlink_to("/usr/bin/false")
        pid = self.root / "render.pid"
        env = dict(os.environ, PATH=f"{fake_bin}:{os.environ['PATH']}", RENDER_PID=str(pid),
                   LEMO_DONE_SONRASI_SN="1", LEMO_TOPLAM_SN="5")
        for argv, renderer in ((["check"], "still"), (["proxy"], "video"), (["kare", "0"], "still")):
            with self.subTest(argv=argv):
                pid.unlink(missing_ok=True)
                try:
                    result = subprocess.run(["/bin/sh", self.ep / "build.sh", *argv], env=env,
                                            capture_output=True, text=True, timeout=8)
                    self.expect(result, 124)
                    render_pid, script = pid.read_text().splitlines()
                    self.assertEqual(script, f"core/render/{renderer}.mjs")
                    self.assertIn("'done'dan sonra 1 sn", result.stderr)
                    self.assertFalse((self.ep / "out/.kilit").exists())
                    with self.assertRaises(ProcessLookupError):
                        os.kill(int(render_pid), 0)
                finally:
                    if pid.exists():
                        try:
                            os.kill(int(pid.read_text().splitlines()[0]), signal.SIGKILL)
                        except ProcessLookupError:
                            pass
