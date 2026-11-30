import argparse
import json
import os
import re
import signal
import subprocess
import sys
import tempfile
from concurrent.futures import Future
from pathlib import Path

import pytest

import kare_sayfasi
import topla


UYARI = "UYARI: donanım çözücü başarısız, yazılıma düşüldü"


def donanim_var_mi(komut, etkin):
    if etkin:
        giris = komut.index("-i")
        assert komut[giris - 2:giris] == ["-hwaccel", "videotoolbox"]
    else:
        assert "-hwaccel" not in komut
    assert "-hwaccel_output_format" not in komut


def ayar_yaz(tmp_path, monkeypatch, etkin):
    (tmp_path / "ayar.json").write_text(json.dumps({"topla": {"donanim_cozucu": etkin}}))
    monkeypatch.setattr(topla, "MOTOR", tmp_path)


def sahne_hazirla(tmp_path, video, onbellek):
    kare = Future()
    kare.set_result(True)
    topla.sahne_hazirla(tmp_path, video.stem, video, onbellek, None, kare, False)
    return tmp_path / f"{video.stem}_sahne.txt"


@pytest.mark.parametrize("platform,ayar,kip,beklenen", [
    ("darwin", {"donanim_cozucu": "sessiz"}, "sessiz", True),
    ("darwin", {"donanim_cozucu": "sessiz"}, "normal", False),
    ("darwin", {"donanim_cozucu": "sessiz"}, None, False),
    ("darwin", {"donanim_cozucu": True}, None, True),
    ("darwin", {"donanim_cozucu": False}, "sessiz", False),
    ("darwin", {}, "sessiz", True),
    ("darwin", {}, None, False),
    ("darwin", {"donanim_cozucu": "bilinmiyor"}, "sessiz", True),
    ("darwin", {"donanim_cozucu": 1}, "normal", False),
    ("linux", {"donanim_cozucu": True}, "sessiz", False),
    ("linux", {"donanim_cozucu": "sessiz"}, "sessiz", False),
])
def test_donanim_cozucu_kipi(tmp_path, monkeypatch, platform, ayar, kip, beklenen):
    (tmp_path / "ayar.json").write_text(json.dumps({"topla": ayar}))
    monkeypatch.setattr(topla, "MOTOR", tmp_path)
    monkeypatch.setattr(sys, "platform", platform)
    if kip is None:
        monkeypatch.delenv("SHORTS_ONCELIK", raising=False)
    else:
        monkeypatch.setenv("SHORTS_ONCELIK", kip)
    assert topla.donanim_cozucu() is beklenen


@pytest.mark.parametrize("platform,etkin,beklenen", [("darwin", True, True), ("darwin", False, False),
                                                     ("linux", True, False)])
def test_topla_ayar_ve_argv(tmp_path, monkeypatch, capsys, platform, etkin, beklenen):
    ayar_yaz(tmp_path, monkeypatch, etkin)
    monkeypatch.setenv("MOTOR_ONBELLEK", "0")
    komutlar = []

    def alt_surec(komut, **secenekler):
        komutlar.append(komut)
        if komut[0] != "ffmpeg":
            Path(komut[komut.index("--cikti") + 1].replace("%02d", "01")).touch()
            stderr = f"{UYARI} ({Path(komut[0]).stem})\n" if "--donanim" in komut else ""
            return subprocess.CompletedProcess(komut, 0, "", stderr)
        return subprocess.CompletedProcess(komut, 0, "", "pts_time:1.25")

    monkeypatch.setattr(topla, "alt_surec", alt_surec)
    monkeypatch.setattr(sys, "platform", platform)
    onbellek = topla.Onbellek(True)
    video = tmp_path / "ornek.mp4"
    assert topla.kare_hazirla(tmp_path, video.stem, video, onbellek, None)
    assert sahne_hazirla(tmp_path, video, onbellek).read_text() == "1.25\n"
    topla.analiz_hazirla(tmp_path, video.stem, video, onbellek, None)
    sayfa, sahne, analiz = komutlar
    assert Path(sayfa[0]).name == "kare_sayfasi.py"
    assert Path(analiz[0]).name == "kare_analiz.py"
    assert ("--donanim" in sayfa) is beklenen
    assert ("--donanim" in analiz) is beklenen
    donanim_var_mi(sahne, beklenen)
    assert sahne[sahne.index("-i") + 2:] == list(topla.SAHNE_ARG)
    uyari_satirlari = [satir for satir in capsys.readouterr().err.splitlines() if satir.startswith(UYARI)]
    assert uyari_satirlari == ([f"{UYARI} (kare_sayfasi)", f"{UYARI} (kare_analiz)"] if beklenen else [])


