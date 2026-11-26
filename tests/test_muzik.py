"""Yerel muzik kitapligi. Tum medya gecici dizinde, agsiz uretilir."""
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

import muzik

DEPO = Path(__file__).resolve().parents[1]
LISANS = ["--lisans-tur", "CC BY 4.0", "--lisans-kaynak", "https://example.invalid/parca"]
SANATCI = ["--ad", "Arka Plan", "--sanatci", "Ornek Sanatci"]


def ses_yaz(yol, sure=6):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi",
                    "-i", f"sine=f=440:r=22050:d={sure}", str(yol)], check=True)


@pytest.fixture
def kitaplik(tmp_path):
    kok = tmp_path / "muzik"
    isler = tmp_path / "isler"
    (kok / "gelen").mkdir(parents=True)
    (isler / "deneme" / "ses").mkdir(parents=True)
    env = {**os.environ, "MOTOR_MUZIK": str(kok), "MOTOR_ISLER": str(isler)}

    def calis(*args):
        return subprocess.run([str(DEPO / "motor.sh"), "muzik", *args], env=env,
                              text=True, errors="replace", capture_output=True, timeout=30)

    return calis, kok, isler


def ice_al(calis, kok, sure=6, tur="muzik"):
    ses_yaz(kok / "gelen" / "ses.FLAC", sure)
    sonuc = calis("al", "ses.FLAC", *SANATCI, *LISANS, "--tur", tur)
    assert sonuc.returncode == 0, sonuc.stderr
    return json.loads(sonuc.stdout)


def test_al_lisans_ister(kitaplik):
    calis, kok, _ = kitaplik
    ses = kok / "gelen" / "ses.wav"
    ses_yaz(ses)
    for lisans in ([], ["--lisans-tur", " ", "--lisans-kaynak", "kaynak"],
                   ["--lisans-tur", "CC0", "--lisans-kaynak", " "]):
        sonuc = calis("al", ses.name, *SANATCI, *lisans)
        assert sonuc.returncode == 2 and "lisans" in sonuc.stderr
        assert ses.is_file()


def test_gelen_yalniz_desteklenen_duz_dosyalari_gosterir(kitaplik):
    calis, kok, _ = kitaplik
    gelen = kok / "gelen"
    (gelen / "ses.WAV").write_bytes(b"x")
    (gelen / "ses.txt").write_bytes(b"x")
    (gelen / ".gizli.wav").write_bytes(b"x")
    (gelen / "bag.wav").symlink_to(gelen / "ses.WAV")
    (gelen / "dizin.wav").mkdir()
    with (gelen / "buyuk.wav").open("wb") as dosya:
        dosya.truncate(100_000_001)
    sonuc = calis("liste")
    assert sonuc.returncode == 0, sonuc.stderr
    assert json.loads(sonuc.stdout) == {
        "gelen_dizin": str(gelen.resolve()), "ogeler": [], "gelen": [{"dosya": "ses.WAV", "boyut": 1}]}


@pytest.mark.parametrize("ad", ["../ses.wav", "bag.wav", "ses.txt", ".gizli.wav", "dizin.wav"])
def test_al_gecersiz_girdiyi_reddeder(kitaplik, ad):
    calis, kok, _ = kitaplik
    ses_yaz(kok / "ses.wav")
    gelen = kok / "gelen"
    (gelen / "bag.wav").symlink_to(kok / "ses.wav")
    (gelen / "ses.txt").write_bytes((kok / "ses.wav").read_bytes())
    (gelen / ".gizli.wav").write_bytes((kok / "ses.wav").read_bytes())
    (gelen / "dizin.wav").mkdir()
    sonuc = calis("al", ad, *SANATCI, *LISANS)
    assert sonuc.returncode != 0 and "Traceback" not in sonuc.stderr
    assert json.loads(calis("liste").stdout)["ogeler"] == []


