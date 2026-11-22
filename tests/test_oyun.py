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
])
def test_ilk_cumle_gta(metin, beklenen):
    assert oyun.ilk_cumle_gecer(metin, oyun.oyun_bilgisi({}))[0] is beklenen

def test_ilk_cumle_baska_oyun():
    assert oyun.ilk_cumle_gecer("There's a vampire in Red Dead Redemption 2, at night.", RDR)[0]
    assert oyun.ilk_cumle_gecer("There's a vampire in RDR2. Yes.", RDR)[0]
    assert not oyun.ilk_cumle_gecer("There's a vampire in GTA 6. Yes.", RDR)[0]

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
    assert oyun.kuyruk_koku() == Path(oyun.__file__).resolve().parent.parent / "kuyruk"
