import pytest, oyun
from pathlib import Path
RDR = {"ad": "Red Dead Redemption 2", "kisa_ad": "RDR2", "takma_adlar": ["RDR 2"], "yayinci": "Rockstar Games"}

def test_varsayilan_gta():
    o = oyun.oyun_bilgisi({})
    assert o["ad"] == "GTA 6" and oyun.aday_kimligi(o, "bigfoot-sasquatch") == "bigfoot-sasquatch"
    assert oyun.ust_baslik("Bigfoot", o) == "BIGFOOT IN GTA 6?"
    assert oyun.uyari_notu(o).startswith("Not affiliated with Rockstar Games.")

@pytest.mark.parametrize("metin,beklenen", [
    ("There's a Bigfoot in GTA 6, but you pass out first. More.", True),
    ("There's a Bigfoot in GTA6. More.", True),
    ("There's a Bigfoot in GTA VI. More.", True),
    ("There's a Bigfoot in gta 6. More.", False),          # harf duyarlı: bugünkü kural
    ("There's a Bigfoot here. It is in GTA 6.", False),     # yalnız ilk cümle
    ("There's a UFO in Grand Theft Auto VI, look.", True),  # eskiden False
    ("There's a UFO in grand theft auto vi, look.", False),
    ("There's a UFO in Grand Theft Auto 6, look.", False),
    ("There's a UFO in GTA, look.", False),
    ("There's a UFO in Rockstar, look.", False),
    ("There's a UFO in GTA 6", True),
])
def test_ilk_cumle_gta(metin, beklenen):
    assert oyun.ilk_cumle_gecer(metin, oyun.oyun_bilgisi({}))[0] is beklenen

def test_ilk_cumle_baska_oyun():
    o = oyun.oyun_bilgisi({"oyun": {"ad": "Red Dead Redemption 2", "kisa_ad": "RDR2"}})
    assert oyun.ilk_cumle_gecer("There's a vampire in Red Dead Redemption 2, at night.", o)[0]
    assert oyun.ilk_cumle_gecer("There's a vampire in RDR2. Yes.", o)[0]
    assert not oyun.ilk_cumle_gecer("There's a vampire in GTA 6. Yes.", o)[0]
    assert not oyun.ilk_cumle_gecer("There's a UFO in Grand Theft Auto VI, look.", o)[0]

@pytest.mark.parametrize("ad,cumle", [
    ("S.T.A.L.K.E.R. 2", "There's a ghost in S.T.A.L.K.E.R. 2, near the swamp. More."),
    ("Baldur's Gate 3", "There's a cow in Baldur’s Gate 3, and it talks. More."),
    ("Pokémon Legends: Z-A", "There's a ghost girl in Pokémon Legends: Z-A, again. More."),
])
def test_ozel_karakterli_adlar(ad, cumle):
    o = oyun.oyun_bilgisi({"oyun": {"ad": ad}})
    assert oyun.ilk_cumle_gecer(cumle, o)[0]
    assert oyun.kisa(ad)                                    # boş değil

def test_kisa_ve_kimlik():
    assert oyun.kisa("Pokémon Legends: Z-A") == "pokemon-legends-z-a"
    with pytest.raises(ValueError): oyun.kisa("!!!")
    with pytest.raises(ValueError): oyun.oyun_bilgisi({"oyun": {"ad": " "}})
    assert oyun.aday_kimligi(RDR, "vampire") == "red-dead-redemption-2--vampire"

def test_bant_ve_not():
    assert oyun.ust_baslik("vampire", RDR) == "VAMPIRE IN RDR2?"
    assert oyun.bant_gecer("VAMPIRE IN RDR2?", RDR) and not oyun.bant_gecer("VAMPIRE IN GTA 6?", RDR)
    assert not oyun.bant_gecer(None, RDR)
    assert "developer or publisher" in oyun.uyari_notu({"ad": "X", "yayinci": None})

def test_kuyruk_dizini(tmp_path):
    assert oyun.kuyruk_dizini("bigfoot-sasquatch", tmp_path) == tmp_path
    assert oyun.kuyruk_dizini("red-dead-redemption-2--vampire", tmp_path) == tmp_path / "red-dead-redemption-2"
    assert oyun.kuyruk_dizini(RDR, tmp_path) == tmp_path / "red-dead-redemption-2"


def test_kuyruk_dizini_gecersiz_onek(tmp_path):
    for kotu in ("../x--y", "Büyük--x", "a/b--x", "--x"):
        with pytest.raises(ValueError): oyun.kuyruk_dizini(kotu, tmp_path)
    assert oyun.kuyruk_dizini("rdr2--x", tmp_path) == tmp_path / "rdr2"

def test_oyun_bilgisi_nesne_olmayan_ve_kisa_uretilemeyen():
    with pytest.raises(ValueError): oyun.oyun_bilgisi({"oyun": "RDR2"})
    with pytest.raises(ValueError): oyun.oyun_bilgisi({"oyun": {"ad": "原神"}})

