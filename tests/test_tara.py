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

BUGUN = dt.date(2026, 11, 22)

def test_tazelik_kapali():
    assert tara.tazelik_gunu(None, BUGUN, None) == 3650
    assert tara.tazelik_gunu("20181026", BUGUN, None) == (BUGUN - dt.date(2018, 10, 26)).days

def test_tazelik_acik():
    assert tara.tazelik_gunu(None, BUGUN, 4) is None
    assert tara.tazelik_gunu("20181026", BUGUN, 4) is None
    assert tara.tazelik_gunu("20261120", BUGUN, 4) == 2

def test_tarihsiz_ve_eski_video_puan_alir():
    for tarih in ("20181026", None):
        gun = max(tara.tazelik_gunu(tarih, BUGUN, None), 0)
        assert isinstance(tara.kume_puani(1, 1000 / max(gun, 0.5), 0, gun), float)

def test_varsayilan_disi_oyun_turu_zorunlu():
    with pytest.raises(SystemExit) as e: tara.sorgulari_uret(AYAR, RDR, None)
    assert "--tur" in str(e.value) and "gizem" in str(e.value)
    assert tara.sorgulari_uret(AYAR, oyun.oyun_bilgisi({}), None) == AYAR["tara"]["sorgular"]

def test_puan_formulu_ayni():
    assert tara.kume_puani(5, 200000, 2, 0) == 3 * 4 + 6 + 4 + 3

def test_islenen_yalniz_ayni_oyun(tmp_path, monkeypatch):
    (tmp_path / "islenen.jsonl").write_text(
        json.dumps({"video_idler": ["a"], "anahtar": ["x"]}) + "\n" +
        json.dumps({"video_idler": ["b"], "anahtar": ["y"], "oyun": {"ad": "Red Dead Redemption 2"}}) + "\n")
    monkeypatch.setenv("MOTOR_ISLENEN", str(tmp_path / "islenen.jsonl"))
    assert tara.islenenler()[0] == {"a"}
    assert tara.islenenler(RDR)[0] == {"b"}



GTA_YAZIMLARI = ["Grand Theft Auto VI", "GTA VI", "gta 6", "GTA6", "GTAVI", "Grand Theft Auto 6", "GTA-6"]

@pytest.mark.parametrize("ad", GTA_YAZIMLARI)
def test_gta_yazimlari_varsayilan_oyun(ad, tmp_path):
    o = oyun.oyun_bilgisi({"oyun": {"ad": ad}})
    assert o["ad"] == "GTA 6" and o["kisa_ad"] == "GTA 6"
    assert oyun.aday_kimligi(o, "bigfoot") == "bigfoot"
    assert oyun.kuyruk_dizini(o, tmp_path) == tmp_path
    assert tara.sorgulari_uret(AYAR, o, None) == AYAR["tara"]["sorgular"]

def test_gta_yazimi_yayinci_ve_takma_adlari_korur():
    o = oyun.oyun_bilgisi({"oyun": {"ad": "Grand Theft Auto VI", "yayinci": "Take-Two", "takma_adlar": ["GTA Six"]}})
    assert o["yayinci"] == "Take-Two" and o["takma_adlar"] == ["GTA VI", "GTA Six"]
    assert oyun.oyun_bilgisi({"oyun": {"ad": "GTA VI"}})["yayinci"] == "Rockstar Games"

def test_islenen_gta_yazimlari_ayni_oyun(tmp_path, monkeypatch):
    (tmp_path / "islenen.jsonl").write_text(
        json.dumps({"video_idler": ["a"], "anahtar": ["x"], "oyun": {"ad": "GTA 6"}}) + "\n" +
        json.dumps({"video_idler": ["c"], "anahtar": ["z"], "oyun": "Grand Theft Auto VI"}) + "\n" +
        json.dumps({"video_idler": ["b"], "anahtar": ["y"], "oyun": {"ad": "Red Dead Redemption 2"}}) + "\n")
    monkeypatch.setenv("MOTOR_ISLENEN", str(tmp_path / "islenen.jsonl"))
    gta = oyun.oyun_bilgisi({"oyun": {"ad": "Grand Theft Auto VI"}})
    assert tara.islenenler(gta)[0] == {"a", "c"}
    assert tara.islenenler()[0] == {"a", "c"}
    assert tara.islenenler(RDR)[0] == {"b"}

def test_tur_zorunlulugu_kisa_ada_gore():
    gta = oyun.oyun_bilgisi({"oyun": {"ad": "GTA VI"}})
    assert tara.sorgulari_uret(AYAR, gta, None)        # varsayılan: --tur şart değil


