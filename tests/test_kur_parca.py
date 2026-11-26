"""Çekim parçalarının sırası, önbelleği, taslak ve iptal davranışı."""
import hashlib
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import time
from bisect import bisect_right
from importlib.util import module_from_spec, spec_from_file_location

import pytest

from test_kontrol_oyun import KUR, ff


@pytest.fixture
def is_dizini(tmp_path, monkeypatch):
    monkeypatch.delenv("MOTOR_KUR_ISCI", raising=False)
    monkeypatch.delenv("MOTOR_KUR_ONBELLEK", raising=False)
    for harf, renk in (("A", 0), ("B", 115)):
        ff("-f", "lavfi", "-i", f"testsrc2=s=320x180:r=30:d=3,hue=h={renk}", "-pix_fmt", "yuv420p",
           str(tmp_path / f"{harf}.mp4"))
    ff("-f", "lavfi", "-i", "sine=f=300:r=48000:d=3", "-ac", "1", str(tmp_path / "anlatim.wav"))
    sinirlar = [0, 0.73, 1.49, 2.32, 3]
    tablo = {
        "ayar": {"sure": 3, "anlatim": "anlatim.wav", "cikti": "cikti/x.mp4", "konu": "bigfoot"},
        "kaynaklar": {harf: {"dosya": f"{harf}.mp4"} for harf in "AB"},
        "cekimler": [{"bas": bas, "son": son, "kt": 0.2 * indis, "kaynak": "AB"[indis % 2]}
                     for indis, (bas, son) in enumerate(zip(sinirlar, sinirlar[1:]))],
    }
    (tmp_path / "cekimler.json").write_text(json.dumps(tablo))
    (tmp_path / "cikti").mkdir()
    return tmp_path


def kur(dizin, *bayraklar, **ortam):
    return subprocess.run([sys.executable, str(KUR), str(dizin / "cekimler.json"), *bayraklar],
                          cwd=dizin, env={**os.environ, **ortam}, capture_output=True, text=True)


def akislari_oku(video):
    sonuc = subprocess.check_output(["ffprobe", "-v", "error", "-count_packets", "-show_entries",
                                     "stream=codec_type,width,height,r_frame_rate,nb_read_packets",
                                     "-of", "json", str(video)])
    return json.loads(sonuc)["streams"]


def kare_ozetleri(video):
    sonuc = subprocess.check_output(["ffmpeg", "-nostdin", "-v", "error", "-i", str(video), "-map", "0:v:0",
                                     "-fps_mode", "passthrough", "-f", "framemd5", "-"], text=True)
    return [satir.rsplit(",", 1)[-1].strip() for satir in sonuc.splitlines() if not satir.startswith("#")]


def bicim_dogrula(video, genislik, yukseklik, fps, kare):
    goruntu, ses = akislari_oku(video)
    assert (goruntu["codec_type"], goruntu["width"], goruntu["height"]) == ("video", genislik, yukseklik)
    assert (goruntu["r_frame_rate"], int(goruntu["nb_read_packets"])) == (f"{fps}/1", kare)
    assert ses["codec_type"] == "audio"


def test_parcali_render_kare_sayisi_ve_ses(is_dizini):
    sonuc = kur(is_dizini)
    assert sonuc.returncode == 0, sonuc.stderr
    bicim_dogrula(is_dizini / "cikti/x.mp4", 1080, 1920, 30, 90)
    parcalar = list((is_dizini / "ara/cekim").glob("*.mp4"))
    assert len(parcalar) == 4
    assert all(len(akislari_oku(parca)) == 1 for parca in parcalar)


def test_izgaraya_dusmeyen_sinirlar_tam_ve_taslak(is_dizini):
    tablo_yolu = is_dizini / "cekimler.json"
    tablo = json.loads(tablo_yolu.read_text())
    sinirlar = (0, 0.95, 2.37, 3.0)
    tablo["cekimler"] = [{**cekim, "bas": bas, "son": son}
                         for cekim, bas, son in zip(tablo["cekimler"], sinirlar, sinirlar[1:])]
    tablo_yolu.write_text(json.dumps(tablo))

    durumlar = (
        ((), "x.mp4", 90),
        (("--taslak",), "x-taslak.mp4", 45),
        (("--taslak", "--son", "2.97"), "x-taslak.mp4", 45),  # Ses, video ızgarasından kısa kalır.
    )
    for bayraklar, dosya, beklenen in durumlar:
        sonuc = kur(is_dizini, *bayraklar)
        assert sonuc.returncode == 0, sonuc.stderr
        adet = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_frames",
                                        "-show_entries", "stream=nb_read_frames", "-of", "default=nw=1:nk=1",
                                        str(is_dizini / "cikti" / dosya)])
        assert int(adet) == beklenen


