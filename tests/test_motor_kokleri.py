import os
import subprocess
from pathlib import Path

DEPO = Path(__file__).resolve().parent.parent


def motor(*args, isler, yol_basi=None):
    env = {**os.environ, "MOTOR_ISLER": isler}
    if yol_basi is not None:
        env["PATH"] = f"{yol_basi}{os.pathsep}{env['PATH']}"
    return subprocess.run([str(DEPO / "motor.sh"), *args], capture_output=True, text=True, env=env, timeout=30)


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


def test_arayuz_acikken_derlemez(tmp_path):
    kok = (tmp_path / "isler").resolve()
    kok.mkdir()
    (kok / ".arayuz.kilit").write_text(str(os.getpid()))  # canlı pid: çalışan sunucu
    sahte = tmp_path / "bin"
    sahte.mkdir()
    iz = tmp_path / "calisti"
    # node "bayat" der (çıkış 1), npm çalışırsa iz bırakır: derleme/başlatma denenirse görünür
    (sahte / "node").write_text("#!/bin/sh\nexit 1\n")
    (sahte / "npm").write_text(f"#!/bin/sh\necho npm >> {iz}\n")
    for f in ("node", "npm"):
        (sahte / f).chmod(0o755)
    r = motor("arayuz", isler=str(kok), yol_basi=str(sahte))
    assert r.returncode == 1
    assert f"arayuz zaten açık (pid {os.getpid()}); yeni derleme yapılmadı" in r.stderr
    assert not iz.exists()  # npm hiç çalışmadı


def _masaustu_ortami(tmp_path):
    """Sahte swift/open PATH'te iz bırakır; STUDYO_CIKTI geçici, gerçek önbelleğe dokunulmaz."""
    kok = (tmp_path / "isler").resolve()
    kok.mkdir()
    cikti = tmp_path / "cikti"
    (cikti / "Shorts Stüdyo.app").mkdir(parents=True)
    sahte = tmp_path / "bin"
    sahte.mkdir()
    iz = tmp_path / "iz"
    (sahte / "swift").write_text(f"#!/bin/sh\necho swift >> {iz}\n")
    (sahte / "open").write_text(f'#!/bin/sh\nprintf "open %s\\n" "$*" >> {iz}\n')
    for f in ("swift", "open"):
        (sahte / f).chmod(0o755)
    return kok, cikti, sahte, iz


def _masaustu(kok, cikti, sahte):
    env = {**os.environ, "MOTOR_ISLER": str(kok), "STUDYO_CIKTI": str(cikti)}
    env["PATH"] = f"{sahte}{os.pathsep}{env['PATH']}"
    return subprocess.run([str(DEPO / "motor.sh"), "masaustu"], capture_output=True, text=True, env=env, timeout=30)


def test_masaustu_kilitliyken_acilmaz(tmp_path):
    kok, cikti, sahte, iz = _masaustu_ortami(tmp_path)
    (kok / ".arayuz.kilitli").write_text('{"neden": "x"}\n')
    r = _masaustu(kok, cikti, sahte)
    assert r.returncode == 1
    assert ".arayuz.kilitli dosyasını incele, sil, sonra aç" in r.stderr
    assert str(kok / ".arayuz.kilitli") in r.stderr
    assert not iz.exists()  # ne swift ne open çalıştı


def test_masaustu_acikken_derlemez(tmp_path):
    kok, cikti, sahte, iz = _masaustu_ortami(tmp_path)
    (kok / ".arayuz.kilit").write_text(str(os.getpid()))  # canlı pid: çalışan sunucu
    r = _masaustu(kok, cikti, sahte)
    assert r.returncode == 0, r.stderr
    satirlar = iz.read_text().splitlines()
    assert not any(s.startswith("swift") for s in satirlar)  # derleme denenmedi
    acilan = [s for s in satirlar if s.startswith("open")]
    assert len(acilan) == 1 and acilan[0].endswith(".app")
    assert "--env MOTOR_ISLER=" + str(kok) in acilan[0]


def test_masaustu_acikken_uygulama_yoksa_cikar(tmp_path):
    kok, cikti, sahte, iz = _masaustu_ortami(tmp_path)
    (cikti / "Shorts Stüdyo.app").rmdir()
    (kok / ".arayuz.kilit").write_text(str(os.getpid()))
    r = _masaustu(kok, cikti, sahte)
    assert r.returncode == 1
    assert f"arayuz açık (pid {os.getpid()}); önce kapat" in r.stderr
    assert not iz.exists()
