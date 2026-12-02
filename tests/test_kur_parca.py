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
from types import SimpleNamespace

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


@pytest.fixture
def kur_modul():
    spec = spec_from_file_location("kur_parca", KUR)
    modul = module_from_spec(spec)
    spec.loader.exec_module(modul)
    return modul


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


def test_parca_araliklari_birim(kur_modul):
    sinirlar = (0, 2.0, 3.5, 5.0, 7.5, 9.5, 13.3, 15.3, 16.4, 16.9, 18.9, 20.9, 22.1, 25.1, 26.9, 29.2, 31.445)

    def cekim_index(zaman):
        return bisect_right(sinirlar[1:-1], zaman)

    for fps in (15, 30):
        toplam, araliklar = kur_modul.kare_araliklari(0, 31.445, fps, cekim_index)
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
    for indis in range(50):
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
    assert len(list(dizin.glob("*.mp4"))) == 48
    assert not (dizin / f"{0:032x}.mp4").exists()
    assert (dizin / f"{49:032x}.mp4").exists()
    bicim_dogrula(is_dizini / "cikti/x.mp4", 1080, 1920, 30, 90)


def test_isci_baslamadan_tablo_degisirse_parca_yazilmaz(is_dizini):
    gercek = shutil.which("ffmpeg")
    sahte = is_dizini / "ffmpeg"
    sahte.write_text(f"#!{sys.executable}\n"
                     "import json, os, sys\nfrom pathlib import Path\n"
                     "if sys.argv[-1].endswith('miks_0-3.yarim.wav'):\n"
                     "    tablo = Path('cekimler.json')\n"
                     "    veri = json.loads(tablo.read_text())\n"
                     "    veri['cekimler'][0]['parlaklik'] = 0.1\n"
                     "    ara = tablo.with_suffix('.tmp')\n"
                     "    ara.write_text(json.dumps(veri))\n"
                     "    os.replace(ara, tablo)\n"
                     f"os.execv({gercek!r}, [{gercek!r}, *sys.argv[1:]])\n")
    sahte.chmod(0o755)
    sonuc = kur(is_dizini, MOTOR_KUR_ISCI="2", PATH=f"{is_dizini}{os.pathsep}{os.environ['PATH']}")
    assert sonuc.returncode == 1, sonuc.stderr
    assert "çekim tablosu ya da girdiler render sırasında değişti; yeniden çalıştır" in sonuc.stderr
    assert not list((is_dizini / "ara/cekim").glob("*.mp4"))
    assert not (is_dizini / "cikti/x.mp4").exists()


def test_tek_isci_render_sirasinda_degisik_kaynagi_yazmaz(is_dizini):
    gercek = shutil.which("ffmpeg")
    sahte = is_dizini / "ffmpeg"
    sahte.write_text(f"#!{sys.executable}\n"
                     "import os, shutil, sys\nfrom pathlib import Path\n"
                     "iz = Path('kaynak_degisikligi')\n"
                     "if 'rawvideo' in sys.argv and '-' in sys.argv and sys.argv[-1].endswith('.mp4') and not iz.exists():\n"
                     "    shutil.copyfile('A.mp4', 'B.yeni')\n"
                     "    os.replace('B.yeni', 'B.mp4')\n"
                     "    iz.touch()\n"
                     f"os.execv({gercek!r}, [{gercek!r}, *sys.argv[1:]])\n")
    sahte.chmod(0o755)
    sonuc = kur(is_dizini, MOTOR_KUR_ISCI="1", PATH=f"{is_dizini}{os.pathsep}{os.environ['PATH']}")
    assert (is_dizini / "kaynak_degisikligi").exists(), sonuc.stderr
    assert sonuc.returncode == 1, sonuc.stderr
    assert "çekim tablosu ya da girdiler render sırasında değişti; yeniden çalıştır" in sonuc.stderr.splitlines()
    assert "çekim 1/4 hazır" in sonuc.stderr
    assert len(list((is_dizini / "ara/cekim").glob("*.mp4"))) == 1
    assert not (is_dizini / "cikti/x.mp4").exists()


