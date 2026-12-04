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
    gercek = DEPO / "kanallar/easter-egg-lab/isler/yok-is-kok-testi"
    assert not gercek.exists()
    r = motor("muzik-gecici", "yok-is-kok-testi", isler=str(kok))
    assert r.returncode != 0
    assert str(kok / "yok-is-kok-testi") in r.stderr
    assert not gercek.exists()


def test_bos_isler_koku_depo_islerine_duser():
    r = motor("muzik-gecici", "yok-is-kok-testi", isler="")
    assert r.returncode != 0
    varsayilan = DEPO / "kanallar/easter-egg-lab/isler/yok-is-kok-testi"
    assert str(varsayilan) in r.stderr
    assert not varsayilan.exists()


def test_durum_yeni_kokleri_okur_ve_eski_veride_durur(tmp_path):
    import shutil

    (tmp_path / "bin").mkdir()
    shutil.copy2(DEPO / "motor.sh", tmp_path / "motor.sh")
    shutil.copy2(DEPO / "bin/oyun.py", tmp_path / "bin/oyun.py")
    yeni = tmp_path / "kanallar/easter-egg-lab"
    (yeni / "kuyruk").mkdir(parents=True)
    (yeni / "kuyruk/ONAY.md").write_text("YENI-ONAY\n")
    (yeni / "inceleme/paket").mkdir(parents=True)
    once = subprocess.run([str(tmp_path / "motor.sh"), "durum"], capture_output=True, text=True)
    assert once.returncode == 0
    assert "YENI-ONAY" in once.stdout and "paket" in once.stdout
    (tmp_path / "islenen.jsonl").write_text("{\"id\":\"eski\"}\n")
    sonra = subprocess.run([str(tmp_path / "motor.sh"), "durum"], capture_output=True, text=True)
    assert sonra.returncode != 0 and "EEL verisi iki konumda" in sonra.stderr


def test_arayuz_kilidi_studyonun_sectigi_depoda_denetime_girer(tmp_path):
    import shutil

    motor_depo = tmp_path / "motor"
    motor_depo.mkdir()
    (motor_depo / "bin").mkdir()
    shutil.copy2(DEPO / "motor.sh", motor_depo / "motor.sh")
    shutil.copy2(DEPO / "bin/oyun.py", motor_depo / "bin/oyun.py")
    (motor_depo / "islenen.jsonl").write_text("{\"id\":\"eski\"}\n")
    studyo = tmp_path / "studyo"
    isler = studyo / "kanallar/easter-egg-lab/isler"
    isler.mkdir(parents=True)
    (isler / ".arayuz.kilitli").touch()
    sonuc = subprocess.run(
        [str(motor_depo / "motor.sh"), "arayuz"],
        env={**os.environ, "MOTOR_DEPO": str(studyo), "MOTOR_ISLER": ""},
        capture_output=True,
        text=True,
    )
    assert sonuc.returncode == 1
    assert str(isler / ".arayuz.kilitli") in sonuc.stderr


def test_arayuz_goreli_gecersiz_kilmalari_baslatilan_surece_mutlak_verir(tmp_path):
    sahte = tmp_path / "bin"
    sahte.mkdir()
    npm = sahte / "npm"
    npm.write_text('#!/bin/sh\nprintf "%s\\n" "$MOTOR_DEPO" "$MOTOR_ISLER"\n')
    npm.chmod(0o755)
    sonuc = subprocess.run(
        [str(DEPO / "motor.sh"), "arayuz"],
        cwd=tmp_path,
        env={**os.environ, "PATH": f"{sahte}{os.pathsep}{os.environ['PATH']}",
             "MOTOR_DEPO": "depo", "MOTOR_ISLER": "özel işler"},
        capture_output=True,
        text=True,
    )
    assert sonuc.returncode == 0, sonuc.stderr
    assert sonuc.stdout.splitlines() == [str(tmp_path / "depo"), str(tmp_path / "özel işler")]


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
    # npm çalışırsa iz bırakır: başlatma denenirse görünür
    (sahte / "npm").write_text(f"#!/bin/sh\necho npm >> {iz}\n")
    (sahte / "npm").chmod(0o755)
    r = motor("arayuz", isler=str(kok), yol_basi=str(sahte))
    assert r.returncode == 1
    assert f"arayuz zaten açık (pid {os.getpid()})" in r.stderr
    assert "derleme" not in r.stderr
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
    (sahte / "open").write_text(f'#!/bin/sh\necho OPEN >> {iz}\nprintf "ARG %s\\n" "$@" >> {iz}\n')
    for f in ("swift", "open"):
        (sahte / f).chmod(0o755)
    return kok, cikti, sahte, iz


def _masaustu(kok, cikti, sahte, ek=None):
    env = {**os.environ, "MOTOR_ISLER": str(kok), "STUDYO_CIKTI": str(cikti), **(ek or {})}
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
    ek = {"ARAYUZ_SENARYO": "bir iki  üç", "CARTESIA_API_KEY": "gizli-anahtar"}
    r = _masaustu(kok, cikti, sahte, ek)
    assert r.returncode == 0, r.stderr
    assert f"arayuz açık (pid {os.getpid()}); derleme atlandı" in r.stderr
    satirlar = iz.read_text().splitlines()
    assert "swift" not in satirlar  # derleme denenmedi
    assert satirlar.count("OPEN") == 1
    argler = [s[4:] for s in satirlar if s.startswith("ARG ")]
    assert argler[-1].endswith(".app")
    i = argler.index(f"MOTOR_ISLER={kok}")
    assert argler[i - 1] == "--env"
    assert "ARAYUZ_SENARYO=bir iki  üç" in argler  # boşluklu değer tek argüman
    assert not any("CARTESIA" in a or "gizli-anahtar" in a for a in argler)  # izinli liste dışı geçmez


def test_masaustu_olu_pid_kilidi_derler(tmp_path):
    kok, cikti, sahte, iz = _masaustu_ortami(tmp_path)
    olu = subprocess.Popen(["true"])
    olu.wait()
    (kok / ".arayuz.kilit").write_text(str(olu.pid))
    r = _masaustu(kok, cikti, sahte)
    satirlar = iz.read_text().splitlines()
    assert "swift" in satirlar  # eski kilit derlemeyi engellemez
    assert "OPEN" not in satirlar  # sahte swift çıktı üretmediği için paketleme düştü
    assert r.returncode == 1


def test_masaustu_acikken_uygulama_yoksa_cikar(tmp_path):
    kok, cikti, sahte, iz = _masaustu_ortami(tmp_path)
    (cikti / "Shorts Stüdyo.app").rmdir()
    (kok / ".arayuz.kilit").write_text(str(os.getpid()))
    r = _masaustu(kok, cikti, sahte)
    assert r.returncode == 1
    assert f"arayuz açık (pid {os.getpid()}); önce kapat" in r.stderr
    assert not iz.exists()
