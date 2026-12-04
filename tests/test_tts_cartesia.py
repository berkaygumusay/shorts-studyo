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
    r = tts(env, "say", "merhaba", "--voice", "v", "-o", str(tmp / "o.mp3"))
    assert r.returncode != 0 and "Traceback" not in r.stderr
    assert "Cartesia API anahtarı yok: CARTESIA_API_KEY ver (Stüdyo uygulaması anahtarı kendisi verir)" in r.stderr
    assert not (tmp / "security_cagrildi").exists()
    assert not (tmp / "o.mp3").exists()


def test_onbellek_denemesinin_sentezden_once_ayri_cikisi_var(ortam):
    tmp, env = ortam
    d = hazirla(tmp, mp3=False)
    r = tts({**env, "STUDYO_CARTESIA_ONBELLEK": "1"}, "vamp", "--voice", "v")
    assert r.returncode == 75
    assert not (d / "ses/anlatim/ham.mp3").exists()
    assert not (tmp / "security_cagrildi").exists()


def test_ortam_anahtari_cikti_ve_hatada_basilmaz(ortam):
    tmp, env = ortam
    env = {**env, "CARTESIA_API_KEY": SAHTE_ANAHTAR}
    r = tts(env, "../x", "--voice", "v")                       # doğrulama hatası yolunda da basılmaz
    assert r.returncode != 0
    r = tts(env, "say", "--voice", "v")
    assert r.returncode != 0


# ---------------------------------------------------------------- atomik üretim ve yarım iz (ağsız: sentez sahte)
SES_YENI = b"YENI-SES" * 200


def uret(monkeypatch, tmp_path, *args, sentez=None):
    """tts_cartesia.main'i süreç içinde koşturur; sentez sahte (ağa/anahtara gitmez). SystemExit mesajını döndürür."""
    monkeypatch.setenv("MOTOR_ISLER", str(tmp_path / "isler"))
    sys.path.insert(0, str(BIN))
    import tts_cartesia
    cagri = []

    def sahte(*a, **k):
        cagri.append(a)
        return SES_YENI
    monkeypatch.setattr(tts_cartesia, "sentez", sentez or sahte)
    monkeypatch.setattr(sys, "argv", ["tts_cartesia.py", *args])
    try:
        tts_cartesia.main()
        hata = None
    except SystemExit as e:
        hata = e.code
    return cagri, hata


def ham(tmp, ad="vamp"):
    return tmp / "isler" / ad / "ses" / "anlatim"


def test_uretim_atomik_meta_mp3_shasi_icerir_artik_yok(monkeypatch, tmp_path):
    hazirla(tmp_path, mp3=False)
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    assert hata is None and len(cagri) == 1
    d = ham(tmp_path)
    assert (d / "ham.mp3").read_bytes() == SES_YENI
    meta = json.loads((d / "ham.json").read_text())
    assert meta["mp3_sha256"] == hashlib.sha256(SES_YENI).hexdigest()
    assert meta["metin_sha"] == hashlib.sha256(b"Hello there.").hexdigest()[:16] and meta["ses"] == "v"
    assert sorted(p.name for p in d.iterdir()) == ["ham.json", "ham.mp3"]          # iz ve geçici dosya kalmadı
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")              # sha'lı meta önbellek isabeti
    assert hata is None and cagri == []


def test_api_hatasinda_hicbir_sey_degismez(monkeypatch, tmp_path):
    hazirla(tmp_path, mp3=False)
    _, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")                  # ilk sağlam üretim
    assert hata is None
    d = ham(tmp_path)
    once = {p.name: p.read_bytes() for p in d.iterdir()}

    def dus(*a, **k):
        raise SystemExit("Cartesia 500: kesildi")
    _, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v", "--force", sentez=dus)
    assert hata == "Cartesia 500: kesildi"
    assert {p.name: p.read_bytes() for p in d.iterdir()} == once                   # eski ses + meta geçerli, iz yok
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")              # eski ses hâlâ önbellek isabeti
    assert hata is None and cagri == []


def iz_yaz(tmp_path, ozet, sha):
    (ham(tmp_path) / "ham.uretiliyor").write_text(json.dumps({"ozet": ozet, "mp3_sha256": sha}))


def istenen_ozet(v="v"):
    sys.path.insert(0, str(BIN))
    import tts_cartesia
    A = tts_cartesia.AYAR
    return {"metin_sha": hashlib.sha256(b"Hello there.").hexdigest()[:16], "ses": v, "model": A.get("model", "sonic-3.6"),
            "speed": A.get("speed"), "emotion": A.get("emotion")}


