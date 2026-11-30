import json
from pathlib import Path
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