@pytest.mark.parametrize("tur", [SystemExit, OSError])
def test_isci_baslatma_hatasi_kendi_iletisini_korur(kur_modul, monkeypatch, tur):
    def hazirla(*_args, **_kwargs):
        raise tur("işçi başlatılamadı\nayrıntı")

    monkeypatch.setattr(kur_modul.signal, "signal", lambda *_: None)
    monkeypatch.setattr(kur_modul, "hazirla", hazirla)
    kur_modul.isci_baslat(None, None, {}, {}, {})
    with pytest.raises(SystemExit) as hata:
        kur_modul.isci_parca_yaz(None, 1)
    assert hata.value.code == "işçi başlatılamadı ayrıntı"


def test_parca_anahtarinda_hesaplanan_baslik_vurgu_ve_oyun_sha(kur_modul, is_dizini, monkeypatch):
    a = SimpleNamespace(tablo=is_dizini / "cekimler.json", kare=None, bas=0, son=None, taslak=True, crf=17)

    def anahtar(baglam=None):
        baglam = baglam or kur_modul.hazirla(a)
        kimlikler = {}
        ortak = kur_modul.parca_ortagi(baglam, kimlikler)
        return kur_modul.parca_anahtari(ortak, baglam.cekimler[0], 0, 2, kimlikler)

    ilk = anahtar()
    with monkeypatch.context() as m:
        m.setattr(kur_modul.oyun, "ust_baslik", lambda *_: "OTHER TOPIC IN GTA 6?")
        assert anahtar() != ilk
    with monkeypatch.context() as m:
        m.setattr(kur_modul, "OYUN_SHA", "0" * 64)
        assert anahtar() != ilk
    baglam = kur_modul.hazirla(a)
    baglam.vurgu = "VI"
    assert anahtar(baglam) != ilk


def test_ayni_boyut_ve_mtime_ile_degisen_kaynak_yeniden_islenir(is_dizini):
    kaynak = is_dizini / "A.mp4"
    # MP4'ün sonuna eklenen işlenmeyen baytları değiştir. Video akışı bozulmasın.
    with kaynak.open("r+b") as akis:
        akis.seek(0, os.SEEK_END)
        akis.write(b"\0\0\0\x09freeA")
    # Değiştirilecek aynı boyutlu kaynağın kimliği önce kaydedilsin.
    kayitli = kur(is_dizini, "--taslak", MOTOR_KUR_ISCI="2")
    assert kayitli.returncode == 0, kayitli.stderr
    durum = kaynak.stat()
    assert (is_dizini / "ara/cekim/kimlik.json").is_file()
    with kaynak.open("r+b") as akis:
        akis.seek(-1, os.SEEK_END)
        akis.write(b"B")
    os.utime(kaynak, ns=(durum.st_atime_ns, durum.st_mtime_ns))
    assert (kaynak.stat().st_size, kaynak.stat().st_mtime_ns) == (durum.st_size, durum.st_mtime_ns)
    sonuc = kur(is_dizini, "--taslak", MOTOR_KUR_ISCI="2")
    assert sonuc.returncode == 0, sonuc.stderr
    assert sonuc.stderr.count("önbellekten") == 2
    assert "çekim 1/4 hazır" in sonuc.stderr and "çekim 3/4 hazır" in sonuc.stderr


def test_kaynak_kimligi_degismeyince_sha_yeniden_okunmaz(kur_modul, tmp_path, monkeypatch):
    video = tmp_path / "video.mp4"
    video.write_bytes(b"video")
    kayit = {}
    kimlik = kur_modul.dosya_kimligi(video, kayit)
    monkeypatch.setattr(kur_modul, "dosya_sha256", lambda _: pytest.fail("kaynak yeniden okundu"))
    assert kur_modul.dosya_kimligi(video, kayit) == kimlik


