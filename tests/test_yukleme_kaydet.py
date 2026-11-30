import json
import shutil
import subprocess
import sys
from datetime import datetime, timedelta
from pathlib import Path

import pytest


PAKET = "2026-11-30-ornek"
VIDEO = "Abc_012-xYz"
KANAL = "@ornek.kanal"
BETIK = Path(__file__).resolve().parents[1] / "bin" / "yukleme_kaydet.py"


@pytest.fixture
def kosucu(tmp_path, monkeypatch):
    depo = tmp_path / "depo"
    ev = tmp_path / "ev"
    monkeypatch.setenv("HOME", str(ev))
    kayit = ev / "Library" / "Application Support" / "shorts-studyo" / "yuklemeler.jsonl"
    betik = depo / "bin" / BETIK.name
    betik.parent.mkdir(parents=True)
    if BETIK.is_file():
        shutil.copyfile(BETIK, betik)
    (depo / "ayar.json").write_text(json.dumps({"yukleme": {"kayit": str(kayit)}}), encoding="utf-8")

    def kos(**degisen):
        secenekler = {"paket": PAKET, "video-id": VIDEO, "kanal": KANAL, **degisen}
        argumanlar = [parca for anahtar, deger in secenekler.items() for parca in (f"--{anahtar}", deger)]
        return subprocess.run([sys.executable, str(betik), *argumanlar], cwd=tmp_path, capture_output=True, text=True)

    return kos, kayit, depo


def test_gecerli_satir(kosucu):
    kos, kayit, _ = kosucu
    sonuc = kos()
    assert sonuc.returncode == 0, sonuc.stderr
    satir = json.loads(kayit.read_text(encoding="utf-8"))
    zaman = datetime.fromisoformat(satir.pop("zaman").replace("Z", "+00:00"))
    assert zaman.utcoffset() == timedelta(0)
    assert satir == {"paket": PAKET, "video_id": VIDEO, "url": f"https://youtu.be/{VIDEO}", "gorunurluk": "gizli", "kanal": KANAL}


@pytest.mark.parametrize("alan,deger", [("paket", "../ornek"), ("video-id", "kisa"), ("kanal", "etiketsiz"), ("gorunurluk", "herkese-acik")])
def test_gecersiz_girdi_dosyayi_degistirmez(kosucu, alan, deger):
    kos, kayit, _ = kosucu
    kayit.parent.mkdir(parents=True)
    kayit.write_bytes(b"onceki satir\n")
    sonuc = kos(**{alan: deger})
    assert sonuc.returncode == 2
    assert "geçersiz" in sonuc.stderr
    assert kayit.read_bytes() == b"onceki satir\n"


def test_iki_yukleme_iki_satir(kosucu):
    kos, kayit, _ = kosucu
    assert kos().returncode == 0
    assert kos(**{"video-id": "Xbc_012-xYz", "gorunurluk": "gizli"}).returncode == 0
    assert [json.loads(satir)["video_id"] for satir in kayit.read_text(encoding="utf-8").splitlines()] == [VIDEO, "Xbc_012-xYz"]


def test_ev_dizini_acilir(kosucu):
    kos, kayit, depo = kosucu
    (depo / "ayar.json").write_text(json.dumps({"yukleme": {"kayit": "~/" + str(kayit.relative_to(kayit.parents[3]))}}), encoding="utf-8")
    assert kos().returncode == 0
    assert kayit.is_file()


def test_tireyle_baslayan_video_kimligi(kosucu):
    kos, kayit, _ = kosucu
    sonuc = kos(**{"video-id": "-Abc012xYz_"})
    assert sonuc.returncode == 0, sonuc.stderr
    assert json.loads(kayit.read_text(encoding="utf-8"))["video_id"] == "-Abc012xYz_"


def test_yarim_satirdan_sonra_yeni_satir(kosucu):
    kos, kayit, _ = kosucu
    kayit.parent.mkdir(parents=True)
    kayit.write_bytes(b'{"paket":')
    assert kos().returncode == 0
    once, son = kayit.read_bytes().splitlines()
    assert once == b'{"paket":'
    assert json.loads(son)["paket"] == PAKET


def test_ortam_degiskeni_kayit_yolunu_belirler(tmp_path):
    import subprocess, sys, os
    from pathlib import Path
    hedef = tmp_path / "y.jsonl"
    betik = Path(__file__).resolve().parents[1] / "bin" / "yukleme_kaydet.py"
    r = subprocess.run([sys.executable, str(betik), "--paket", "2026-11-27-ornek", "--video-id", "abcdefghijk",
                        "--kanal", "@deneme"], env={**os.environ, "MOTOR_YUKLEME_KAYDI": str(hedef)})
    assert r.returncode == 0 and hedef.read_text().count("\n") == 1