def test_kuyruk_koku_env_ve_varsayilan(monkeypatch, tmp_path):
    monkeypatch.setenv("MOTOR_KUYRUK", str(tmp_path))
    assert oyun.kuyruk_koku() == tmp_path
    monkeypatch.delenv("MOTOR_KUYRUK")
    assert oyun.kuyruk_koku() == Path(oyun.__file__).resolve().parent.parent / "kanallar/easter-egg-lab/kuyruk"

def test_ad_tek_bosluk_ya_da_satir_sonu_esler_seri_esleme():
    """Sözcükler arası en çok TEK boşluk (\\s?): daha geniş eşleşme GTA 6 kuralını gevşetir."""
    o = oyun.oyun_bilgisi({"oyun": {"ad": "S.T.A.L.K.E.R. 2"}})
    for cumle in ("There's a ghost in S.T.A.L.K.E.R. 2, near the swamp. More.",
                  "There's a ghost in S.T.A.L.K.E.R.\n2, near the swamp. More."):
        gecer, ilk = oyun.ilk_cumle_gecer(cumle, o)
        assert gecer and ilk.endswith("swamp.")             # ad içinde bölünmedi
    assert not oyun.ilk_cumle_gecer("There's a ghost in S.T.A.L.K.E.R.  2, near the swamp. More.", o)[0]

def test_gta_deseni_baska_yonden_gevsemedi():
    o = oyun.oyun_bilgisi({})
    for iyi in ("A Bigfoot in GTA 6. More.", "A Bigfoot in GTA6. More.", "A Bigfoot in GTA\n6. More."):
        assert oyun.ilk_cumle_gecer(iyi, o)[0], iyi
    assert not oyun.ilk_cumle_gecer("A Bigfoot in GTA  6. More.", o)[0]   # iki boşluk geçmez (base davranışı)
    assert not oyun.ilk_cumle_gecer("A Bigfoot in gta 6. More.", o)[0]   # harf duyarlı
    assert not oyun.ilk_cumle_gecer("A Bigfoot in XGTA 6. More.", o)[0]  # sözcük sınırlı
    assert not oyun.ilk_cumle_gecer("A Bigfoot in GTA 66. More.", o)[0]

def test_bant_kesme_isareti_esdeger():
    o = oyun.oyun_bilgisi({"oyun": {"ad": "Baldur's Gate 3"}})
    assert oyun.bant_gecer("COW IN BALDUR’S GATE 3?", o)
    o2 = oyun.oyun_bilgisi({"oyun": {"ad": "Baldur’s Gate 3"}})
    assert oyun.bant_gecer("COW IN BALDUR'S GATE 3?", o2)

def test_bant_harf_duyarli():
    g = oyun.oyun_bilgisi({})
    assert oyun.bant_gecer("BIGFOOT IN GTA 6?", g)
    assert not oyun.bant_gecer("bigfoot in gta 6?", g)


# --- is_oyunu: işin oyununu çözen tek yer (is.json > ayar.oyun > varsayılan)
def test_is_oyunu_onceligi(tmp_path):
    assert oyun.is_oyunu(tmp_path, {})["ad"] == "GTA 6"                       # ikisi de yok: varsayılan
    assert oyun.is_oyunu(tmp_path, {"oyun": RDR})["ad"] == "Red Dead Redemption 2"   # ayar > varsayılan
    (tmp_path / "is.json").write_text('{"aday": "x", "oyun": {"ad": "Cyberpunk 2077"}, "tur": null}')
    assert oyun.is_oyunu(tmp_path, {"oyun": RDR})["ad"] == "Cyberpunk 2077"   # is.json > ayar
    assert oyun.is_oyunu(tmp_path, {})["kisa_ad"] == "Cyberpunk 2077"
    (tmp_path / "is.json").write_text('{"aday": "x", "tur": "gizem"}')           # is.json'da oyun yoksa ayar geçerli
    assert oyun.is_oyunu(tmp_path, {"oyun": RDR})["ad"] == "Red Dead Redemption 2"


def test_is_oyunu_bozuk_is_json(tmp_path):
    (tmp_path / "is.json").write_text("{bozuk")
    with pytest.raises(ValueError, match="is.json"): oyun.is_oyunu(tmp_path, {})
    (tmp_path / "is.json").write_text('["liste"]')
    with pytest.raises(ValueError, match="is.json"): oyun.is_oyunu(tmp_path, {})
    (tmp_path / "is.json").write_text('{"oyun": "RDR2"}')
    with pytest.raises(ValueError): oyun.is_oyunu(tmp_path, {})


def test_kok_cozumleyicileri(monkeypatch, tmp_path):
    depo = Path(oyun.__file__).resolve().parent.parent / "kanallar/easter-egg-lab"
    for ad, f, varsayilan in (("MOTOR_ISLER", oyun.isler_koku, depo / "isler"),
                              ("MOTOR_INCELEME", oyun.inceleme_koku, depo / "inceleme"),
                              ("MOTOR_ISLENEN", oyun.islenen_yolu, depo / "islenen.jsonl"),
                              ("MOTOR_KESIF", oyun.kesif_koku, depo / "kesif"),
                              ("MOTOR_IZIN", oyun.izin_koku, depo / "izin"),
                              ("MOTOR_MARKA", oyun.marka_koku, depo / "marka")):
        monkeypatch.delenv(ad, raising=False)
        assert f() == varsayilan
        monkeypatch.setenv(ad, "")
        assert f() == varsayilan                           # boş değer = tanımsız
        monkeypatch.setenv(ad, str(tmp_path / "x"))
        assert f() == tmp_path / "x"