@pytest.mark.parametrize(("cekim_sayisi", "sinir"), [(4, 48), (20, 60)])
def test_onbellek_budama_tum_tabloyu_sayar_ve_yeni_dosyalari_korur(kur_modul, tmp_path, cekim_sayisi, sinir):
    simdi = time.time()
    for indis in range(62):
        dosya = tmp_path / f"{indis}.mp4"
        dosya.touch()
        eski = simdi - 700 + indis
        os.utime(dosya, (eski, eski))
    kullanilan = SimpleNamespace(dosya=tmp_path / "0.mp4")
    yeni = tmp_path / "yeni.mp4"
    yeni.touch()
    os.utime(yeni, (simdi - 540, simdi - 540))
    kur_modul.onbellek_buda(tmp_path, [kullanilan], cekim_sayisi)
    assert len(list(tmp_path.glob("*.mp4"))) == sinir
    assert yeni.exists() and kullanilan.dosya.exists() and not (tmp_path / "1.mp4").exists()

    # Eşik aşılmış olsa da yeni dosyalar budanmaz.
    for dosya in tmp_path.glob("*.mp4"):
        os.utime(dosya, (simdi, simdi))
    (tmp_path / "ek.mp4").touch()
    kur_modul.onbellek_buda(tmp_path, [kullanilan], cekim_sayisi)
    assert len(list(tmp_path.glob("*.mp4"))) == sinir + 1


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
@pytest.mark.parametrize("gruba", [False, True])
def test_sigterm_temiz(is_dizini, isci, gruba):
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
                          text=True, start_new_session=True) as surec:
        try:
            sinir = time.monotonic() + 30
            while not (hazir.exists() and hazir.read_text().count("\n") >= int(isci)):
                assert surec.poll() is None and time.monotonic() < sinir
                time.sleep(0.05)
            if gruba:
                for pid in map(int, hazir.read_text().split()):
                    assert os.getpgid(pid) == surec.pid
                os.killpg(surec.pid, signal.SIGTERM)
            else:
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


def test_yalniz_ses_goruntuyu_ve_sureyi_korur(is_dizini):
    dizin = is_dizini
    video = dizin / "cikti/x.mp4"
    tablo = json.loads((dizin / "cekimler.json").read_text())
    del tablo["ayar"]["konu"]
    tablo["ayar"].update(
        sure=2.99, genislik=320, yukseklik=480,
        muzik={"dosya": "muzik.wav", "db": -10},
    )
    tablo["cekimler"][-1]["son"] = 2.99
    (dizin / "cekimler.json").write_text(json.dumps(tablo))
    ff("-f", "lavfi", "-i", "sine=f=440:r=48000:d=3", str(dizin / "muzik.wav"))
    sonuc = kur(dizin)
    assert sonuc.returncode == 0, sonuc.stderr

    def md5(akis, *secenekler):
        return subprocess.check_output([
            "ffmpeg", "-nostdin", "-v", "error", "-i", str(video), "-map", akis,
            *secenekler, "-f", "md5", "-",
        ])

    def sure():
        return float(subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(video),
        ]))

    once = (md5("0:v"), md5("0:v", "-c:v", "copy"), md5("0:a"), sure())
    for harf in "AB":
        (dizin / f"{harf}.mp4").unlink()
    shutil.rmtree(dizin / "ara")
    ff("-f", "lavfi", "-i", "sine=f=660:r=48000:d=3", str(dizin / "muzik.wav"))
    sonuc = kur(dizin, "--yalniz-ses")
    assert sonuc.returncode == 0, sonuc.stderr
    assert md5("0:v") == once[0]
    assert md5("0:v", "-c:v", "copy") == once[1]
    assert md5("0:a") != once[2]
    assert sure() == pytest.approx(once[3], abs=0.001)
    assert not (dizin / "ara/cekim").exists()

    yeni_video = video.read_bytes()
    tablo["ayar"]["muzik"]["ofset"] = 600
    (dizin / "cekimler.json").write_text(json.dumps(tablo))
    sonuc = kur(dizin, "--yalniz-ses")
    assert sonuc.returncode == 1
    assert "müzik ofsetinde ses yok" in sonuc.stderr
    assert video.read_bytes() == yeni_video


def test_yalniz_ses_video_yoksa_tek_satir(is_dizini):
    sonuc = kur(is_dizini, "--yalniz-ses")
    assert sonuc.returncode == 1
    assert len(sonuc.stderr.splitlines()) == 1
    assert "cikti/x.mp4" in sonuc.stderr
    assert sonuc.stdout == ""


