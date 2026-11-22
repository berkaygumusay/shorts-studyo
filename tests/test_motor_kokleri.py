import os
import subprocess
from pathlib import Path

DEPO = Path(__file__).resolve().parent.parent


def motor(*args, isler):
    env = {**os.environ, "MOTOR_ISLER": isler}
    return subprocess.run([str(DEPO / "motor.sh"), *args], capture_output=True, text=True, env=env)


def test_isler_koku_ortamdan(tmp_path):
    kok = (tmp_path / "isler").resolve()
    kok.mkdir()
    gercek = DEPO / "isler" / "yok-is-kok-testi"
    assert not gercek.exists()
    r = motor("muzik-gecici", "yok-is-kok-testi", isler=str(kok))
    assert r.returncode != 0
    assert str(kok / "yok-is-kok-testi") in r.stderr
    assert not gercek.exists()


def test_bos_isler_koku_depo_islerine_duser():
    r = motor("muzik-gecici", "yok-is-kok-testi", isler="")
    assert r.returncode != 0
    assert str(DEPO / "isler" / "yok-is-kok-testi") in r.stderr
    assert not (DEPO / "isler" / "yok-is-kok-testi").exists()