def test_parca_araliklari_birim():
    spec = spec_from_file_location("kur_parca", KUR)
    modul = module_from_spec(spec)
    spec.loader.exec_module(modul)
    sinirlar = (0, 2.0, 3.5, 5.0, 7.5, 9.5, 13.3, 15.3, 16.4, 16.9, 18.9, 20.9, 22.1, 25.1, 26.9, 29.2, 31.445)

    def cekim_index(zaman):
        return bisect_right(sinirlar[1:-1], zaman)

    for fps in (15, 30):
        toplam, araliklar = modul.kare_araliklari(0, 31.445, fps, cekim_index)
        assert toplam == round(31.445 * fps)
        assert toplam == sum(son - bas for _, bas, son in araliklar)
        assert [indis for indis, _, _ in araliklar] == list(range(len(sinirlar) - 1))
        ilk = 0
        for indis, bas, son in araliklar:
            assert bas == ilk and bas < son
            assert all(cekim_index(kare / fps) == indis for kare in range(bas, son))
            ilk = son


def test_kisa_aralikta_kare_dusmeyen_cekim_parca_uretmez(is_dizini):
    tablo_yolu = is_dizini / "cekimler.json"
    tablo = json.loads(tablo_yolu.read_text())
    ilk = tablo["cekimler"][0]
    tablo["cekimler"].insert(1, {**ilk, "bas": 0.725})
    ilk["son"] = 0.725
    tablo_yolu.write_text(json.dumps(tablo))
    sonuc = kur(is_dizini, "--bas", "0.2", "--son", "2.8")
    assert sonuc.returncode == 0, sonuc.stderr
    bicim_dogrula(is_dizini / "cikti/x.mp4", 1080, 1920, 30, 78)
    assert len(list((is_dizini / "ara/cekim").glob("*.mp4"))) == 4
    assert "çekim 2/5 hazır" not in sonuc.stderr


def test_tek_isci_ile_ayni_parcalar(is_dizini):
    dizin = is_dizini / "ara/cekim"
    tek, cok = (is_dizini / f"cikti/{ad}.mp4" for ad in ("tek", "cok"))
    sonuc = kur(is_dizini, "--cikti", str(tek), MOTOR_KUR_ISCI="1")
    assert sonuc.returncode == 0, sonuc.stderr
    adetler = {}
    for video, ortam in ((tek, None), (cok, {"MOTOR_KUR_ONBELLEK": "0"})):
        if ortam:
            sonuc = kur(is_dizini, "--cikti", str(video), **ortam)
            assert sonuc.returncode == 0, sonuc.stderr
        parcalar = sorted((kare_ozetleri(parca) for parca in dizin.glob("*.mp4")), key=len)
        sayilar = [22, 23, 25, 20]
        adetler[video] = {parca.name: int(akislari_oku(parca)[0]["nb_read_packets"]) for parca in dizin.glob("*.mp4")}
        assert sorted(adetler[video].values()) == sorted(sayilar)
        ozetler = {len(parca): parca for parca in parcalar}
        assert kare_ozetleri(video) == [ozet for adet in sayilar for ozet in ozetler[adet]]
    assert adetler[tek] == adetler[cok]
    sonuc = subprocess.run(["ffmpeg", "-nostdin", "-i", str(tek), "-i", str(cok), "-lavfi", "psnr",
                            "-an", "-f", "null", "-"], capture_output=True, text=True, check=True)
    ortalama = re.search(r"average:(inf|[\d.]+)", sonuc.stderr)
    assert ortalama and float(ortalama[1]) >= 45, sonuc.stderr


def test_onbellek_degismeyen_cekimi_yeniden_uretmez(is_dizini):
    ilk = kur(is_dizini)
    assert ilk.returncode == 0, ilk.stderr
    ikinci = kur(is_dizini)
    assert ikinci.returncode == 0, ikinci.stderr
    assert ikinci.stderr.count("önbellekten") == 4
    dizin = is_dizini / "ara/cekim"
    for indis in range(13):
        eski = dizin / f"{indis:032x}.mp4"
        eski.touch()
        os.utime(eski, (indis + 1, indis + 1))
    tablo_yolu = is_dizini / "cekimler.json"
    tablo = json.loads(tablo_yolu.read_text())
    tablo["cekimler"][1]["parlaklik"] = 0.1
    tablo_yolu.write_text(json.dumps(tablo))
    sonuc = kur(is_dizini)
    assert sonuc.returncode == 0, sonuc.stderr
    assert sonuc.stderr.count("önbellekten") == 3
    assert "çekim 2/4 hazır" in sonuc.stderr
    assert len(list(dizin.glob("*.mp4"))) == 12
    assert not (dizin / f"{0:032x}.mp4").exists()
    assert (dizin / f"{12:032x}.mp4").exists()
    bicim_dogrula(is_dizini / "cikti/x.mp4", 1080, 1920, 30, 90)


