"""montaj/kur.py sağlamlık: kaynak denetimi, kodlayıcı hataları, kare yok, -t giriş seçeneği, başlık taşması."""
import importlib.util
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest

from test_kontrol_oyun import KUR, calis, ff, is_kur

KOK = Path(__file__).resolve().parent.parent


def kur_yukle():
    spec = importlib.util.spec_from_file_location("kur_saglam", KOK / "montaj" / "kur.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


kur = kur_yukle()


def artik(d):
    return sorted(str(p.relative_to(d)) for p in d.rglob("*") if ".yarim" in p.name or p.name.endswith(".tmp"))


# ---------------------------------------------------------------- 3a kaynak denetimi
def test_kirik_bag_acik_hata(tmp_path):
    is_kur(tmp_path, None, sade=True)
    (tmp_path / "kaynak" / "A.mp4").unlink()
    (tmp_path / "kaynak" / "A.mp4").symlink_to("ham/yok.mp4")
    r = calis(KUR, "cekimler.json", cwd=tmp_path)
    assert r.returncode == 1 and "Traceback" not in r.stderr
    assert "kaynak A okunamıyor: kaynak/A.mp4 -> ham/yok.mp4 (bağ kırık)" in r.stderr
    assert not (tmp_path / "cikti" / "x.mp4").exists()


def test_eksik_dosya_ve_bozuk_dosya(tmp_path):
    is_kur(tmp_path, None, sade=True)
    (tmp_path / "kaynak" / "A.mp4").unlink()
    (tmp_path / "kaynak" / "B.mp4").write_bytes(b"video degil")
    r = calis(KUR, "cekimler.json", "--bas", "0", "--son", "2.0", cwd=tmp_path)   # çekim 1 (A) ve 2 (B)
    assert r.returncode == 1 and "Traceback" not in r.stderr
    assert "kaynak A okunamıyor: kaynak/A.mp4 (dosya yok)" in r.stderr
    assert "kaynak B okunamıyor: kaynak/B.mp4" in r.stderr and "ffprobe" in r.stderr   # ikisi de bir arada


def test_yol_yedegi_betige_dusunce_yaniltmaz(tmp_path):
    m = kur_yukle()
    m.KOK = tmp_path
    (tmp_path / "kaynak").mkdir()
    (tmp_path / "kaynak" / "A.mp4").symlink_to("ham/yok.mp4")
    assert m.yol("kaynak/A.mp4") == tmp_path / "kaynak" / "A.mp4"       # kırık bağ: BETIK'e düşmez
    assert m.yol("kaynak/Z.mp4") == tmp_path / "kaynak" / "Z.mp4"       # hiçbir yerde yok: yine KOK
    assert m.yol("font/Montserrat.ttf") == m.BETIK / "font" / "Montserrat.ttf"   # gerçek yedek korunur


def test_kesitokur_boyut_aciklayici(tmp_path):
    (tmp_path / "x.mp4").write_bytes(b"bozuk")
    with pytest.raises(SystemExit) as e:
        kur.KesitOkur(tmp_path / "x.mp4", 0, 1, 1.0, 30)
    assert "x.mp4" in str(e.value.code) and "ffprobe" in str(e.value.code)


# ---------------------------------------------------------------- 3b kodlayıcı
SAHTE_FFMPEG = """#!/bin/sh
case "$*" in *rawvideo*"-i -"*) read x; echo 'encoder patladi: codec yok' >&2; exit 1;; esac
exec "$GERCEK_FFMPEG" "$@"
"""


def sahte_ortam(tmp_path, betik=SAHTE_FFMPEG):
    sahte = tmp_path / "_sahte"
    sahte.mkdir()
    (sahte / "ffmpeg").write_text(betik)
    (sahte / "ffmpeg").chmod(0o755)
    return {**os.environ, "PATH": f"{sahte}:{os.environ['PATH']}", "GERCEK_FFMPEG": shutil.which("ffmpeg")}


def test_teslim_render_veryfast_ve_crf17_kullanir(tmp_path):
    is_kur(tmp_path, None, sade=True)
    betik = """#!/bin/sh
case "$*" in *rawvideo*"-i -"*) printf '%s\\n' "$@" > "kodlayici-$$.argv";; esac
exec "$GERCEK_FFMPEG" "$@"
"""
    r = subprocess.run([sys.executable, str(KUR), "cekimler.json"], cwd=tmp_path, capture_output=True, text=True,
                       env=sahte_ortam(tmp_path, betik))
    assert r.returncode == 0, r.stderr
    kayitlar = list(tmp_path.glob("kodlayici-*.argv"))
    assert kayitlar
    for kayit in kayitlar:
        argv = kayit.read_text().splitlines()
        assert argv[argv.index("-c:v") + 1] == "libx264"
        assert argv[argv.index("-preset") + 1] == "veryfast"
        assert argv[argv.index("-crf") + 1] == "17"


def test_kodlayici_hatasi_anlasilir_eski_cikti_korunur(tmp_path):
    is_kur(tmp_path, None, sade=True)
    (tmp_path / "cikti" / "x.mp4").write_bytes(b"ESKI")
    r = subprocess.run([sys.executable, str(KUR), "cekimler.json"], cwd=tmp_path, capture_output=True, text=True,
                       env=sahte_ortam(tmp_path))
    assert r.returncode != 0 and "Traceback" not in r.stderr and "BrokenPipe" not in r.stderr
    assert "kodlayıcı" in r.stderr and "encoder patladi" in r.stderr
    assert (tmp_path / "cikti" / "x.mp4").read_bytes() == b"ESKI" and artik(tmp_path) == []


def test_basarili_render_artik_birakmaz_ve_gurultusuzdur(tmp_path):
    is_kur(tmp_path, None, sade=True)
    r = calis(KUR, "cekimler.json", cwd=tmp_path)
    assert r.returncode == 0, r.stderr[-1500:]
    assert "Broken pipe" not in r.stderr and artik(tmp_path) == []
    assert sorted(p.name for p in (tmp_path / "cikti").iterdir()) == ["x.mp4"]
    ara = tmp_path / "ara"
    assert sorted(p.name for p in ara.iterdir()) == ["cekim", "miks_0-6.wav"]
    assert (ara / "miks_0-6.wav").is_file()
    cekim = ara / "cekim"
    kimlik = cekim / "kimlik.json"
    parcalar = [p for p in cekim.iterdir() if p != kimlik]
    assert parcalar and all(p.is_file() and p.suffix == ".mp4" and ".yarim" not in p.name for p in parcalar)
    if kimlik.exists() or kimlik.is_symlink():
        assert isinstance(json.loads(kimlik.read_text(encoding="utf-8")), dict)


def test_miks_ffmpeg_hatasi_anlasilir(tmp_path):
    T = {"ayar": {"anlatim": str(tmp_path / "yok.wav")}}
    with pytest.raises(SystemExit) as e:
        kur.miks(T, [], 0.0, 1.0, tmp_path / "m.wav")
    assert "yok.wav" in str(e.value.code)


def test_miks_wav_hatasinda_yarim_dosya_kalmaz(tmp_path, monkeypatch):
    ff("-f", "lavfi", "-i", "sine=f=300:r=48000:d=1", "-ac", "1", str(tmp_path / "n.wav"))
    (tmp_path / "m.wav").write_bytes(b"ESKI")
    gercek = subprocess.run

    def run(cmd, *a, **k):
        if cmd[0] == "ffmpeg" and "pcm_s24le" in cmd:
            return subprocess.CompletedProcess(cmd, 1, b"", b"wav yazilamadi")
        return gercek(cmd, *a, **k)
    monkeypatch.setattr(kur.subprocess, "run", run)
    with pytest.raises(SystemExit) as e:
        kur.miks({"ayar": {"anlatim": str(tmp_path / "n.wav")}}, [], 0.0, 1.0, tmp_path / "m.wav")
    assert "wav yazilamadi" in str(e.value.code)
    assert (tmp_path / "m.wav").read_bytes() == b"ESKI" and artik(tmp_path) == []


# ---------------------------------------------------------------- 3c kare yok
def test_kaynak_sonunu_asan_kt_kare_yok_hatasi(tmp_path):
    is_kur(tmp_path, None, sade=True)
    t = json.loads((tmp_path / "cekimler.json").read_text())
    t["cekimler"][1]["kt"] = 500.0
    (tmp_path / "cekimler.json").write_text(json.dumps(t))
    r = calis(KUR, "cekimler.json", cwd=tmp_path)
    assert r.returncode != 0 and "Traceback" not in r.stderr
    assert "çekim 2: kaynak B t=500.00 sn'de kare yok" in r.stderr
    assert not (tmp_path / "cikti" / "x.mp4").exists() and artik(tmp_path) == []
    r = calis(KUR, "cekimler.json", "--kare", "2.0", cwd=tmp_path)          # --kare kipinde de
    assert r.returncode != 0 and "çekim 2: kaynak B t=500.50 sn'de kare yok" in r.stderr   # t=2.0 çekimin 0,5. sn'si


def test_kesitokur_kapatinca_zombi_ve_gurultu_yok(tmp_path, capfd):
    ff("-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=10", "-pix_fmt", "yuv420p", str(tmp_path / "v.mp4"))
    o = kur.KesitOkur(tmp_path / "v.mp4", 0, 5, 1.0, 30)
    assert o.kare() is not None
    o.kapat()
    assert o.p.poll() is not None                      # wait edildi: zombi yok
    assert "Broken pipe" not in capfd.readouterr().err


# ---------------------------------------------------------------- 3d -t giriş seçeneği
@pytest.fixture(scope="module")
def zaman_kaynagi(tmp_path_factory):
    v = tmp_path_factory.mktemp("zk") / "z.mp4"
    ff("-f", "lavfi", "-i", "color=c=black:s=64x64:r=25:d=20,geq=lum='min(250,10*T)':cb=128:cr=128",
       "-pix_fmt", "yuv420p", "-g", "25", str(v))
    return v


def eski_kareler(dosya, kt, sure, hiz, fps, n):
    """Eski komut (-t ÇIKIŞ seçeneği) ile ilk n kare."""
    vf = f"setpts=PTS/{hiz:.5f},fps={fps}" if abs(hiz - 1) > 1e-3 else f"fps={fps}"
    r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-ss", f"{kt:.3f}", "-i", str(dosya),
                        "-t", f"{sure * hiz + 0.5:.3f}", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
                       capture_output=True)
    x = np.frombuffer(r.stdout, np.uint8).reshape(-1, 64, 64, 3)
    return x[:n]


