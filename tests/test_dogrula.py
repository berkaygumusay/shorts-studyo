import json, os, subprocess, sys
from pathlib import Path

BIN = Path(__file__).resolve().parent.parent / "bin"
RDR = "Red Dead Redemption 2"
RID = "red-dead-redemption-2--bigfoot"


def calistir(betik, tmp, *args, path=None):
    env = {**os.environ, "MOTOR_KUYRUK": str(tmp)}
    if path:
        env["PATH"] = f"{path}:{env['PATH']}"
    return subprocess.run([sys.executable, str(BIN / betik), *args], capture_output=True, text=True, env=env)


def video(i, kanal):
    return {"id": i, "url": f"https://y/{i}", "baslik": "b", "kanal": kanal, "etiket": "@" + kanal,
            "tarih": "20260101", "izlenme": 1, "sure": 30, "supheli": False}


def tarama_yaz(dizin, kimlik, kanallar, kara=()):
    dizin.mkdir(parents=True, exist_ok=True)
    s = {"id": kimlik, "ornek_baslik": "Bigfoot", "videolar": [video(f"v{i}", k) for i, k in enumerate(kanallar)],
         "makine_puani": 5, "kara_liste_isareti": list(kara), "oyun": {"ad": RDR}, "tur": "gizem"}
    (dizin / "tarama-2026-01-01.jsonl").write_text(json.dumps(s) + "\n")


def test_ayri_oyunlar_karismaz(tmp_path):
    kok = tmp_path / "kok"
    kok.mkdir()
    (kok / "dogrulama.json").write_text(json.dumps({"bigfoot": {"id": "bigfoot", "durum": "onaylandi", "ek_kaynak": []}}))
    once = (kok / "dogrulama.json").read_bytes()
    tarama_yaz(kok / "red-dead-redemption-2", RID, ["A", "B"])
    r = calistir("dogrula.py", kok, "--oyun", RDR)
    assert r.returncode == 0, r.stderr
    d = json.loads((kok / "red-dead-redemption-2" / "dogrulama.json").read_text())
    assert d[RID]["durum"] == "hazir" and d[RID]["video_kaynak"] == 2
    assert (kok / "dogrulama.json").read_bytes() == once


def test_video_kaynak_ek_kaynagi_saymaz(tmp_path):
    tarama_yaz(tmp_path / "red-dead-redemption-2", RID, ["A"])
    r = calistir("dogrula.py", tmp_path, "--oyun", RDR, "--ek-kaynak", f"{RID}=https://haber/x")
    assert r.returncode == 0, r.stderr
    k = json.loads((tmp_path / "red-dead-redemption-2" / "dogrulama.json").read_text())[RID]
    assert k["bagimsiz_kaynak"] == 2 and k["durum"] == "hazir" and k["video_kaynak"] == 1


def test_onayla_dizini_kimlikten_bulur(tmp_path):
    tarama_yaz(tmp_path / "red-dead-redemption-2", RID, ["A", "B"])
    assert calistir("dogrula.py", tmp_path, "--oyun", RDR).returncode == 0
    r = calistir("dogrula.py", tmp_path, "--onayla", RID)
    assert r.returncode == 0, r.stderr
    satirlar = (tmp_path / "red-dead-redemption-2" / "onaylanan.jsonl").read_text().splitlines()
    assert len(satirlar) == 1 and json.loads(satirlar[0])["id"] == RID
    assert not (tmp_path / "onaylanan.jsonl").exists()


def test_kara_liste_onaylanamaz(tmp_path):
    tarama_yaz(tmp_path / "red-dead-redemption-2", RID, ["A", "B"], kara=["spoiler"])
    assert calistir("dogrula.py", tmp_path, "--oyun", RDR).returncode == 0
    r = calistir("dogrula.py", tmp_path, "--onayla", RID)
    assert r.returncode != 0
    assert not (tmp_path / "red-dead-redemption-2" / "onaylanan.jsonl").exists()


def test_gecersiz_oyun_adi_temiz_hata(tmp_path):
    r = calistir("dogrula.py", tmp_path, "--oyun", "原神")
    assert r.returncode == 1 and "Traceback" not in r.stderr


def test_topla_bilinmeyen_aday(tmp_path):
    sahte = tmp_path / "sahte"
    sahte.mkdir()
    isaret = tmp_path / "cagrildi"
    yt = sahte / "yt-dlp"
    yt.write_text(f"#!/bin/sh\ntouch {isaret}\nexit 1\n")
    yt.chmod(0o755)
    kuyruk = tmp_path / "kuyruk"
    kuyruk.mkdir()
    isler = BIN.parent / "isler" / "x"
    assert not isler.exists()
    args = ("x", "https://example.invalid/1", "--aday", "yok--boyle")
    r = calistir("topla.py", kuyruk, *args, path=sahte)
    assert r.returncode == 1 and "yok--boyle" in r.stderr and "Traceback" not in r.stderr
    assert not isaret.exists() and not isler.exists()
    # dosya var ama aday yok: yine açık hata
    (kuyruk / "yok").mkdir()
    (kuyruk / "yok" / "onaylanan.jsonl").write_text(json.dumps({"id": "yok--baska", "videolar": []}) + "\n")
    r = calistir("topla.py", kuyruk, *args, path=sahte)
    assert r.returncode == 1 and "yok--boyle" in r.stderr
    assert not isaret.exists() and not isler.exists()


def test_baska_oyunun_taramasi_koke_yazilmaz(tmp_path):
    oyun_dizin = tmp_path / "red-dead-redemption-2"
    tarama_yaz(oyun_dizin, RID, ["A", "B"])
    r = calistir("dogrula.py", tmp_path, "--tarama", str(oyun_dizin / "tarama-2026-01-01.jsonl"))
    assert r.returncode == 1 and RID in r.stderr and "--oyun" in r.stderr
    assert not (tmp_path / "dogrulama.json").exists() and not (tmp_path / "ONAY.md").exists()


def test_ek_kaynak_hatalari(tmp_path):
    tarama_yaz(tmp_path / "red-dead-redemption-2", RID, ["A"])
    r = calistir("dogrula.py", tmp_path, "--oyun", RDR, "--ek-kaynak", "bicimsiz")
    assert r.returncode == 1 and "bicimsiz" in r.stderr and "Traceback" not in r.stderr
    r = calistir("dogrula.py", tmp_path, "--oyun", RDR, "--ek-kaynak", "yok--x=https://h/y")
    assert r.returncode == 0 and "yok--x" in r.stderr
