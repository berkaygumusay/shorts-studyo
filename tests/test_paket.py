"""paket.py, gecici_muzik.py ve izin.py oyuna göre davranır. Sentetik, ağsız, küçük medya."""
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

KOK = Path(__file__).resolve().parent.parent
BIN = KOK / "bin"
GTA_NOT = "Not affiliated with Rockstar Games. Gameplay clips belong to their creators and are used in short excerpts with credit."


def ff(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", *args], check=True)


def is_kur(d, oyun=None, muzik=None, tur=None, anlatim=True):
    (d / "cikti").mkdir(parents=True)
    ff("-f", "lavfi", "-i", "testsrc=s=360x640:r=30:d=2", "-f", "lavfi", "-i", "sine=f=300:d=2",
       "-pix_fmt", "yuv420p", "-shortest", str(d / "cikti" / "x.mp4"))
    ayar = {"cikti": "cikti/x.mp4", "sure": 2.0, "konu": "vampire"}
    if oyun:
        ayar["oyun"] = oyun
    kaynaklar = {k: {"kanal": f"Kanal {k}", "etiket": f"@k{k}", "url": f"https://example.invalid/{k}"} for k in "AB"}
    (d / "cekimler.json").write_text(json.dumps({"ayar": ayar, "kaynaklar": kaynaklar}))
    (d / "paket.json").write_text(json.dumps({
        "basliklar": ["b1", "b2", "b3"], "aciklama": "Bir açıklama.", "sabit_yorum": "yorum",
        "hashtag": ["#a", "#b"]}))
    if anlatim:
        (d / "ses").mkdir()
        ff("-f", "lavfi", "-i", "sine=f=200:r=48000:d=2", "-ac", "1", str(d / "ses" / "anlatim.wav"))
    if muzik is not None:
        (d / "ses").mkdir(exist_ok=True)
        (d / "ses" / "muzik.json").write_text(json.dumps(muzik))
    if tur:
        (d / "is.json").write_text(json.dumps({"tur": tur}))
    return d


def paket_calistir(is_dir, inceleme):
    env = {**os.environ, "MOTOR_INCELEME": str(inceleme)}
    subprocess.run([sys.executable, str(BIN / "paket.py"), str(is_dir), "--tarih", "2026-01-02"],
                   check=True, env=env, capture_output=True, text=True)
    return inceleme / f"2026-01-02-{is_dir.name}"


def test_not_yayinciya_gore(tmp_path):
    j = is_kur(tmp_path / "w3", oyun={"ad": "The Witcher 3", "yayinci": "CD Projekt Red"})
    yayin = (paket_calistir(j, tmp_path / "inc") / "YAYIN.md").read_text()
    assert "Not affiliated with CD Projekt Red." in yayin
    assert "Rockstar" not in yayin


def test_not_yayinci_yoksa_genel(tmp_path):
    j = is_kur(tmp_path / "x", oyun={"ad": "Some Game"})
    yayin = (paket_calistir(j, tmp_path / "inc") / "YAYIN.md").read_text()
    assert "Not affiliated with the game's developer or publisher." in yayin
    assert "Rockstar" not in yayin


def test_gta_notu_ayni(tmp_path):
    j = is_kur(tmp_path / "gta")
    yayin = (paket_calistir(j, tmp_path / "inc") / "YAYIN.md").read_text()
    assert GTA_NOT in yayin


def test_paket_bilgi_ve_anlatim(tmp_path):
    j = is_kur(tmp_path / "vamp", oyun={"ad": "Red Dead Redemption 2", "kisa_ad": "RDR2", "yayinci": "Rockstar Games"},
               tur="easter-egg")
    assert gecici_calistir(j).returncode == 0
    p = paket_calistir(j, tmp_path / "inc")
    assert (p / "ses" / "anlatim.wav").exists()
    b = json.loads((p / "paket-bilgi.json").read_text())
    assert b["ad"] == "vamp" and b["tarih"] == "2026-01-02"
    assert b["oyun"]["ad"] == "Red Dead Redemption 2"
    assert b["tur"] == "easter-egg" and b["konu"] == "vampire" and b["sure"] == 2.0
    assert b["muzik_gecici"] is True
    assert b["basliklar"] == ["b1", "b2", "b3"]
    assert [k["kanal"] for k in b["kaynaklar"]] == ["Kanal A", "Kanal B"]
    assert set(b["kaynaklar"][0]) == {"kanal", "etiket", "url"}
    assert (p / b["video"]).exists() and (p / b["paylas"]).exists()


def test_paket_bilgi_varsayilanlar(tmp_path):
    j = is_kur(tmp_path / "v2", anlatim=False)
    p = paket_calistir(j, tmp_path / "inc")
    b = json.loads((p / "paket-bilgi.json").read_text())
    assert b["tur"] is None and b["muzik_gecici"] is False and b["oyun"]["ad"] == "GTA 6"
    assert not (p / "ses").exists()


def gecici_calistir(j, *ek):
    return subprocess.run([sys.executable, str(BIN / "gecici_muzik.py"), str(j), *ek], capture_output=True, text=True)


def paket_bilgi_gecici(j, tmp_path, ek=""):
    p = paket_calistir(j, tmp_path / ("inc" + ek))
    return json.loads((p / "paket-bilgi.json").read_text())["muzik_gecici"]


def sure(yol):
    c = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(yol)],
                       capture_output=True, text=True, check=True)
    return float(c.stdout)


