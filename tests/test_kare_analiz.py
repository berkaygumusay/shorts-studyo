"""Kare analizi icin yerel, sentetik lavfi videolari."""
import json
import os
import subprocess
from pathlib import Path

import pytest

BETIK = Path(__file__).resolve().parents[1] / "bin" / "kare_analiz.py"


def ff(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", *args], check=True)


def video_yaz(tmp_path, *args):
    video = tmp_path / "ornek.mkv"
    ff(*args, "-c:v", "ffv1", str(video))
    return video


def analiz_komutu(video, cikti):
    env = {**os.environ, "UV_OFFLINE": "1", "UV_PYTHON_DOWNLOADS": "never"}
    return subprocess.run(["uv", "run", "--quiet", "--script", str(BETIK), str(video), "--cikti", str(cikti)],
                          capture_output=True, text=True, errors="replace", timeout=120, env=env)


def analiz_et(video):
    cikti = video.with_suffix(".json")
    sonuc = analiz_komutu(video, cikti)
    assert sonuc.returncode == 0, sonuc.stderr
    return json.loads(cikti.read_text())


def test_siyah_baslangic_donuk_sayilmaz(tmp_path):
    video = video_yaz(tmp_path,
                      "-f", "lavfi", "-i", "color=black:s=320x180:r=12:d=3",
                      "-f", "lavfi", "-i", "testsrc2=s=320x180:r=12:d=3",
                      "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0")
    veri = analiz_et(video)
    assert (veri["surum"], veri["ornek_hz"]) == (1, 2)
    assert veri["kaynak"] == {"w": 320, "h": 180, "sure": 6}
    assert [aralik for aralik in veri["kotu"] if aralik["tur"] == "siyah"] == [
        {"tur": "siyah", "bas": 0, "son": pytest.approx(3, abs=0.25)}]
    assert all(aralik["bas"] >= 3 for aralik in veri["kotu"] if aralik["tur"] == "donuk")
    assert all(aralik["bas"] >= 3 for aralik in veri["kotu"] if aralik["tur"] == "bulanik")
    assert veri["katman"] == []


def test_tek_kare_donuk(tmp_path):
    kare = tmp_path / "tek.bmp"
    ff("-f", "lavfi", "-i", "testsrc2=s=320x180", "-frames:v", "1", str(kare))
    video = video_yaz(tmp_path, "-loop", "1", "-framerate", "12", "-i", str(kare), "-t", "4")
    veri = analiz_et(video)
    assert any(aralik["tur"] == "donuk" and aralik["bas"] <= 0.5 and aralik["son"] == 4
               for aralik in veri["kotu"])
    assert veri["kadraj"] == [{"bas": 0, "son": 4, "x": 0.5, "y": 0.5}]


def test_cogunlukla_duragan_ozne_katman_olmaz(tmp_path):
    video = video_yaz(tmp_path, "-f", "lavfi", "-i", "color=gray:s=320x180:r=12:d=11",
                      "-vf", "drawbox=x=95:y=40:w=130:h=100:c=white:t=6,"
                      "drawbox=x=20:y=20:w=22:h=22:c=black:t=4")
    veri = analiz_et(video)
    assert any(aralik["tur"] == "donuk" for aralik in veri["kotu"])
    assert veri["katman"] == []


def test_letterbox_yavas_hareketi_donuk_gostermez(tmp_path):
    video = video_yaz(tmp_path, "-f", "lavfi", "-i", "color=gray:s=320x152:r=2:d=4",
                      "-vf", "geq=lum='if(lt(X,80+2*N),70,195)':cb=128:cr=128,pad=320:200:0:24:black")
    assert all(aralik["tur"] != "donuk" for aralik in analiz_et(video)["kotu"])


def test_yumusayan_bolum_bulanik(tmp_path):
    video = video_yaz(tmp_path, "-f", "lavfi", "-i", "testsrc2=s=320x180:r=12:d=6",
                      "-vf", "boxblur=20:enable='gte(t,3)'")
    kotu = analiz_et(video)["kotu"]
    assert [aralik for aralik in kotu if aralik["tur"] == "bulanik"] == [
        {"tur": "bulanik", "bas": pytest.approx(3, abs=0.25), "son": 6}]


def kesisim_orani(a, b):
    kesisim = (max(0, min(a["x1"], b["x1"]) - max(a["x0"], b["x0"]))
               * max(0, min(a["y1"], b["y1"]) - max(a["y0"], b["y0"])))
    birlesim = sum((k["x1"] - k["x0"]) * (k["y1"] - k["y0"]) for k in (a, b)) - kesisim
    return kesisim / birlesim


def test_sabit_logo_kaynak_koordinatlarinda_bulunur(tmp_path):
    video = video_yaz(tmp_path, "-f", "lavfi", "-i", "testsrc2=s=640x360:r=12:d=11",
                      "-vf", "drawbox=x=436:y=20:w=144:h=108:c=black:t=fill,"
                      "drawbox=x=452:y=36:w=110:h=74:c=white:t=6,"
                      "drawbox=x=486:y=36:w=6:h=74:c=white:t=fill,"
                      "drawbox=x=522:y=36:w=6:h=74:c=white:t=fill,"
                      "drawbox=x=452:y=70:w=110:h=6:c=white:t=fill")
    veri = analiz_et(video)
    hedef = {"x0": 452, "y0": 36, "x1": 562, "y1": 110}
    assert len(veri["katman"]) <= 8
    assert any(kesisim_orani(kutu, hedef) >= 0.5 for kutu in veri["katman"])


def test_hareketli_videodaki_buyuk_sabit_kutu_atilir(tmp_path):
    video = video_yaz(tmp_path, "-f", "lavfi", "-i", "color=gray:s=320x180:r=2:d=11",
                      "-vf", "geq=lum='if(mod(N,2),100,140)':cb=128:cr=128,"
                      "drawbox=x=95:y=40:w=130:h=100:c=black:t=fill,"
                      "drawbox=x=101:y=46:w=118:h=88:c=white:t=6,"
                      "drawbox=x=8:y=8:w=28:h=26:c=black:t=fill,"
                      "drawbox=x=12:y=12:w=20:h=18:c=white:t=3")
    kutular = analiz_et(video)["katman"]
    assert any(kesisim_orani(kutu, {"x0": 12, "y0": 12, "x1": 32, "y1": 30}) >= 0.5 for kutu in kutular)
    assert all((kutu["x1"] - kutu["x0"]) * (kutu["y1"] - kutu["y0"]) <= 0.05 * 320 * 180 for kutu in kutular)


def test_sagdaki_hareket_kadraji_saga_ceker(tmp_path):
    video = video_yaz(tmp_path, "-f", "lavfi", "-i", "color=gray:s=320x180:r=12:d=6",
                      "-f", "lavfi", "-i", "color=white:s=32x32:r=12:d=6",
                      "-filter_complex", "[0:v][1:v]overlay=x='192+8*t':y=72:shortest=1")
    kadraj = analiz_et(video)["kadraj"]
    assert [(p["bas"], p["son"]) for p in kadraj] == [(0, 4), (4, 6)]
    assert kadraj[0]["x"] > 0.55


def test_dondurulmus_video_gorunen_boyutlari_kullanir(tmp_path):
    ham, video = tmp_path / "ham.mp4", tmp_path / "donuk.mp4"
    ff("-f", "lavfi", "-i", "color=black:s=320x180:r=12:d=2", "-c:v", "libx264", str(ham))
    ff("-display_rotation", "90", "-i", str(ham), "-c", "copy", str(video))
    veri = analiz_et(video)
    assert veri["kaynak"] == {"w": 180, "h": 320, "sure": 2}
    assert {"tur": "siyah", "bas": 0, "son": 2} in veri["kotu"]


def test_bozuk_video_tek_satir_hata_verir(tmp_path):
    video, cikti = tmp_path / "bozuk.mp4", tmp_path / "sonuc.json"
    video.write_bytes(b"video degil")
    cikti.write_text("ESKI")
    sonuc = analiz_komutu(video, cikti)
    assert sonuc.returncode == 1 and "Traceback" not in sonuc.stderr
    assert len(sonuc.stderr.strip().splitlines()) == 1
    assert cikti.read_text() == "ESKI"