def test_kopya_sirasinda_buyuyen_dosya_kesilir_ve_gecici_silinir(kitaplik, monkeypatch):
    _, kok, _ = kitaplik
    (kok / "parcalar").mkdir()
    kaynak = kok / "gelen" / "buyuyen.wav"
    kaynak.write_bytes(b"ilk")
    kaynak_inode = kaynak.stat().st_ino
    azami = 1024 * 1024 + 3
    gercek_fstat = os.fstat

    def buyuten_fstat(fd):
        durum = gercek_fstat(fd)
        if durum.st_ino == kaynak_inode and durum.st_size == 3:
            with kaynak.open("ab") as dosya:
                dosya.write(b"x" * (2 * azami))
        return durum

    monkeypatch.setattr(muzik, "AZAMI_BOYUT", azami)
    monkeypatch.setattr(os, "fstat", buyuten_fstat)
    ses_bilgisi = Mock()
    monkeypatch.setattr(muzik, "ses_bilgisi", ses_bilgisi)
    katalog = kok / "kitaplik.json"
    args = SimpleNamespace(dosya_adi=kaynak.name)
    with pytest.raises(SystemExit, match="dosya 100 MB'tan büyük ya da hâlâ yazılıyor"):
        muzik.al(kok, katalog, [], args)
    ses_bilgisi.assert_not_called()
    assert kaynak.stat().st_size == 2 * azami + 3
    assert not katalog.exists()
    assert list((kok / "parcalar").iterdir()) == []


def test_sessiz_video_ses_dosyasi_olarak_alinamaz(kitaplik):
    calis, kok, _ = kitaplik
    ses = kok / "gelen" / "video.wav"
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i",
                    "color=s=32x32:d=1", "-an", "-f", "matroska", str(ses)], check=True)
    sonuc = calis("al", ses.name, *SANATCI, *LISANS)
    assert sonuc.returncode != 0 and "ses" in sonuc.stderr
    assert ses.exists()


def test_al_pcm_yazar_ve_geleni_siler(kitaplik):
    calis, kok, _ = kitaplik
    liste = ice_al(calis, kok)
    oge, = liste["ogeler"]
    kimlik = oge["kimlik"]
    assert re.fullmatch(r"m-[a-z0-9]{10}", kimlik)
    assert oge["dosya"] == f"parcalar/{kimlik}.wav"
    assert oge["sure_sn"] == pytest.approx(6) and oge["bpm"] is None
    assert oge["lisans"] == {"tur": LISANS[1], "kaynak": LISANS[3], "not": ""}
    assert oge["kullanim"] == 0 and liste["gelen"] == []
    assert not (kok / "gelen" / "ses.FLAC").exists()
    wav = kok / oge["dosya"]
    assert hashlib.sha256(wav.read_bytes()).hexdigest() == oge["sha256"]
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                            "stream=codec_name,sample_rate,channels", "-of", "json", str(wav)],
                           check=True, capture_output=True, text=True, errors="replace")
    assert json.loads(probe.stdout)["streams"] == [
        {"codec_name": "pcm_s16le", "sample_rate": "48000", "channels": 2}]
    assert json.loads((kok / "kitaplik.json").read_text()) == {
        "ogeler": [{k: v for k, v in oge.items() if k != "kullanim"}]}


def test_sec_kopya_ve_kunye_yazar_sil_kullanimda_reddeder(kitaplik):
    calis, kok, isler = kitaplik
    oge = ice_al(calis, kok)["ogeler"][0]
    kimlik = oge["kimlik"]
    ses = isler / "deneme" / "ses"
    ses_yaz(ses / "anlatim.wav", 2)
    for _ in range(2):
        sonuc = calis("sec", "deneme", kimlik)
        assert sonuc.returncode == 0, sonuc.stderr
    wav = ses / "muzik.wav"
    assert wav.read_bytes() == (kok / oge["dosya"]).read_bytes()
    bilgi = {k: oge[k] for k in ("kimlik", "ad", "sanatci", "lisans", "sha256")}
    assert json.loads((ses / "muzik.json").read_text()) == {
        "gecici": False, **bilgi, "boyut": wav.stat().st_size}
    assert json.loads(calis("liste").stdout)["ogeler"][0]["kullanim"] == 1
    sil = calis("sil", kimlik)
    assert sil.returncode == 3 and "kullanim" in sil.stderr
    assert (kok / oge["dosya"]).is_file()
    assert calis("sec", "deneme", "gecici", "--uzerine-yaz").returncode == 0
    assert json.loads((ses / "muzik.json").read_text())["gecici"] is True
    sil = calis("sil", kimlik)
    assert sil.returncode == 0 and json.loads(sil.stdout)["ogeler"] == []
    assert not (kok / oge["dosya"]).exists()