def test_cozucu_secimi_onbellek_surumu_degil(tmp_path, monkeypatch):
    monkeypatch.setenv("MOTOR_ONBELLEK", str(tmp_path))
    ayar_yaz(tmp_path, monkeypatch, False)
    yazilim = topla.Onbellek(True).surumler
    ayar_yaz(tmp_path, monkeypatch, True)
    assert {"kare", "sahne.txt", "analiz"} <= yazilim.keys()
    assert topla.Onbellek(True).surumler == yazilim


@pytest.fixture
def sahte_ffmpeg(tmp_path, monkeypatch):
    ffmpeg = tmp_path / "ffmpeg"
    ffmpeg.write_text(f"#!{sys.executable}\n" + """
import json
import os
import signal
import sys
from pathlib import Path

args = sys.argv[1:]
with Path(os.environ['TEST_FFMPEG_ARGV']).open('a') as log:
    print(json.dumps(args), file=log)
donanim = '-hwaccel' in args
kod = int(os.environ.get('TEST_FFMPEG_KOD', '0')) if donanim else 0
if '-q:v' in args:
    hedef = args[-1]
    Path(hedef.replace('%05d', '00001')).touch()
    if kod and '%05d' in hedef:
        Path(hedef.replace('%05d', '00002')).touch()
    print('Parsed_showinfo pts_time:1.25', file=sys.stderr)
elif 'rawvideo' in args:
    sys.stdout.buffer.write(b'\\0' * (1 if kod else 320 * 180 * 4))
    sys.stdout.buffer.flush()
else:
    print('pts_time:1.25', file=sys.stderr)
if kod < 0:
    os.kill(os.getpid(), signal.SIGTERM)
sys.exit(kod)
""")
    ffmpeg.chmod(0o755)
    log = tmp_path / "ffmpeg.jsonl"
    monkeypatch.setenv("TEST_FFMPEG_ARGV", str(log))
    monkeypatch.setenv("PATH", str(tmp_path) + os.pathsep + os.environ["PATH"])
    return log


def sayfa_kareleri(video, tmp_path, etkin):
    secenek = argparse.Namespace(video=str(video), aralik=0.5, zamanlar=None, donanim=etkin)
    return kare_sayfasi.kareleri_cikar(secenek, 160, 90, tmp_path)


def analiz_et(video, _tmp_path, etkin):
    import kare_analiz

    return kare_analiz.analiz(video, donanim=etkin)