def test_onbellek_kapali(is_dizini):
    ilk = kur(is_dizini)
    assert ilk.returncode == 0, ilk.stderr
    sonuc = kur(is_dizini, MOTOR_KUR_ONBELLEK="0")
    assert sonuc.returncode == 0, sonuc.stderr
    assert "önbellekten" not in sonuc.stderr
    assert sonuc.stderr.count("hazır (") == 4


def test_taslak_cikti(is_dizini):
    ana = is_dizini / "cikti/x.mp4"
    sonuc = kur(is_dizini, "--taslak")
    assert sonuc.returncode == 0, sonuc.stderr
    assert not ana.exists()
    bicim_dogrula(is_dizini / "cikti/x-taslak.mp4", 540, 960, 15, 45)
    sonuc = kur(is_dizini)
    assert sonuc.returncode == 0, sonuc.stderr
    once = ana.stat().st_mtime_ns, hashlib.sha256(ana.read_bytes()).digest()
    sonuc = kur(is_dizini, "--taslak")
    assert sonuc.returncode == 0, sonuc.stderr
    assert sonuc.stderr.count("önbellekten") == 4
    assert (ana.stat().st_mtime_ns, hashlib.sha256(ana.read_bytes()).digest()) == once
    sonuc = kur(is_dizini, "--taslak", "--cikti", "cikti/x.mp4")
    assert sonuc.returncode == 1 and "Traceback" not in sonuc.stderr
    assert (ana.stat().st_mtime_ns, hashlib.sha256(ana.read_bytes()).digest()) == once


def test_isci_hatasi_anlasilir(is_dizini):
    tablo_yolu = is_dizini / "cekimler.json"
    tablo = json.loads(tablo_yolu.read_text())
    tablo["cekimler"][2]["kt"] = 500
    tablo_yolu.write_text(json.dumps(tablo))
    ana = is_dizini / "cikti/x.mp4"
    ana.write_bytes(b"ESKI")
    sonuc = kur(is_dizini, MOTOR_KUR_ISCI="2")
    assert sonuc.returncode == 1, sonuc.stderr
    assert "çekim 3: kaynak A t=500.01 sn'de kare yok" in sonuc.stderr
    assert "Traceback" not in sonuc.stderr
    assert ana.read_bytes() == b"ESKI"
    assert not list((is_dizini / "ara/cekim").glob("*.yarim*"))


@pytest.mark.parametrize("isci", ["1", "2"])
def test_sigterm_temiz(is_dizini, isci):
    ana = is_dizini / "cikti/x.mp4"
    ana.write_bytes(b"ESKI")
    gercek = shutil.which("ffmpeg")
    sahte = is_dizini / "ffmpeg"
    sahte.write_text(f"#!{sys.executable}\n"
                     "import os, sys, time\nfrom pathlib import Path\n"
                     "if 'rawvideo' in sys.argv and '-' in sys.argv and sys.argv[-1].endswith('.mp4'):\n"
                     "    Path(sys.argv[-1]).touch()\n"
                     "    with open('kodlayicilar', 'a') as f:\n"
                     "        f.write(f'{os.getpid()} {os.getppid()}\\n')\n"
                     "    time.sleep(120)\n"
                     f"os.execv({gercek!r}, [{gercek!r}, *sys.argv[1:]])\n")
    sahte.chmod(0o755)
    hazir = is_dizini / "kodlayicilar"
    with subprocess.Popen([sys.executable, str(KUR), str(is_dizini / "cekimler.json")], cwd=is_dizini,
                          env={**os.environ, "PATH": f"{is_dizini}{os.pathsep}{os.environ['PATH']}",
                               "MOTOR_KUR_ISCI": isci}, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          text=True) as surec:
        try:
            sinir = time.monotonic() + 30
            while not (hazir.exists() and hazir.read_text().count("\n") >= int(isci)):
                assert surec.poll() is None and time.monotonic() < sinir
                time.sleep(0.05)
            surec.send_signal(signal.SIGTERM)
            _, stderr = surec.communicate(timeout=15)
            assert surec.returncode == 143, stderr
            assert ana.read_bytes() == b"ESKI"
            assert not list(is_dizini.rglob("*.yarim*"))
            kalan = subprocess.run(["pgrep", "-f", re.escape(str(is_dizini))], capture_output=True, text=True)
            assert kalan.returncode == 1, kalan.stdout + kalan.stderr
            pidler = sorted({pid for pid in hazir.read_text().split() if pid != str(surec.pid)})
            kalan = subprocess.run(["ps", "-p", ",".join(pidler), "-o", "pid="], capture_output=True, text=True)
            assert not kalan.stdout.strip(), kalan.stdout
        except BaseException:
            if surec.poll() is None:
                surec.kill()
                surec.wait()
            if hazir.exists():
                for pid in set(map(int, hazir.read_text().split())) - {surec.pid}:
                    try:
                        os.kill(pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass
            raise