@pytest.mark.parametrize("sure,tur", [(4, "muzik"), (6, "sfx")])
def test_sec_kisa_parca_ve_sfx_reddeder(kitaplik, sure, tur):
    calis, kok, isler = kitaplik
    kimlik = ice_al(calis, kok, sure, tur)["ogeler"][0]["kimlik"]
    ses = isler / "deneme" / "ses"
    ses_yaz(ses / "anlatim.wav", 2)
    sonuc = calis("sec", "deneme", kimlik)
    assert sonuc.returncode != 0
    assert ("daha uzun" if tur == "muzik" else "sfx") in sonuc.stderr
    assert not (ses / "muzik.wav").exists()


def test_sec_elle_konmus_muzigi_korur_ve_geciciyi_degistirebilir(kitaplik):
    calis, kok, isler = kitaplik
    kimlik = ice_al(calis, kok)["ogeler"][0]["kimlik"]
    ses = isler / "deneme" / "ses"
    ses_yaz(ses / "anlatim.wav", 2)
    wav = ses / "muzik.wav"
    wav.write_bytes(b"ELLE")
    for secim in (kimlik, "gecici"):
        sonuc = calis("sec", "deneme", secim)
        assert sonuc.returncode != 0 and "--uzerine-yaz" in sonuc.stderr
        assert wav.read_bytes() == b"ELLE"
    assert calis("sec", "deneme", "gecici", "--uzerine-yaz").returncode == 0
    assert calis("sec", "deneme", kimlik).returncode == 0
    wav.write_bytes(b"YENI ELLE")
    assert calis("sec", "deneme", kimlik).returncode != 0
    assert wav.read_bytes() == b"YENI ELLE"


def test_sfx_kopyala_yalniz_sfx_ve_atomik(kitaplik, monkeypatch):
    calis, kok, isler = kitaplik
    efekt, = ice_al(calis, kok, tur="sfx")["ogeler"]
    kimlik = efekt["kimlik"]
    kaynak = kok / "parcalar" / f"{kimlik}.wav"
    hedef = isler / "deneme" / "ses" / "sfx" / kaynak.name
    sonuc = calis("sfx-kopyala", "deneme", kimlik)
    assert sonuc.returncode == 0, sonuc.stderr
    assert hedef.read_bytes() == kaynak.read_bytes()
    kunye = hedef.with_suffix(".json")
    beklenen = {k: efekt[k] for k in ("kimlik", "ad", "sanatci", "lisans")}
    assert json.loads(kunye.read_text(encoding="utf-8")) == beklenen

    liste = ice_al(calis, kok, sure=7)
    muzik_oge = next(o for o in liste["ogeler"] if o["tur"] == "muzik")
    assert calis("sfx-kopyala", "deneme", muzik_oge["kimlik"]).returncode != 0
    assert sorted(y.name for y in hedef.parent.iterdir()) == sorted([hedef.name, kunye.name])

    once = hedef.read_bytes()

    def kes(kaynak, gecici):
        assert gecici != hedef
        assert hedef.read_bytes() == once
        gecici.write_bytes(b"yarim")
        raise OSError("kopya kesildi")

    monkeypatch.setattr(muzik.shutil, "copyfile", kes)
    with pytest.raises(OSError, match="kopya kesildi"):
        muzik.sfx_kopyala(kok, [{"kimlik": kimlik, "tur": "sfx"}], isler, "deneme", kimlik)
    assert hedef.read_bytes() == once
    assert json.loads(kunye.read_text(encoding="utf-8")) == beklenen
    assert sorted(y.name for y in hedef.parent.iterdir()) == sorted([hedef.name, kunye.name])
