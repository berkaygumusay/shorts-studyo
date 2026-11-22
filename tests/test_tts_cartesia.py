"""tts_cartesia.py doğrulama ve önbellek yolları. API'ye GİTMEZ, Anahtar Zinciri'ne DOKUNMAZ (sahte `security`)."""
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

BIN = Path(__file__).resolve().parent.parent / "bin"
SAHTE_ANAHTAR = "sk_test_PLANTED_0123456789abcdef"


@pytest.fixture
def ortam(tmp_path):
    """CARTESIA_API_KEY yok; PATH'te başarısız bir sahte `security`; MOTOR_ISLER geçici."""
    sahte = tmp_path / "sahte"
    sahte.mkdir()
    sec = sahte / "security"
    sec.write_text(f"#!/bin/sh\ntouch {tmp_path}/security_cagrildi\necho {SAHTE_ANAHTAR}\nexit 1\n")
    sec.chmod(0o755)
    env = {k: v for k, v in os.environ.items() if k != "CARTESIA_API_KEY"}
    env.update(PATH=f"{sahte}:{env['PATH']}", MOTOR_ISLER=str(tmp_path / "isler"))
    return tmp_path, env


def tts(env, *args):
    r = subprocess.run([sys.executable, str(BIN / "tts_cartesia.py"), *args], capture_output=True, text=True, env=env)
    assert SAHTE_ANAHTAR not in r.stdout + r.stderr          # hiçbir yol anahtar basmaz
    return r


@pytest.mark.parametrize("kotu", ["../x", "a/b", ".gizli", "bos ad", "x;y", "ç"])
def test_gecersiz_is_adi(ortam, kotu):
    tmp, env = ortam
    r = tts(env, kotu, "--voice", "v")
    assert r.returncode != 0 and "Traceback" not in r.stderr and "iş adı" in r.stderr
    assert not (tmp / "isler").exists() and not (tmp / "security_cagrildi").exists()


def test_say_metinsiz(ortam):
    tmp, env = ortam
    r = tts(env, "say", "--voice", "v")
    assert r.returncode != 0 and "Traceback" not in r.stderr and "metin" in r.stderr
    assert not (tmp / "security_cagrildi").exists()


def test_say_varsayilan_cikti_isler_altinda(monkeypatch, tmp_path):
    monkeypatch.setenv("MOTOR_ISLER", str(tmp_path / "isler"))
    sys.path.insert(0, str(BIN))
    import tts_cartesia
    assert tts_cartesia.say_cikti(None) == tmp_path / "isler" / "_ses-deneme" / "deneme.mp3"
    assert tts_cartesia.say_cikti("x.mp3") == Path("x.mp3")


def hazirla(tmp, ad="vamp", metin="Hello there.", mp3=True, ozet=None):
    d = tmp / "isler" / ad
    (d / "ses" / "anlatim").mkdir(parents=True)
    (d / "metin.txt").write_text(metin)
    if mp3:
        (d / "ses" / "anlatim" / "ham.mp3").write_bytes(b"ESKI-SES")
    if ozet is not None:
        (d / "ses" / "anlatim" / "ham.json").write_text(json.dumps(ozet))
    return d


def test_ham_var_ozet_yok_reddedilir(ortam):
    tmp, env = ortam
    d = hazirla(tmp)
    r = tts(env, "vamp", "--voice", "v")
    assert r.returncode != 0 and "--force" in r.stderr and "Traceback" not in r.stderr
    assert (d / "ses" / "anlatim" / "ham.mp3").read_bytes() == b"ESKI-SES"
    assert not (tmp / "security_cagrildi").exists()           # ücretli çağrıya hiç gidilmedi


def test_onbellek_isabeti(ortam):
    tmp, env = ortam
    ozet = {"metin_sha": hashlib.sha256(b"Hello there.").hexdigest()[:16], "ses": "v", "model": "m", "speed": 1.0, "emotion": "e"}
    hazirla(tmp, ozet=ozet)
    r = tts(env, "vamp", "--voice", "v", "--model", "m", "--speed", "1.0", "--emotion", "e")
    assert r.returncode == 0, r.stderr
    assert "önbellekte" in r.stdout
    assert not (tmp / "security_cagrildi").exists()


def test_anahtar_yoksa_temiz_hata_ve_anahtar_sizmaz(ortam):
    tmp, env = ortam
    r = tts(env, "say", "merhaba", "--voice", "v", "-o", str(tmp / "o.mp3"))   # sahte security başarısız: ağa çıkılmaz
    assert r.returncode != 0 and "Traceback" not in r.stderr and "anahtar" in r.stderr.lower()
    assert not (tmp / "o.mp3").exists()


def test_ortam_anahtari_cikti_ve_hatada_basilmaz(ortam):
    tmp, env = ortam
    env = {**env, "CARTESIA_API_KEY": SAHTE_ANAHTAR}
    r = tts(env, "../x", "--voice", "v")                       # doğrulama hatası yolunda da basılmaz
    assert r.returncode != 0
    r = tts(env, "say", "--voice", "v")
    assert r.returncode != 0
