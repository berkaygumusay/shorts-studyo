import subprocess
from pathlib import Path

import pytest
from PIL import Image, ImageChops

BIN = Path(__file__).resolve().parent.parent / "bin"
BETIK = BIN / "kare_sayfasi.py"


@pytest.fixture(scope="module")
def video(tmp_path_factory):
    v = tmp_path_factory.mktemp("vid") / "test.mp4"
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i",
                    "testsrc=duration=10:size=1080x1920:rate=30", "-pix_fmt", "yuv420p", str(v)], check=True)
    return v


def calistir(*args):
    return subprocess.run([str(BETIK), *map(str, args)], capture_output=True, text=True)


def test_zamanlar_tek_sayfa(video, tmp_path):
    o = tmp_path / "k.jpg"
    r = calistir(video, "--cikti", o, "--zamanlar", "0.5,2,4,6.5,9", "--kare", "270x480",
                 "--izgara", "3x2", "--damga", "sn")
    assert r.returncode == 0, r.stderr
    assert Image.open(o).size == (810, 960)


def test_aralik_coklu_sayfa(video, tmp_path):
    r = calistir(video, "--cikti", tmp_path / "s_%02d.jpg", "--aralik", "1", "--kare", "270x-1",
                 "--izgara", "3x2", "--damga", "hms")
    assert r.returncode == 0, r.stderr
    assert (tmp_path / "s_01.jpg").exists() and (tmp_path / "s_02.jpg").exists()
    assert not (tmp_path / "s_00.jpg").exists()


def test_kanca_sayfasi(video, tmp_path):
    o = tmp_path / "kanca.jpg"
    r = calistir(video, "--cikti", o, "--fps", "4", "--sure", "3.0", "--kare", "270x480",
                 "--izgara", "6x2", "--damga", "sn")
    assert r.returncode == 0, r.stderr
    assert Image.open(o).size == (1620, 960)


def test_damga_basilir(video, tmp_path):
    ortak = ["--zamanlar", "3", "--kare", "270x480", "--izgara", "1x1"]
    assert calistir(video, "--cikti", tmp_path / "d.png", *ortak, "--damga", "sn").returncode == 0
    assert calistir(video, "--cikti", tmp_path / "n.png", *ortak).returncode == 0
    kutu = (0, 0, 120, 40)
    fark = ImageChops.difference(Image.open(tmp_path / "d.png").convert("RGB").crop(kutu),
                                 Image.open(tmp_path / "n.png").convert("RGB").crop(kutu))
    assert fark.getbbox() is not None


def test_olmayan_video(tmp_path):
    r = calistir(tmp_path / "yok.mp4", "--cikti", tmp_path / "x.jpg", "--aralik", "1",
                 "--kare", "270x480", "--izgara", "3x2")
    assert r.returncode != 0
    assert r.stderr.strip()
    assert not (tmp_path / "x.jpg").exists()


def test_drawtext_kullanilmiyor():
    for ad in ("topla.py", "kontrol.py", "kare_sayfasi.py"):
        assert "drawtext" not in (BIN / ad).read_text(), ad


def test_video_sonunu_asan_zaman_atlanir(video, tmp_path):
    o = tmp_path / "k.jpg"
    r = calistir(video, "--cikti", o, "--zamanlar", "0.5,1.5,5,9,25.5", "--kare", "270x480",
                 "--izgara", "3x2", "--damga", "sn")
    assert r.returncode == 0, r.stderr
    assert o.exists()
    assert "25.5" in r.stderr


def test_hic_kare_yoksa_hata(video, tmp_path):
    r = calistir(video, "--cikti", tmp_path / "k.jpg", "--zamanlar", "50,60", "--kare", "270x480", "--izgara", "3x2")
    assert r.returncode != 0


def test_yukseklik_eksi_bir_oran_korur(video, tmp_path):
    o = tmp_path / "k.jpg"
    r = calistir(video, "--cikti", o, "--zamanlar", "1", "--kare", "270x-1", "--izgara", "1x1")
    assert r.returncode == 0, r.stderr
    assert Image.open(o).size == (270, 480)


@pytest.mark.parametrize("kare", ["270x0", "270x-5"])
def test_gecersiz_kare_yuksekligi(video, tmp_path, kare):
    r = calistir(video, "--cikti", tmp_path / "k.jpg", "--zamanlar", "1", "--kare", kare, "--izgara", "1x1")
    assert r.returncode != 0 and "Traceback" not in r.stderr


def test_gecersiz_cikti_deseni(video, tmp_path):
    r = calistir(video, "--cikti", tmp_path / "k_%q.jpg", "--aralik", "1", "--kare", "270x480", "--izgara", "3x2")
    assert r.returncode != 0 and "Traceback" not in r.stderr


def test_kapasite_asimi_sayfasiz_cikti(video, tmp_path):
    o = tmp_path / "k.jpg"
    r = calistir(video, "--cikti", o, "--aralik", "1", "--kare", "270x480", "--izgara", "3x2")
    assert r.returncode != 0 and "sığmaz" in r.stderr
    assert not o.exists()