@pytest.mark.parametrize("arac,platform,etkin,kod,sirasi", [
    (arac, "darwin", True, kod, [True, False] if kod == 1 else [True])
    for arac in ("kare_sayfasi", "kare_analiz", "topla")
    for kod in (0, 1, -signal.SIGTERM, 128 + signal.SIGTERM, 255)
] + [
    (arac, platform, etkin, 0, [False])
    for arac in ("kare_sayfasi", "kare_analiz")
    for platform, etkin in (("darwin", False), ("linux", True))
])
def test_ffmpeg_argv_ve_dusme(tmp_path, monkeypatch, capsys, sahte_ffmpeg, arac, platform, etkin, kod, sirasi):
    video = tmp_path / "ornek.mp4"
    if arac == "kare_analiz":
        import kare_analiz

        monkeypatch.setattr(kare_analiz, "kaynak_bilgisi", lambda video: (320, 180, 2, ""))
    monkeypatch.setenv("TEST_FFMPEG_KOD", str(kod))
    monkeypatch.setenv("MOTOR_ONBELLEK", "0")
    ayar_yaz(tmp_path, monkeypatch, etkin)
    monkeypatch.setattr(sys, "platform", platform)
    if arac == "topla":
        calistir = lambda: sahne_hazirla(tmp_path, video, topla.Onbellek(True)).read_text()
    else:
        islem = sayfa_kareleri if arac == "kare_sayfasi" else analiz_et
        calistir = lambda: islem(video, tmp_path, etkin)
    if kod not in (0, 1):
        with pytest.raises(SystemExit):
            calistir()
    else:
        sonuc = calistir()
        if arac == "kare_sayfasi":
            assert [zaman for zaman, _ in sonuc] == [1.25]
        elif arac == "topla":
            assert sonuc == "1.25\n"
        else:
            assert sonuc["ornek_hz"] == 2
    komutlar = [json.loads(satir) for satir in sahte_ffmpeg.read_text().splitlines()]
    assert len(komutlar) == len(sirasi)
    for komut, donanim in zip(komutlar, sirasi):
        donanim_var_mi(komut, donanim)
    if kod == 1:
        donanimli, yazilim = komutlar
        konum = donanimli.index("-hwaccel")
        assert donanimli[:konum] + donanimli[konum + 2:] == yazilim
    uyari_satirlari = [satir for satir in capsys.readouterr().err.splitlines() if satir.startswith(UYARI)]
    assert uyari_satirlari == ([f"{UYARI} ({arac})"] if kod == 1 else [])


def test_topla_iptali_yazilima_dusmez(tmp_path, monkeypatch, capsys):
    komutlar = []
    monkeypatch.setattr(topla, "_sinyal", None)

    def alt_surec(komut, **secenekler):
        komutlar.append(komut)
        topla.durdur(signal.SIGTERM)
        return subprocess.CompletedProcess(komut, 1, "", "")

    monkeypatch.setattr(topla, "alt_surec", alt_surec)
    with pytest.raises(SystemExit, match="143"):
        topla.sahne_tara(tmp_path / "ornek.mp4", True)
    assert len(komutlar) == 1
    donanim_var_mi(komutlar[0], True)
    assert UYARI not in capsys.readouterr().err


def test_videotoolbox_cikti_esdegerligi(tmp_path, monkeypatch, capsys):
    if sys.platform != "darwin":
        pytest.skip("VideoToolbox yalnız macOS'ta")
    video = tmp_path / "ornek.mp4"
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x180:r=12:d=5",
                    "-vf", "negate=enable='gte(t,2)'", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(video)],
                   check=True, timeout=30)
    sonda = subprocess.run(["ffmpeg", "-nostdin", "-v", "debug", "-hwaccel", "videotoolbox", "-i", str(video),
                            "-frames:v", "1", "-an", "-f", "null", "-"],
                           capture_output=True, text=True, timeout=30)
    if sonda.returncode or not re.search(r"Format videotoolbox_vld chosen", sonda.stderr):
        pytest.skip("VideoToolbox bu ortamda H.264 çözümü yapamıyor: " + " | ".join(sonda.stderr.splitlines()[-4:]))

    import kare_analiz

    monkeypatch.setenv("MOTOR_ONBELLEK", "0")
    sahneler, damgalar, olcumler = [], [], []
    for etkin in (False, True):
        dizin = tmp_path / str(etkin)
        dizin.mkdir()
        ayar_yaz(tmp_path, monkeypatch, etkin)
        sahneler.append(sahne_hazirla(dizin, video, topla.Onbellek(True)).read_text().split())
        damgalar.append([zaman for zaman, _ in sayfa_kareleri(video, dizin, etkin)])
        with tempfile.TemporaryFile() as pencereler:
            olcumler.append(kare_analiz.olc(video, (180, 320), pencereler, "", donanim=etkin))
    assert UYARI not in capsys.readouterr().err
    assert sahneler[0] and sahneler[0] == sahneler[1]
    assert len(damgalar[0]) == 10 and damgalar[0] == damgalar[1]
    for yazilim, donanim in zip(olcumler[0][:4], olcumler[1][:4]):
        assert donanim == pytest.approx(yazilim, rel=0.01)
    assert olcumler[0][4] == olcumler[1][4]
