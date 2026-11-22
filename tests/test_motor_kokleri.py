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


def test_arayuz_kilitliyken_acilmaz(tmp_path):
    kok = (tmp_path / "isler").resolve()
    kok.mkdir()
    (kok / ".arayuz.kilitli").write_text('{"neden": "x"}\n')
    r = motor("arayuz", isler=str(kok))
    assert r.returncode == 1
    assert ".arayuz.kilitli dosyasını incele, sil, sonra aç" in r.stderr
    assert str(kok / ".arayuz.kilitli") in r.stderr
    assert r.stdout == ""  # npm çalışmadı