def yeni_kareler(dosya, kt, sure, hiz, fps, n):
    o = kur.KesitOkur(dosya, kt, sure, hiz, fps)
    out = []
    for _ in range(n):
        o.son = None
        k = o.kare()
        out.append(None if k is None else k.copy())
    o.kapat()
    return out


@pytest.mark.parametrize("hiz", [1.0, 1.5, 2.0])
def test_hiz_1_ve_ustunde_kare_dizisi_degismez(zaman_kaynagi, hiz):
    sure, fps = 3.0, 30
    n = int(sure * fps)
    eski, yeni = eski_kareler(zaman_kaynagi, 2.0, sure, hiz, fps, n), yeni_kareler(zaman_kaynagi, 2.0, sure, hiz, fps, n)
    assert len(eski) == n and all(y is not None for y in yeni)
    assert all(np.array_equal(a, b) for a, b in zip(eski, yeni))


def test_hiz_dusukse_cekimin_sonu_donmaz(zaman_kaynagi):
    sure, fps, hiz = 3.0, 30, 0.5
    n = int(sure * fps)
    yeni = yeni_kareler(zaman_kaynagi, 2.0, sure, hiz, fps, n)
    assert all(y is not None for y in yeni)
    # kare içeriği zamanı kodlar: son karenin zamanı ~ kt + sure*hiz (eski komutta son 1,2 sn donardı)
    son_t = float(yeni[-1][32, 32, 0]) 
    ilk_t = float(yeni[0][32, 32, 0])
    assert son_t - ilk_t >= 13          # lum = 10*T: 3 sn çıkış = 1,5 sn kaynak = ~15 gri değer
    eski = eski_kareler(zaman_kaynagi, 2.0, sure, hiz, fps, n)
    assert len(eski) < n                                # eski davranış: çıkış erken biter, kalanı donar


