import json
from pathlib import Path
import shlex
import shutil
import subprocess
import sys
import tempfile
import unittest


TOOLS = Path(__file__).resolve().parents[1]
ROOT = TOOLS.parents[1]
sys.path.insert(0, str(TOOLS))


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data), encoding="utf-8")
    return path


def prepare_mix_repo(root, tools):
    shutil.copytree(ROOT / "animasyon/profiller", root / "animasyon/profiller")
    lemo = tools.parent / "lemo-opuscar"
    python = lemo / ".venv/bin/python"
    python.parent.mkdir(parents=True)
    python.write_text(f'#!/bin/sh\nexec {shlex.quote(sys.executable)} "$@"\n')
    python.chmod(0o755)
    (lemo / "styles/art-deco").mkdir(parents=True)


def style_fixture(ep):
    options = [{"id": f"option-{i}", "ad": f"Option {i}", "lemo_stil": "art-deco",
                "palet": {"zemin": "#000000", "murekkep": "#FFFFFF", "vurgu": "#AABBCC"},
                "gerekce": "fixture", "ornek_kare_t": 0.1} for i in range(3)]
    write(ep / "stil/oneriler.json", {"oneriler": options})
    chosen = {key: options[0][key] for key in ("id", "ad", "lemo_stil", "palet")}
    return chosen | {"secen": "Test", "tarih": "2026-11-30"}


class TempRepoTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.tools = self.root / "animasyon/araclar"
        shutil.copytree(TOOLS, self.tools, ignore=shutil.ignore_patterns("tests", "__pycache__"))
        self.ep = self.root / "kanallar/x/bolumler/test-episode"

    def cli(self, name, *args, env=None):
        return subprocess.run([sys.executable, "-B", self.tools / name, *args],
                              capture_output=True, text=True, env=env, timeout=20)

    def expect(self, result, code):
        self.assertEqual(result.returncode, code, result.stdout + result.stderr)
