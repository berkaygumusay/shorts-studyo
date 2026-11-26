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


# ---------------------------------------------------------------- damga = karenin kaynaktaki gerçek zamanı
@pytest.fixture(scope="module")
def zaman_videosu(tmp_path_factory):
    """Her karenin gri değeri zamanı kodlar (lum = 5*T): 50 sn, 25 fps. drawtext gerekmez."""
    v = tmp_path_factory.mktemp("zv") / "zaman.mp4"
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i",
                    "color=c=black:s=160x90:r=25:d=50,geq=lum='min(250,5*T)':cb=128:cr=128",
                    "-pix_fmt", "yuv420p", "-g", "50", str(v)], check=True)
    return v


def _kareler(video, **k):
    import argparse
    import sys
    sys.path.insert(0, str(BIN))
    import kare_sayfasi
    a = argparse.Namespace(zamanlar=None, aralik=None, fps=None, sure=None, video=str(video))
    for ad, d in k.items():
        setattr(a, ad, d)
    import tempfile
    tmp = Path(tempfile.mkdtemp(prefix="ks_test_"))
    return kare_sayfasi.kareleri_cikar(a, 160, 90, tmp)


def _gri(dosya):
    return Image.open(dosya).convert("L").getpixel((80, 45))


@pytest.mark.parametrize("kip,adim", [({"aralik": 4.0}, 4.0), ({"fps": 0.25, "sure": 50.0}, 4.0),
                                      ({"aralik": 2.5}, 2.5), ({"fps": 2.0, "sure": 10.0}, 0.5)])
def test_damga_gercek_zaman(zaman_videosu, kip, adim):
    kareler = _kareler(zaman_videosu, **kip)
    assert len(kareler) >= 5
    for i, (damga, dosya) in enumerate(kareler):
        assert damga == pytest.approx(i * adim, abs=0.05)               # damga 0, adım, 2 adım, ...
        beklenen = _gri(_kareler(zaman_videosu, zamanlar=f"{i * adim}")[0][1])   # tam o saniyeden tek kare (-ss)
        assert abs(_gri(dosya) - beklenen) <= 3, (i, damga, _gri(dosya), beklenen)   # kare gerçekten o andan


def test_aralik_4_damgalari_0_4_8(zaman_videosu):
    kareler = _kareler(zaman_videosu, aralik=4.0)
    assert [round(t) for t, _ in kareler[:3]] == [0, 4, 8]
    assert len(kareler) == 13   # 50 sn: 0, 4, ..., 48


def _zaman_listesi(video, **k):
    return [t for t, _ in _kareler(video, **k)]


def test_vfr_bosluklu_videoda_art_arda_kopya_kare_yok(tmp_path):
    v = tmp_path / "vfr.mp4"
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=160x90:r=25:d=40",
                    "-vf", "select='lt(mod(t,10),2)'", "-fps_mode", "passthrough",
                    "-pix_fmt", "yuv420p", str(v)], check=True)
    t = _zaman_listesi(v, aralik=4.0)
    assert len(t) >= 3
    assert all(b - a >= 3.9 for a, b in zip(t, t[1:])), t        # her kare en az bir adım sonra


def test_gec_baslayan_video_ve_sesli_dosya(tmp_path):
    v = tmp_path / "gec.mp4"
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-itsoffset", "1.4", "-f", "lavfi", "-i",
                    "testsrc=s=160x90:r=25:d=20", "-f", "lavfi", "-i", "sine=f=300:d=21", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", str(v)], check=True)
    t = _zaman_listesi(v, aralik=4.0)
    assert t[0] == pytest.approx(1.4, abs=0.05) and len(t) >= 4          # ilk kare ilk kare; sonrası ızgarada 4, 8, 12...
    assert [round(x) for x in t[1:4]] == [4, 8, 12]
    k = _zaman_listesi(v, fps=4.0, sure=3.0)                      # -t çıkış zamanıyla sayılır: sıfır kare değil
    assert len(k) >= 5 and k[0] == pytest.approx(1.4, abs=0.05) and k == sorted(k)


def test_fps4_sure3_oniki_kare(zaman_videosu):
    assert len(_zaman_listesi(zaman_videosu, fps=4.0, sure=3.0)) == 12


def test_gec_baslayan_goruntude_fps_sure_bos_degil(tmp_path):
    v = tmp_path / "gec5.mp4"
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-itsoffset", "5", "-f", "lavfi", "-i",
                    "testsrc=s=160x90:r=25:d=20", "-f", "lavfi", "-i", "sine=f=300:d=25", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", str(v)], check=True)
    k = _zaman_listesi(v, fps=4.0, sure=3.0)
    assert len(k) == 12 and k[0] == pytest.approx(5.0, abs=0.05)         # görüntünün İLK 3 sn'si
    assert k[-1] < 8.0


def _cpu_user(*cmd):
    import resource
    once = resource.getrusage(resource.RUSAGE_CHILDREN).ru_utime
    subprocess.run([str(c) for c in cmd], check=True, capture_output=True)
    return resource.getrusage(resource.RUSAGE_CHILDREN).ru_utime - once


def test_fps_sure_uzun_dosyada_cozmeyi_durdurur(tmp_path):
    v = tmp_path / "uzun.mp4"
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30:d=59",
                    "-f", "lavfi", "-i", "sine=d=59", "-pix_fmt", "yuv420p", "-shortest", str(v)], check=True)
    ortak = ["--kare", "160x90", "--izgara", "6x6"]
    kisa = _cpu_user(BETIK, v, "--cikti", tmp_path / "a.jpg", "--fps", "4", "--sure", "3", *ortak)
    tam = _cpu_user(BETIK, v, "--cikti", tmp_path / "b_%02d.jpg", "--aralik", "1", *ortak)
    assert kisa < 0.4 * tam, (kisa, tam)         # 3 sn'lik pencere için 59 sn'nin tamamı çözülmez


def test_fps_sure_gec_baslayan_ve_normal_sonuc_ayni_kalir(tmp_path):
    v = tmp_path / "gec.mp4"
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-itsoffset", "5", "-f", "lavfi", "-i",
                    "testsrc=s=160x90:r=25:d=40", "-f", "lavfi", "-i", "sine=f=300:d=45", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", str(v)], check=True)
    k = _zaman_listesi(v, fps=4.0, sure=3.0)
    assert len(k) == 12 and k[0] == pytest.approx(5.0, abs=0.05) and k[-1] < 8.0