# ---------------------------------------------------------------- 3e üst başlık
def test_gta_isinde_sigmayan_baslik_anlasilir_cikis(tmp_path):
    is_kur(tmp_path, None, konu="a really extremely unbelievably long topic about nothing in particular at all", sade=True)
    r = calis(KUR, "cekimler.json", "--kare", "0.5", cwd=tmp_path)
    assert r.returncode != 0 and "Traceback" not in r.stderr and "ValueError" not in r.stderr
    assert "sığmıyor" in r.stderr


def test_ust_baslik_sigan_cizim_degismez(tmp_path):
    kur.stil_yukle({})
    u = kur.UstBaslik({"metin": "GHOST TRAIN IN GTA 6?"}, 1080)
    assert u.arr is not None and u.arr.shape[1] <= 1080


# ---------------------------------------------------------------- Opus bulguları: girdi doğrulama, kapsam, sunucu, UYARI
def tek_satir_hata(r):
    assert r.returncode != 0 and "Traceback" not in r.stderr, r.stderr[-600:]
    return r.stderr.strip()


def test_tanimsiz_kaynak_harfi_tek_satir(tmp_path):
    is_kur(tmp_path, None, sade=True)
    t = json.loads((tmp_path / "cekimler.json").read_text())
    t["cekimler"][2]["kaynak"] = "Z"
    (tmp_path / "cekimler.json").write_text(json.dumps(t))
    msg = tek_satir_hata(calis(KUR, "cekimler.json", cwd=tmp_path))
    assert msg.count("\n") == 0 and "çekim 3" in msg and "'Z'" in msg