def test_video_kanal_kimligi():
    v = {"id": "a", "baslik": "B", "kanal": "K", "sure": 30.0, "izlenme": 5}
    d = {"channel_id": "UC123", "upload_date": "20260101", "uploader_id": "@k", "webpage_url": "https://y/a"}
    assert tara.video_kaydi({**v, "supheli": []}, d)["kanal_kimligi"] == "UC123"
    assert tara.video_kaydi({**v, "supheli": []}, {"upload_date": "20260101"})["kanal_kimligi"] is None
    k = tara.video_kaydi({**v, "supheli": []}, d)
    assert k["kanal"] == "K" and k["etiket"] == "@k" and k["url"] == "https://y/a" and k["tarih"] == "20260101"


def test_cikti_adi_saniyeli():
    import re
    ad = tara.cikti_zamani(dt.datetime(2026, 11, 22, 9, 5, 7))
    assert ad == "20261122-090507"
    assert re.fullmatch(r"\d{8}-\d{6}", tara.cikti_zamani())


def test_dakikalik_eski_dosya_saniyelinin_onunde_siralanmaz(tmp_path):
    import dogrula
    (tmp_path / "tarama-20261122-0905.jsonl").write_text("")
    (tmp_path / "tarama-20261122-090507.jsonl").write_text("")
    assert dogrula.son_tarama(tmp_path).name == "tarama-20261122-090507.jsonl"
    (tmp_path / "tarama-20261122-0906.jsonl").write_text("")   # daha geç dakikalık dosya
    assert dogrula.son_tarama(tmp_path).name == "tarama-20261122-0906.jsonl"


def test_gta_ham_ad_takma_adlara_eklenmez():
    """Resmi tam ad kancada kabul edilir, takma adlara eklenmez."""
    o = oyun.oyun_bilgisi({"oyun": {"ad": "Grand Theft Auto VI", "kisa_ad": "the"}})
    assert o["takma_adlar"] == ["GTA VI"]
    assert oyun.ilk_cumle_gecer(
        "There's a ghost in Grand Theft Auto VI at night.", o)[0] is True  # resmi tam ad kabul: kullanıcı kararı (26 Kas)
    assert oyun.ilk_cumle_gecer("There's a ghost in GTA 6 at night.", o)[0] is True


def test_etiketler_son_30_gun_ve_tarihsiz(monkeypatch, capsys):
    from subprocess import CompletedProcess

    bugun = dt.date.today()
    tarih = lambda gun: (bugun - dt.timedelta(days=gun)).strftime("%Y%m%d")
    cikti = "\n".join([
        f"{tarih(0)}\t#Oyun #Oyun #Konu #Kırmızı_2 #Kırmızı2 #{'a' * 39} #{'b' * 40}",
        f"{tarih(30)}\t#oyun #Konu",
        f"{tarih(31)}\t#Eski #Konu",
        f"{tarih(-1)}\t#Gelecek",
        "NA\t#Oyun #Tarihsiz",
    ])

    def sahte(cmd, zaman=180):
        assert cmd == ["yt-dlp", "ytsearch40:Oyun Konu", "--flat-playlist",
                       "--extractor-args", "youtube:approximate_date",
                       "--extractor-args", "youtubetab:approximate_date",
                       "--print", "%(upload_date)s\t%(title)s"]
        return CompletedProcess(cmd, 0, cikti, "")

    monkeypatch.setattr(tara, "calis", sahte)
    monkeypatch.setattr("sys.argv", ["tara.py", "--etiketler", "Oyun Konu"])
    tara.main()
    assert json.loads(capsys.readouterr().out) == [
        {"etiket": "#Oyun", "sayi": 3, "tarih_bilinmiyor": True},
        {"etiket": "#Konu", "sayi": 2},
        {"etiket": "#Kırmızı2", "sayi": 1},
        {"etiket": "#" + "a" * 39, "sayi": 1},
        {"etiket": "#Tarihsiz", "sayi": 1, "tarih_bilinmiyor": True},
    ]


def test_etiketler_ag_hatasinda_bos(monkeypatch, capsys):
    from subprocess import CompletedProcess, TimeoutExpired

    monkeypatch.setattr("sys.argv", ["tara.py", "--etiketler", "Oyun"])
    monkeypatch.setattr(tara, "calis", lambda cmd, **_: CompletedProcess(cmd, 1, "NA\t#Eksik\n", "network error"))
    tara.main()
    assert json.loads(capsys.readouterr().out) == []

    def zaman_asimi(cmd, **_):
        raise TimeoutExpired(cmd, 1)

    monkeypatch.setattr(tara, "calis", zaman_asimi)
    tara.main()
    assert json.loads(capsys.readouterr().out) == []