def test_iz_mp3_yazilmis_meta_eksik_ucretsiz_tamamlanir(monkeypatch, tmp_path):
    hazirla(tmp_path, mp3=False)
    (ham(tmp_path) / "ham.mp3").write_bytes(SES_YENI)
    iz_yaz(tmp_path, istenen_ozet(), hashlib.sha256(SES_YENI).hexdigest())
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    assert hata is None and cagri == []                                            # para ödenmedi
    meta = json.loads((ham(tmp_path) / "ham.json").read_text())
    assert meta["mp3_sha256"] == hashlib.sha256(SES_YENI).hexdigest() and meta["ses"] == "v"
    assert sorted(p.name for p in ham(tmp_path).iterdir()) == ["ham.json", "ham.mp3"]


def test_iz_sha_esler_ozet_farkliysa_yeniden_uretir(monkeypatch, tmp_path):
    hazirla(tmp_path, mp3=False)
    (ham(tmp_path) / "ham.mp3").write_bytes(b"BASKA-SES" * 50)
    iz_yaz(tmp_path, istenen_ozet("baska-ses"), hashlib.sha256(b"BASKA-SES" * 50).hexdigest())
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    assert hata is None and len(cagri) == 1 and (ham(tmp_path) / "ham.mp3").read_bytes() == SES_YENI


def test_iz_var_mp3_eski_bizim_ses_yeniden_uretir(monkeypatch, tmp_path):
    eski = b"ESKI-BIZIM" * 50
    hazirla(tmp_path, mp3=False)
    (ham(tmp_path) / "ham.mp3").write_bytes(eski)
    (ham(tmp_path) / "ham.json").write_text(json.dumps({"metin_sha": "x", "mp3_sha256": hashlib.sha256(eski).hexdigest()}))
    iz_yaz(tmp_path, istenen_ozet(), hashlib.sha256(SES_YENI).hexdigest())      # yeni sentez yazılamadan kesilmiş
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    assert hata is None and len(cagri) == 1 and (ham(tmp_path) / "ham.mp3").read_bytes() == SES_YENI


@pytest.mark.parametrize("iz_var", [True, False])
def test_elle_konmus_mp3_iz_olsa_da_ezilmez(monkeypatch, tmp_path, iz_var):
    hazirla(tmp_path, mp3=True)                                                    # ESKI-SES: ne ize ne metaya eşit
    if iz_var:
        iz_yaz(tmp_path, istenen_ozet(), hashlib.sha256(SES_YENI).hexdigest())
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    assert isinstance(hata, str) and "--force" in hata and cagri == []
    assert (ham(tmp_path) / "ham.mp3").read_bytes() == b"ESKI-SES"


def test_bozuk_iz_yok_sayilir(monkeypatch, tmp_path):
    hazirla(tmp_path, mp3=True)
    (ham(tmp_path) / "ham.uretiliyor").write_text("{bozuk")
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    assert isinstance(hata, str) and "--force" in hata and cagri == []


def test_eszamanli_kosu_kilitle_reddedilir(monkeypatch, tmp_path):
    import fcntl
    hazirla(tmp_path, mp3=False)
    fd = os.open(ham(tmp_path), os.O_RDONLY)
    fcntl.flock(fd, fcntl.LOCK_EX)
    try:
        cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    finally:
        os.close(fd)
    assert isinstance(hata, str) and "başka" in hata and cagri == []
    assert not (ham(tmp_path) / "ham.mp3").exists()


def test_mp3_yerlestirme_kesilirse_eski_mp3_korunur_ve_ucretsiz_tamamlanir(monkeypatch, tmp_path):
    hazirla(tmp_path, mp3=True, ozet={"metin_sha": "x"})          # ESKI-SES + sha'sız eski biçim meta (bizim)
    sys.path.insert(0, str(BIN))
    import tts_cartesia
    gercek = tts_cartesia.os.replace
    n = {"i": 0}

    def kesil(a, b):
        n["i"] += 1
        if str(b).endswith("ham.mp3"):                              # iz yazıldı, mp3 yerine konamadı
            raise OSError("disk dolu")
        return gercek(a, b)
    monkeypatch.setattr(tts_cartesia.os, "replace", kesil)
    with pytest.raises(OSError):
        uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    monkeypatch.setattr(tts_cartesia.os, "replace", gercek)
    d = ham(tmp_path)
    assert (d / "ham.mp3").read_bytes() == b"ESKI-SES"
    assert (d / "ham.mp3.tmp").read_bytes() == SES_YENI and (d / "ham.uretiliyor").exists()   # ödenen ses kaybolmadı
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    assert hata is None and cagri == []                                                       # ücretsiz tamamlandı
    assert (d / "ham.mp3").read_bytes() == SES_YENI
    assert sorted(p.name for p in d.iterdir()) == ["ham.json", "ham.mp3"]