@pytest.mark.parametrize("args,parca", [(["--kare", "abc"], "--kare"), (["--kare", "99"], "--kare"),
                                        (["--bas", "-1"], "--bas"), (["--bas", "5", "--son", "2"], "--bas"),
                                        (["--bas", "6"], "--bas")])
def test_gecersiz_aralik_tek_satir(tmp_path, args, parca):
    is_kur(tmp_path, None, sade=True)
    msg = tek_satir_hata(calis(KUR, "cekimler.json", *args, cwd=tmp_path))
    assert msg.count("\n") == 0 and parca in msg


def test_eksik_alanli_cekim_tek_satir(tmp_path):
    is_kur(tmp_path, None, sade=True)
    t = json.loads((tmp_path / "cekimler.json").read_text())
    del t["cekimler"][1]["kt"]
    (tmp_path / "cekimler.json").write_text(json.dumps(t))
    msg = tek_satir_hata(calis(KUR, "cekimler.json", cwd=tmp_path))
    assert "çekim 2" in msg and "kt" in msg


def test_denetim_yalniz_kullanilan_cekimlerle_sinirli(tmp_path):
    is_kur(tmp_path, None, sade=True)            # çekimler: A, B, A, B (1,5 sn'lik)
    (tmp_path / "kaynak" / "B.mp4").unlink()
    r = calis(KUR, "cekimler.json", "--bas", "0", "--son", "1.4", cwd=tmp_path)     # yalnız çekim 1 (A)
    assert r.returncode == 0, r.stderr[-800:]
    r = calis(KUR, "cekimler.json", "--kare", "0.5", cwd=tmp_path)
    assert r.returncode == 0, r.stderr[-800:]
    msg = tek_satir_hata(calis(KUR, "cekimler.json", "--bas", "0", "--son", "2.0", cwd=tmp_path))   # B'ye giriyor
    assert "kaynak B okunamıyor" in msg and "kaynak A" not in msg


def test_kt_sure_kaynagi_asarsa_uyari_cokmez(tmp_path):
    is_kur(tmp_path, None, sade=True)            # kaynaklar 10 sn
    t = json.loads((tmp_path / "cekimler.json").read_text())
    t["cekimler"][0]["kt"] = 9.0                 # 9 + 1,5 > 10 ama kare gelir
    (tmp_path / "cekimler.json").write_text(json.dumps(t))
    r = calis(KUR, "cekimler.json", "--bas", "0", "--son", "1.4", cwd=tmp_path)
    assert r.returncode == 0, r.stderr[-800:]
    assert "UYARI: çekim 1: kaynak A kt+süre*hız = 10.50 sn > kaynak süresi 10.00 sn" in r.stderr