@pytest.mark.parametrize("girdi,ortam", [
    ("isler/ornek/is.json", "MOTOR_ISLER"),
    ("inceleme/paket/video.mp4", "MOTOR_INCELEME"),
    ("kesif/k-ornek.json", "MOTOR_KESIF"),
    ("kuyruk/rdr2/onaylanan.jsonl", "MOTOR_KUYRUK"),
    ("islenen.jsonl", "MOTOR_ISLENEN"),
    ("izin/izinler.jsonl", "MOTOR_IZIN"),
])
def test_eel_eski_veride_durur_ve_yalniz_ilgili_gecersiz_kilma_atlar(tmp_path, monkeypatch, girdi, ortam):
    monkeypatch.setattr(oyun, "_DEPO", tmp_path)
    eski = tmp_path / girdi
    eski.parent.mkdir(parents=True, exist_ok=True)
    eski.write_text("veri")
    monkeypatch.setenv(ortam, "")
    monkeypatch.setenv("MOTOR_MARKA", str(tmp_path / "gecici-marka"))
    with pytest.raises(SystemExit, match="EEL verisi eski konumda.*--kuru.*--uygula"):
        oyun.eel_verisini_denetle()
    monkeypatch.setenv(ortam, str(tmp_path / "gecici"))
    oyun.eel_verisini_denetle()


def test_eel_iki_konumda_durur_ve_temiz_yeni_duzen_acilir(tmp_path, monkeypatch):
    monkeypatch.setattr(oyun, "_DEPO", tmp_path)
    for girdi in ("kuyruk/ONAY.md", "izin/SABLON.md", "kanallar/easter-egg-lab/inceleme/paket.json"):
        yol = tmp_path / girdi
        yol.parent.mkdir(parents=True, exist_ok=True)
        yol.touch()
    oyun.eel_verisini_denetle()
    (tmp_path / "kuyruk/onaylanan.jsonl").touch()
    with pytest.raises(SystemExit, match="EEL verisi iki konumda"):
        oyun.eel_verisini_denetle()


@pytest.mark.parametrize("durum", ["uygulanıyor", "geri alınıyor"])
def test_eel_yarim_tasimada_yeni_duzen_acilmaz(tmp_path, monkeypatch, durum):
    import json

    monkeypatch.setattr(oyun, "_DEPO", tmp_path)
    kanal = tmp_path / "kanallar/easter-egg-lab"
    kanal.mkdir(parents=True)
    bildirim = kanal / ".tasima.json"
    bildirim.write_text(json.dumps({"durum": durum}))
    with pytest.raises(SystemExit, match="EEL taşıması yarım kaldı.*--geri"):
        oyun.eel_verisini_denetle()
    bildirim.write_text(json.dumps({"durum": "tamamlandı"}))
    oyun.eel_verisini_denetle()


def test_eel_kanal_dizini_bag_ise_varsayilan_kok_acilmaz(tmp_path, monkeypatch):
    monkeypatch.setattr(oyun, "_DEPO", tmp_path)
    dis = tmp_path / "dis"
    dis.mkdir()
    (tmp_path / "kanallar").symlink_to(dis, target_is_directory=True)
    with pytest.raises(SystemExit, match="EEL kökü.*sembolik bağ"):
        oyun.eel_verisini_denetle()


def _kimlik(*args):
    import subprocess, sys
    betik = Path(__file__).resolve().parent.parent / "bin" / "oyun.py"
    return subprocess.run([sys.executable, str(betik), "kimlik", *args], capture_output=True, text=True)


def test_kimlik_komutu():
    import json
    r = _kimlik("--oyun", "Red Dead Redemption 2", "--konu", "The Ghost Train")
    assert r.returncode == 0, r.stderr
    d = json.loads(r.stdout)
    assert d["oyun_slug"] == "red-dead-redemption-2" and d["varsayilan"] is False
    assert d["aday"] == "red-dead-redemption-2--the-ghost-train"
    assert d["kuyruk_dizini"].endswith("/red-dead-redemption-2")
    r = _kimlik("--oyun", "Grand Theft Auto VI", "--konu", "Bigfoot")
    d = json.loads(r.stdout)
    assert d["aday"] == "bigfoot" and d["varsayilan"] is True and d["oyun_slug"] == "gta-6"
    r = _kimlik("--oyun", "Grand Theft Auto VI")
    assert "aday" not in json.loads(r.stdout)
    for args in (("--oyun", "!!!"), ("--oyun", "GTA 6", "--konu", "!!!")):
        r = _kimlik(*args)
        assert r.returncode == 1 and "Traceback" not in r.stderr and r.stderr.strip()