def test_tmp_bekliyor_ama_mp3_elle_konmus_ezilmez(monkeypatch, tmp_path):
    hazirla(tmp_path, mp3=True)                                    # ESKI-SES, metasız: elle konmuş
    d = ham(tmp_path)
    (d / "ham.mp3.tmp").write_bytes(SES_YENI)
    iz_yaz(tmp_path, istenen_ozet(), hashlib.sha256(SES_YENI).hexdigest())
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    assert isinstance(hata, str) and "--force" in hata and cagri == []
    assert (d / "ham.mp3").read_bytes() == b"ESKI-SES" and (d / "ham.mp3.tmp").exists()


def test_iz_isaret_ettigi_mp3_eski_sha_siz_metayla_gecerli_sayilmaz(monkeypatch, tmp_path):
    """Eski biçim meta (ozet ISTENENLE aynı) + mp3 iz'in işaret ettiği YENİ ses (özet farklı): önbellek isabeti sayılmaz."""
    hazirla(tmp_path, mp3=False)
    d = ham(tmp_path)
    (d / "ham.mp3").write_bytes(SES_YENI)
    (d / "ham.json").write_text(json.dumps(istenen_ozet()))                      # sha'sız eski meta = istenen
    iz_yaz(tmp_path, istenen_ozet("baska-ses"), hashlib.sha256(SES_YENI).hexdigest())   # mp3 başka ses için üretilmişti
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    assert hata is None and len(cagri) == 1                                          # yeniden üretildi, isabet sayılmadı


KILL_KOSUCU = r"""
import hashlib, os, signal, sys, pathlib
sys.path.insert(0, sys.argv[1])
import tts_cartesia
sayac, kill = pathlib.Path(sys.argv[2]), int(sys.argv[3])
YENI = b"YENI-SES" * 200
durum = {"sentez": False, "i": 0}

def sentez(*a, **k):
    sayac.write_text(str(int(sayac.read_text() or 0) + 1) if sayac.exists() else "1")
    durum["sentez"] = True
    return YENI

def nokta():
    if durum["sentez"]:
        if durum["i"] == kill:
            os.kill(os.getpid(), signal.SIGKILL)
        durum["i"] += 1

tts_cartesia.sentez = sentez
g_fsync, g_replace, g_wt, g_unlink = os.fsync, os.replace, pathlib.Path.write_text, pathlib.Path.unlink
os.fsync = lambda fd: (nokta(), g_fsync(fd))[1]
os.replace = lambda a, b: (nokta(), g_replace(a, b))[1]
pathlib.Path.write_text = lambda self, *a, **k: (nokta(), g_wt(self, *a, **k))[1]
pathlib.Path.unlink = lambda self, *a, **k: (nokta(), g_unlink(self, *a, **k))[1]
sys.argv = ["tts_cartesia.py", "vamp", "--voice", "v"]
tts_cartesia.main()
"""