def sunucu_isi(tmp_path, sunucu_sure):
    is_kur(tmp_path, None, sade=True)
    ff("-f", "lavfi", "-i", f"color=c=0x203040:s=540x960:r=30:d={sunucu_sure}", "-pix_fmt", "yuv420p",
       str(tmp_path / "sunucu.mp4"))
    t = json.loads((tmp_path / "cekimler.json").read_text())
    t["ayar"]["kip"] = "sunucu"
    t["ayar"]["sunucu"] = {"dosya": "sunucu.mp4"}
    (tmp_path / "cekimler.json").write_text(json.dumps(t))


def test_kisa_sunucu_videosu_durdurur(tmp_path):
    sunucu_isi(tmp_path, 3)
    msg = tek_satir_hata(calis(KUR, "cekimler.json", cwd=tmp_path))
    assert "sunucu videosu" in msg and "kısa" in msg
    assert not (tmp_path / "cikti" / "x.mp4").exists()


def test_yeterli_sunucu_videosu_calisir(tmp_path):
    sunucu_isi(tmp_path, 7)
    r = calis(KUR, "cekimler.json", cwd=tmp_path)
    assert r.returncode == 0, r.stderr[-800:]


def test_sahipsiz_yarim_dosya_silinir_yasayan_kalir(tmp_path):
    is_kur(tmp_path, None, sade=True)
    olu = tmp_path / "cikti" / "x.yarim-999999.mp4"       # pid yok
    yasayan = tmp_path / "cikti" / f"x.yarim-{os.getppid()}.mp4"   # test sürecinin üst süreci: yaşıyor
    olu.write_bytes(b"x")
    yasayan.write_bytes(b"x")
    r = calis(KUR, "cekimler.json", cwd=tmp_path)
    assert r.returncode == 0, r.stderr[-800:]
    assert not olu.exists() and yasayan.exists()


# ---------------------------------------------------------------- 3. tur: marj, kısa aralık, dönme
def test_kare_son_gecerli_zaman_sure_reddedilmez(tmp_path):
    is_kur(tmp_path, None, sade=True)
    r = calis(KUR, "cekimler.json", "--kare", "6.0", cwd=tmp_path)
    assert r.returncode == 0, r.stderr[-800:]
    assert (tmp_path / "kontrol" / "kare_006.00.png").exists()


def test_cok_kisa_aralik_calisir_ya_da_anlasilir_hata(tmp_path):
    is_kur(tmp_path, None, sade=True)
    r = calis(KUR, "cekimler.json", "--bas", "5.9", "--son", "7", "--cikti", "cikti/kisa.mp4", cwd=tmp_path)
    assert "Traceback" not in r.stderr, r.stderr[-800:]
    assert r.returncode == 0 or r.stderr.strip().count("\n") == 0
    if r.returncode == 0:
        assert (tmp_path / "cikti" / "kisa.mp4").stat().st_size > 0


def test_sunucu_sure_payi_sifir_iki_sn_ve_fark_uyarisi(tmp_path):
    # gereken: 6 sn. 5.9 sn'lik sunucu: 0,2 sn payın içinde -> durmaz, fark UYARI
    sunucu_isi(tmp_path, 5.9)
    r = calis(KUR, "cekimler.json", cwd=tmp_path)
    assert r.returncode == 0, r.stderr[-800:]
    assert "UYARI: sunucu videosu" in r.stderr
    sunucu_isi(tmp_path, 5.7)                                          # 0,3 sn kısa: durur
    assert "kısa" in tek_satir_hata(calis(KUR, "cekimler.json", cwd=tmp_path))


def test_donme_bilgisi_olan_kaynakta_boyut_yer_degistirir(tmp_path):
    ff("-f", "lavfi", "-i", "testsrc2=s=320x180:r=15:d=3", "-pix_fmt", "yuv420p", str(tmp_path / "d.mp4"))
    ff("-display_rotation", "90", "-i", str(tmp_path / "d.mp4"), "-c", "copy", str(tmp_path / "r.mp4"))
    w, h, _ = kur.kaynak_bilgi(tmp_path / "d.mp4")
    assert (w, h) == (320, 180)
    w, h, _ = kur.kaynak_bilgi(tmp_path / "r.mp4")
    assert (w, h) == (180, 320)                                         # ffmpeg otomatik döndürür: kare 180x320 gelir
    o = kur.KesitOkur(tmp_path / "r.mp4", 0, 1, 1.0, 15)
    assert o.kare().shape == (320, 180, 3)
    o.kapat()
