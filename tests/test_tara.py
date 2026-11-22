import datetime as dt, json, pathlib, pytest, tara, oyun
AYAR = json.loads((pathlib.Path(__file__).parents[1] / "ayar.json").read_text())
RDR = oyun.oyun_bilgisi({"oyun": {"ad": "Red Dead Redemption 2", "kisa_ad": "RDR2"}})

def test_tursuz_bugunku_sorgular():
    assert tara.sorgulari_uret(AYAR, oyun.oyun_bilgisi({}), None) == AYAR["tara"]["sorgular"]

def test_turlu_sorgular():
    s = tara.sorgulari_uret(AYAR, RDR, "gizem")
    assert s and all(x.startswith("Red Dead Redemption 2 ") for x in s)

@pytest.mark.parametrize("tur", ["ipucu", "hikaye", "yok-boyle-tur"])
def test_uretilemeyen_tur(tur):
    with pytest.raises(SystemExit): tara.sorgulari_uret(AYAR, RDR, tur)

def test_dolgu_oyun_adini_icerir():
    assert {"red", "dead", "redemption", "rdr2"} <= tara.dolgu(RDR)

def test_dolgu_varsayilani_degistirmez():
    tara.dolgu(RDR)
    assert "redemption" not in tara.DOLGU

def test_anahtar_dolgu_parametresi():
    assert "redemption" in tara.anahtar("Redemption secret ghost")
    assert "redemption" not in tara.anahtar("Redemption secret ghost", tara.dolgu(RDR))

def test_gun_farki_tarihsiz():
    assert tara.gun_farki(None, dt.date(2026, 11, 22)) is None
    assert tara.gun_farki("20181026", dt.date(2026, 11, 22)) > 2900

def test_katalog_bicimi():
    for k, t in AYAR["turler"].items():
        assert t["ad"] and t["aciklama"] and isinstance(t["uretilebilir"], bool)
        assert bool(t.get("sorgular")) == t["uretilebilir"]

def test_puan_cok_eski_ve_tarihsiz_video_cokmez():
    bugun = dt.date(2026, 11, 22)
    for tarih in ("20181026", None):
        gun = tara.gun_farki(tarih, bugun)
        gun = 3650 if gun is None else max(gun, 0)
        p = tara.kume_puani(1, 1000 / max(gun, 0.5), 0, gun)
        assert isinstance(p, float) and p == pytest.approx(3 + 1000 / gun / 20000 + 0)

def test_puan_formulu_ayni():
    assert tara.kume_puani(5, 200000, 2, 0) == 3 * 4 + 6 + 4 + 3

def test_islenen_yalniz_ayni_oyun(tmp_path, monkeypatch):
    (tmp_path / "islenen.jsonl").write_text(
        json.dumps({"video_idler": ["a"], "anahtar": ["x"]}) + "\n" +
        json.dumps({"video_idler": ["b"], "anahtar": ["y"], "oyun": {"ad": "Red Dead Redemption 2"}}) + "\n")
    monkeypatch.setattr(tara, "MOTOR", tmp_path)
    assert tara.islenenler()[0] == {"a"}
    assert tara.islenenler(RDR)[0] == {"b"}
