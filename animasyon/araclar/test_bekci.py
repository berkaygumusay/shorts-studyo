import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import time
import unittest


BEKCI = Path(__file__).with_name("bekci.py")


class BekciTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.pid_path = Path(temp.name) / "pid"
        self.addCleanup(self.kill_fixture)

    def kill_fixture(self):
        if self.pid_path.is_file():
            try:
                os.kill(int(self.pid_path.read_text()), signal.SIGKILL)
            except ProcessLookupError:
                pass

    def command(self, script, total=None):
        args = [sys.executable, "-B", BEKCI, "--done-sonrasi", "1"]
        if total is not None:
            args += ["--toplam", str(total)]
        return [*args, "--", "/bin/sh", "-c", script, "fixture", self.pid_path]

    def assert_fixture_gone(self):
        pid = int(self.pid_path.read_text())
        deadline = time.monotonic() + 1.5
        while True:
            try:
                os.kill(pid, 0)
            except ProcessLookupError:
                return
            if time.monotonic() >= deadline:
                self.fail(f"süreç hâlâ yaşıyor: {pid}")
            time.sleep(0.02)

    def run_watchdog(self, script, total=None):
        return subprocess.run(self.command(script, total), capture_output=True, timeout=6)

    def test_passes_bytes_and_exit_code(self):
        script = r'''[ "$2" = -- ] || exit 8; printf 'dış\r\ndone çıktı\nson'; printf 'hata\n\377' >&2; exit 7'''
        result = subprocess.run([*self.command(script), "--"], capture_output=True, timeout=6)
        self.assertEqual(result.returncode, 7, result.stderr)
        self.assertEqual(result.stdout, "dış\r\ndone çıktı\nson".encode())
        self.assertEqual(result.stderr, b"hata\n\xff")

    def test_done_then_leader_hangs(self):
        start = time.monotonic()
        result = self.run_watchdog('echo "$$" > "$1"; printf "done\n"; exec /bin/sleep 600')
        self.assertLess(time.monotonic() - start, 5)
        self.assertEqual(result.returncode, 124, result.stderr)
        self.assertEqual(result.stdout, b"done\n")
        self.assertEqual(result.stderr.decode(), "bekci: 'done'dan sonra 1 sn içinde çıkmadı, süreç grubu öldürüldü\n")
        self.assert_fixture_gone()

    def test_done_then_leader_exits_with_live_grandchild(self):
        result = self.run_watchdog('/bin/sleep 600 & echo "$!" > "$1"; printf "done çıktı\n"; exit 0')
        self.assertEqual(result.returncode, 124, result.stderr)
        self.assert_fixture_gone()

    def test_leader_exits_without_done_and_with_closed_pipes(self):
        result = self.run_watchdog('/bin/sleep 600 >/dev/null 2>&1 & echo "$!" > "$1"; exit 0')
        self.assertEqual(result.returncode, 124, result.stderr)
        self.assertIn("lider çıktıktan sonra 1 sn".encode(), result.stderr)
        self.assert_fixture_gone()

    def test_kills_term_ignoring_grandchild(self):
        start = time.monotonic()
        result = self.run_watchdog('trap "" TERM; /bin/sleep 600 & echo "$!" > "$1"; printf "done çıktı\n"; exit 0')
        elapsed = time.monotonic() - start
        self.assertEqual(result.returncode, 124, result.stderr)
        self.assertGreaterEqual(elapsed, 3.9)
        self.assertLess(elapsed, 5)
        self.assert_fixture_gone()

    def test_total_deadline_and_stdout_marker_only(self):
        result = self.run_watchdog('echo "$$" > "$1"; printf "doneish\n"; printf "done\n" >&2; exec /bin/sleep 600', total=2)
        self.assertEqual(result.returncode, 124, result.stderr)
        self.assertIn("toplam 2 sn".encode(), result.stderr)
        self.assert_fixture_gone()

    def test_relays_sigterm_and_sigint_then_exits_by_same_signal(self):
        for incoming in (signal.SIGTERM, signal.SIGINT):
            with self.subTest(signal=incoming):
                self.pid_path.unlink(missing_ok=True)
                with subprocess.Popen(self.command('echo "$$" > "$1"; exec /bin/sleep 600'),
                                      stdout=subprocess.PIPE, stderr=subprocess.PIPE) as wrapper:
                    try:
                        deadline = time.monotonic() + 2
                        while not self.pid_path.is_file() and wrapper.poll() is None and time.monotonic() < deadline:
                            time.sleep(0.02)
                        self.assertTrue(self.pid_path.is_file())
                        wrapper.send_signal(incoming)
                        _, err = wrapper.communicate(timeout=5)
                        self.assertEqual(wrapper.returncode, -incoming, err)
                        self.assert_fixture_gone()
                    finally:
                        if wrapper.poll() is None:
                            wrapper.kill()
                        self.kill_fixture()