@pytest.mark.parametrize("onceki", ["yok", "bizim_sha", "bizim_eski_bicim"])
def test_sigkill_her_adimda_ucret_tekrar_odenmez(tmp_path, onceki):
    """Sentezden sonra her dosya adımından önce SIGKILL: sonraki koşu tutarlı bitirir; iz/tmp varsa ücretsiz."""
    yeni = b"YENI-SES" * 200
    for k in range(0, 40):
        d = tmp_path / f"k{k}"
        kok = d / "isler" / "vamp" / "ses" / "anlatim"
        kok.mkdir(parents=True)
        (d / "isler" / "vamp" / "metin.txt").write_text("Hello there.")
        eski = b"ESKI-BIZIM" * 50
        if onceki != "yok":
            (kok / "ham.mp3").write_bytes(eski)
            meta = {"metin_sha": "eski-ayar"}
            if onceki == "bizim_sha":
                meta["mp3_sha256"] = hashlib.sha256(eski).hexdigest()
            (kok / "ham.json").write_text(json.dumps(meta))
        env = {**os.environ, "MOTOR_ISLER": str(d / "isler")}
        calis = lambda kill: subprocess.run([sys.executable, "-c", KILL_KOSUCU, str(BIN), str(d / "sayac"), str(kill)],
                                            capture_output=True, text=True, env=env)
        r1 = calis(k)
        sayac = lambda: int((d / "sayac").read_text()) if (d / "sayac").exists() else 0
        if r1.returncode == 0:
            assert sayac() == 1 and k > 3, k                     # tüm adımlar bitti: daha ileri k yok
            break
        assert r1.returncode == -9, (k, r1.stderr[-400:])
        c1 = sayac()
        odenmis = (kok / "ham.uretiliyor").exists() or (kok / "ham.mp3").exists() and (kok / "ham.mp3").read_bytes() == yeni
        r2 = calis(10 ** 6)
        assert r2.returncode == 0, (k, r2.stderr[-600:])
        beklenen = c1 if odenmis else c1 + 1
        assert sayac() == beklenen, (k, odenmis, c1, sayac())
        assert sayac() <= 2
        assert (kok / "ham.mp3").read_bytes() == yeni
        m = json.loads((kok / "ham.json").read_text())
        assert m["mp3_sha256"] == hashlib.sha256(yeni).hexdigest() and m["metin_sha"] != "eski-ayar"
        assert sorted(p.name for p in kok.iterdir()) == ["ham.json", "ham.mp3"], (k, sorted(p.name for p in kok.iterdir()))
    else:
        pytest.fail("koşu 40 adımda bitmedi")
@pytest.mark.parametrize("meta_durumu", ["yok", "bozuk", "sha_tutmuyor"])
def test_elle_konmus_mp3_iz_yoksa_ezilmez(monkeypatch, tmp_path, meta_durumu):
    d = hazirla(tmp_path, mp3=True)
    if meta_durumu == "bozuk":
        (ham(tmp_path) / "ham.json").write_text("{bozuk")
    elif meta_durumu == "sha_tutmuyor":
        (ham(tmp_path) / "ham.json").write_text(json.dumps({"metin_sha": "x", "mp3_sha256": "0" * 64}))
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    assert isinstance(hata, str) and "--force" in hata and cagri == []
    assert (ham(tmp_path) / "ham.mp3").read_bytes() == b"ESKI-SES"


def test_eski_bicim_meta_gecerli_sayilir(monkeypatch, tmp_path):
    ozet = {"metin_sha": hashlib.sha256(b"Hello there.").hexdigest()[:16], "ses": "v", "model": "sonic-3.6",
            "speed": None, "emotion": None}
    hazirla(tmp_path, ozet=ozet)
    sys.path.insert(0, str(BIN))
    import tts_cartesia
    ozet.update(model=tts_cartesia.AYAR.get("model", "sonic-3.6"), speed=tts_cartesia.AYAR.get("speed"),
                emotion=tts_cartesia.AYAR.get("emotion"))
    (ham(tmp_path) / "ham.json").write_text(json.dumps(ozet))
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")
    assert hata is None and cagri == []


def test_onbellek_dali_bekleyen_odenmis_sesi_silmez_ve_b_ye_donunce_ucretsiz_tamamlanir(monkeypatch, tmp_path):
    eski = b"ESKI-BIZIM" * 50
    hazirla(tmp_path, mp3=False)
    d = ham(tmp_path)
    (d / "ham.mp3").write_bytes(eski)
    (d / "ham.json").write_text(json.dumps({**istenen_ozet("v"), "mp3_sha256": hashlib.sha256(eski).hexdigest()}))   # A: geçerli
    (d / "ham.mp3.tmp").write_bytes(SES_YENI)                                      # B için ödenmiş ses bekliyor
    iz_yaz(tmp_path, istenen_ozet("baska"), hashlib.sha256(SES_YENI).hexdigest())
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "v")              # A istendi: önbellek isabeti
    assert hata is None and cagri == []
    assert (d / "ham.mp3.tmp").read_bytes() == SES_YENI and (d / "ham.uretiliyor").exists()
    assert (d / "ham.mp3").read_bytes() == eski
    cagri, hata = uret(monkeypatch, tmp_path, "vamp", "--voice", "baska")          # B'ye dönüldü: ücretsiz
    assert hata is None and cagri == []
    assert (d / "ham.mp3").read_bytes() == SES_YENI
    assert json.loads((d / "ham.json").read_text())["ses"] == "baska"
    assert sorted(p.name for p in d.iterdir()) == ["ham.json", "ham.mp3"]