def test_canli_bayraklar_son_kare_ve_ilerleme_islenmis_videoyu_degistirmez(is_dizini):
    from PIL import Image

    jpeg = is_dizini / "ara/cekim/son-kare.jpg"
    yalın = kur(is_dizini, "--taslak")
    assert yalın.returncode == 0, yalın.stderr
    assert "ILERLEME " not in yalın.stderr
    assert not jpeg.exists()
    kareler = kare_ozetleri(is_dizini / "cikti/x-taslak.mp4")

    sonuc = kur(is_dizini, "--taslak", "--son-kare", str(jpeg), "--ilerleme", MOTOR_KUR_ONBELLEK="0")
    assert sonuc.returncode == 0, sonuc.stderr
    with Image.open(jpeg) as im:
        assert im.format == "JPEG"
        assert im.size == (540, 960)
        im.load()
    assert list(jpeg.parent.glob("*.jpg*")) == [jpeg]
    yuzdeler = [float(x) for x in re.findall(r"^ILERLEME ([\d.]+)$", sonuc.stderr, re.M)]
    assert yuzdeler == sorted(yuzdeler)
    assert yuzdeler[-1] == 100
    assert kare_ozetleri(is_dizini / "cikti/x-taslak.mp4") == kareler

    jpeg.unlink()
    onbellek = kur(is_dizini, "--taslak", MOTOR_KUR_CANLI_DIZIN=str(is_dizini))
    assert onbellek.returncode == 0, onbellek.stderr
    assert onbellek.stderr.count("önbellekten") == 4
    assert "SON_KARE" in onbellek.stderr and "ILERLEME 100" in onbellek.stderr
    assert jpeg.is_file()


def test_son_kare_okura_atomik_degisir_ve_iki_saniye_siniri_var(kur_modul, tmp_path, monkeypatch):
    import numpy as np

    hedef = tmp_path / "son-kare.jpg"
    hedef.write_bytes(b"eski")
    img = np.zeros((32, 18, 3), dtype=np.uint8)
    degistir = os.replace
    degisimler = []

    def izle(gecici, kalici):
        assert kalici == hedef
        assert hedef.read_bytes() == b"eski"
        assert gecici.parent == hedef.parent
        assert gecici.suffix == ".tmp"
        assert gecici.read_bytes().startswith(b"\xff\xd8")
        degisimler.append(gecici)
        degistir(gecici, kalici)

    monkeypatch.setattr(kur_modul.os, "replace", izle)
    assert 0 < kur_modul.son_kare_yaz(hedef, lambda: img) <= 2
    assert not degisimler
    os.utime(hedef, (1, 1))
    kur_modul.son_kare_yaz(hedef, lambda: img)
    assert len(degisimler) == 1
    assert hedef.read_bytes().startswith(b"\xff\xd8")
    assert list(tmp_path.iterdir()) == [hedef]


def test_son_kare_dizini_acilamazsa_render_devam_eder(is_dizini):
    engel = is_dizini / "engel"
    engel.write_text("dosya")
    sonuc = kur(is_dizini, "--taslak", "--son-kare", str(engel / "son-kare.jpg"), "--ilerleme")
    assert sonuc.returncode == 0, sonuc.stderr
    assert "ILERLEME 100" in sonuc.stderr
    assert "SON_KARE" not in sonuc.stderr


def test_is_renderi_kanca_tablolari_bitince_100_olur(is_dizini):
    import shutil

    kanca = is_dizini / "kanca" / "1"
    shutil.copytree(is_dizini, kanca, ignore=shutil.ignore_patterns("kanca"))
    ortam = {"MOTOR_KUR_CANLI_DIZIN": str(is_dizini)}
    ana = kur(is_dizini, **ortam)
    ek = kur(kanca, **ortam)
    assert ana.returncode == ek.returncode == 0, (ana.stderr, ek.stderr)
    ana_yuzdeler = [float(x) for x in re.findall(r"^ILERLEME ([\d.]+)$", ana.stderr, re.M)]
    ek_yuzdeler = [float(x) for x in re.findall(r"^ILERLEME ([\d.]+)$", ek.stderr, re.M)]
    assert ana_yuzdeler and max(ana_yuzdeler) == 90
    assert ek_yuzdeler == sorted(ek_yuzdeler)
    assert 90 < ek_yuzdeler[0] < 100
    assert ek_yuzdeler[-1] == 100 and ek_yuzdeler.count(100) == 1