def test_gecici_muzik_suresi_ve_sessizlik(tmp_path):
    j = is_kur(tmp_path / "m", anlatim=True)
    r = gecici_calistir(j)
    assert r.returncode == 0, r.stderr
    m = j / "ses" / "muzik.wav"
    assert sure(m) >= sure(j / "ses" / "anlatim.wav") + 2.0
    bilgi = json.loads((j / "ses" / "muzik.json").read_text())
    assert bilgi == {"gecici": True, "boyut": m.stat().st_size, "sha256": hashlib.sha256(m.read_bytes()).hexdigest()}
    s = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-i", str(m), "-af", "silencedetect=n=-45dB:d=0.4",
                        "-f", "null", "-"], capture_output=True, text=True)
    assert "silence_start" not in s.stderr
    v = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-i", str(m), "-af", "volumedetect", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    tepe = float(v.split("max_volume:")[1].split("dB")[0])
    assert tepe <= -12.0
    ch = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=channels,sample_rate", "-of", "csv=p=0", str(m)],
                        capture_output=True, text=True).stdout.strip()
    assert ch == "48000,2"


def test_gecici_muzik_lisansliyi_ezmez(tmp_path):
    j = is_kur(tmp_path / "l", anlatim=True)
    lisansli = j / "ses" / "muzik.wav"
    lisansli.write_bytes(b"LISANSLI")
    r = gecici_calistir(j)
    assert r.returncode != 0 and lisansli.read_bytes() == b"LISANSLI"
    (j / "ses" / "muzik.json").write_text(json.dumps({"gecici": False}))
    assert gecici_calistir(j).returncode != 0 and lisansli.read_bytes() == b"LISANSLI"
    assert gecici_calistir(j, "--uzerine-yaz").returncode == 0
    assert lisansli.read_bytes() != b"LISANSLI"


def test_gecici_muzik_gecici_olani_yeniler(tmp_path):
    j = is_kur(tmp_path / "g", anlatim=True)
    assert gecici_calistir(j).returncode == 0
    ilk = (j / "ses" / "muzik.wav").read_bytes()
    assert gecici_calistir(j).returncode == 0          # dosya hâlâ üretilen: yenilenir
    assert (j / "ses" / "muzik.wav").read_bytes() == ilk


def test_elle_degistirilen_muzik_ezilmez(tmp_path):
    """muzik.json 'gecici' diyor ama muzik.wav elle lisanslıyla değiştirildi: bayrak bayatladı."""
    j = is_kur(tmp_path / "e", anlatim=True)
    assert gecici_calistir(j).returncode == 0
    assert paket_bilgi_gecici(j, tmp_path) is True
    m, bilgi = j / "ses" / "muzik.wav", j / "ses" / "muzik.json"
    m.write_bytes(b"LISANSLI")
    once = bilgi.read_bytes()
    r = gecici_calistir(j)
    assert r.returncode != 0 and "uzerine-yaz" in r.stderr and m.read_bytes() == b"LISANSLI"
    assert bilgi.read_bytes() == once
    assert paket_bilgi_gecici(j, tmp_path, "2") is False
    assert gecici_calistir(j, "--uzerine-yaz").returncode == 0 and m.read_bytes() != b"LISANSLI"
    assert paket_bilgi_gecici(j, tmp_path, "3") is True


def test_eski_ozetsiz_muzik_json_gecici_sayilmaz(tmp_path):
    j = is_kur(tmp_path / "o", anlatim=True, muzik={"gecici": True})
    (j / "ses" / "muzik.wav").write_bytes(b"X")
    assert gecici_calistir(j).returncode != 0
    assert paket_bilgi_gecici(j, tmp_path) is False


def test_bozuk_muzik_json_paketi_dusurmez(tmp_path):
    j = is_kur(tmp_path / "b", anlatim=True)
    (j / "ses" / "muzik.json").write_text("{bozuk")
    assert paket_bilgi_gecici(j, tmp_path) is False


def test_izin_sablonu_oyun_adi(tmp_path):
    def mesaj(oyun):
        j = is_kur(tmp_path / ("i" + str(bool(oyun))), oyun=oyun)
        return subprocess.run([sys.executable, str(BIN / "izin.py"), "mesaj", str(j)],
                              check=True, capture_output=True, text=True).stdout
    o = mesaj({"ad": "Cyberpunk 2077"})
    assert "Cyberpunk 2077 vampire" in o and "GTA 6" not in o and "{oyun}" not in o
    assert "GTA 6 vampire easter egg" in mesaj(None)   # ayar.oyun yoksa bugünkü metin
