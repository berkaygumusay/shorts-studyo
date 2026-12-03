import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

import ocr_metin_denetle as denetim


ICERIDE = (0.2, 0.2, 0.5, 0.05)
DISARIDA = (0.2, 0.74, 0.5, 0.04)
ROZET = (0.2, 0.81, 0.5, 0.04)


@pytest.fixture
def girdiler(tmp_path, monkeypatch):
    video = tmp_path / "final.mp4"
    (tmp_path / "cover.jpg").touch()
    lines = tmp_path / "lines.json"
    lines.write_text(json.dumps({
        "dur": 8, "fade": {"t0": 4, "t1": 6},
        "lines": [
            {"text": "Öykü başlar.", "t0": 0.2, "t1": 2},
            {"text": "Straße, ikinci kısım burada başlıyor", "t0": 2, "t1": 4},
        ],
    }))
    kanal = tmp_path / "kanal.json"
    kanal.write_text(json.dumps({
        "kapanis_kunyesi": "Gece Sinyali", "ad": "Kayıt Odası", "kullanici_adi": "@aydefteri",
        "program_adi": "Günün Programı", "profil": {
            "kare": {"w": 1000, "h": 2000}, "metin": {"x0": 100, "x1": 900, "y0": 300, "y1": 1500},
            "rozet": {"x0": 100, "x1": 900, "y0": 1600, "y1": 1800},
        },
    }))
    izinli = tmp_path / "izinli.json"
    izinli.write_text(json.dumps(["KAPAK BAŞLIĞI", "İstanbul"]))
    cagrilar = []

    def kare(kaynak, zaman, hedef, boyut=1080):
        cagrilar.append((kaynak.name, zaman))
        hedef.touch()

    def video_kareleri(kaynak, secilen, dizin, boyut=1080):
        yollar = [dizin / f"{i}.jpg" for i in secilen]
        for i, yol in zip(secilen, yollar):
            kare(kaynak, i / 30, yol)
        return yollar

    monkeypatch.setattr(denetim, "kare_cikar", kare)
    monkeypatch.setattr(denetim, "video_bilgisi", lambda _: (8, [i / 30 for i in range(240)]), raising=False)
    monkeypatch.setattr(denetim, "kare_pikselleri", lambda _, adet: [None] * adet, raising=False)
    monkeypatch.setattr(denetim, "piksel_farki_var", lambda *_: False, raising=False)
    monkeypatch.setattr(denetim, "video_kareleri_cikar", video_kareleri, raising=False)
    monkeypatch.setattr("secrets.randbelow", lambda _: 0)
    return [str(video), str(lines), "--izinli", str(izinli), "--kanal", str(kanal)], cagrilar


def okuma(monkeypatch, *degisiklikler):
    satirlar = {
        15: [(0.91, "ÖYKU\u0308 — BAŞLAR!", ICERIDE)],
        30: [(0.9, "GUNUN PROGRAMI", ROZET)],
        60: [(0.88, "kısım", (0.2, 0.27, 0.5, 0.05)), (0.5, "STRASSE ikinci", ICERIDE)],
        90: [(0.88, "burada başlıyor", ICERIDE)],
        210: [(0.9, "Gece Sinyali ©", ICERIDE)],
        "kapak": [(0.92, "kapak başlığı", ICERIDE), (0.29, "ab", DISARIDA)],
    }
    satirlar.update(degisiklikler)
    monkeypatch.setattr(denetim, "kareleri_oku", lambda resimler, **_: [
        (resim, guven, metin, kutu) for resim in resimler
        for guven, metin, kutu in satirlar.get(int(resim.stem) if resim.stem.isdecimal() else resim.stem, [])
    ])


@pytest.mark.parametrize("bir,iki", [
    ("İstanbul,  IŞIK!", "istanbul isik"),
    ("ÖYKU\u0308 · Çeşme", "oyku cesme"),
    ("Straße  Güzel", "strasse guzel"),
    ("Don’t — stop!", "don't stop"),
])
def test_normalizasyon(bir, iki):
    assert denetim.sozcukler(bir) == denetim.sozcukler(iki)


@pytest.mark.parametrize("beklenen,okunan,gecti", [
    ("Bohemian Rhapsody'nin", "ＢＯＨＥＭＩＡＮ  RHAPSODY’NIN", True),
    ("IŞIK, hikâye; ÇAĞ", "isik hikaye cag", True),
    ("geliyor", "gelmiyor", False),
    ("gelecek", "gelmeyecek", False),
    ("yapmamış", "YAPMAMIS", True),
    ("değil", "degil", False),
    ("değildi", "degildi", False),
    ("hiç", "hic", False),
    ("değil, yok, hiç", "DEĞİL YOK HİÇ", True),
    ("ürün A01L", "ürün AOll", False),
])
def test_turkce_normalizasyon_birebir_ve_olumsuzlugu_korur(beklenen, okunan, gecti):
    sonuc = denetim.denetle([(0, 0.9, okunan, ICERIDE)], {0: 0}, [beklenen], {"metin": (0, 0, 1, 1)},
                            [], dil="tr")
    assert (not sonuc) is gecti


def test_tum_video_ve_kapak_orneklenir(girdiler, monkeypatch, capsys):
    argv, cagrilar = girdiler
    okuma(monkeypatch)
    assert denetim.main(argv) == 0
    rapor = json.loads(capsys.readouterr().out)
    assert rapor == {"gecti": True, "nedenler": [], "kare_sayisi": 82,
                     "dusuk_guven_sayisi": 1, "sure_sn": pytest.approx(0, abs=2)}
    assert cagrilar == [("final.mp4", i / 10) for i in range(80)] + [("final.mp4", 239 / 30), ("cover.jpg", 0)]


def test_rastgele_baslangic_ornek_karelerini_kaydirir(girdiler, monkeypatch):
    argv, cagrilar = girdiler
    monkeypatch.setattr("secrets.randbelow", lambda _: 40_000)
    okuma(monkeypatch)
    denetim.main(argv)
    assert cagrilar[:4] == [("final.mp4", t) for t in (0, 2 / 30, 5 / 30, 8 / 30)]


def test_piksel_farki_planlanmamis_ara_kareleri_ocr_listesine_eklemez(girdiler, monkeypatch, capsys):
    monkeypatch.setattr(denetim, "piksel_farki_var", lambda *_: True, raising=False)
    okuma(monkeypatch, (136, [(0.9, "REKLAM", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 0
    rapor = json.loads(capsys.readouterr().out)
    assert rapor["kare_sayisi"] == 82


def test_kisa_cumle_orneksiz_kalmaz(girdiler, monkeypatch, capsys):
    argv, cagrilar = girdiler
    yol = Path(argv[1])
    zamanlama = json.loads(yol.read_text())
    zamanlama["lines"][0].update(t0=0.14, t1=0.19)
    yol.write_text(json.dumps(zamanlama))
    okuma(monkeypatch, (0, [(0.9, "Günün Programı", ICERIDE)]), (5, [(0.9, "Öykü başlar", ICERIDE)]))
    assert denetim.main(argv) == 0
    assert ("final.mp4", 5 / 30) in cagrilar
    assert json.loads(capsys.readouterr().out)["kare_sayisi"] == 83


@pytest.mark.parametrize("guven", [0.3, 0.4, 0.5, 0.9])
def test_cumle_araligi_disinda_onaysiz_ve_alan_disi_yazi(girdiler, monkeypatch, capsys, guven):
    okuma(monkeypatch, (135, [(guven, "İkinci: REKLAM! reklam", DISARIDA)]))
    assert denetim.main(girdiler[0]) == 1
    onaysiz, alan = json.loads(capsys.readouterr().out)["nedenler"]
    assert onaysiz["tur"] == "onaysiz"
    assert onaysiz["t"] == 4.5
    assert onaysiz["metin"] == "İkinci: REKLAM! reklam"
    assert ("belirsiz" in onaysiz["ayrinti"].lower()) == (guven < 0.5)
    assert alan["tur"] == "alan_disi"


@pytest.mark.parametrize("beklenen,okunan", [
    ("the vault was opened", "the vault was not opened"),
    ("the vault was opened", "the vault opened was"),
    ("the vault was opened", "the opened"),
    ("the vault was opened", "the vault was opened opened"),
    ("billion", "million"),
    ("millions", "billions"),
    ("thousands", "thousends"),
    ("couldn't", "couldnxt"),
    ("million", "zillion"),
    ("nothing", "northing"),
    ("12345", "12346"),
    ("is", "15"),
    ("O15", "O1S"),
    ("L10N", "LTON"),
    ("kısım", "ksım"),
    ("the İstanbul vault", "Istanbl the vault"),
    ("vault", "vaults"),
    ("işaret 12345", "12346"),
    ("işaret", "5saret"),
])
def test_izinli_ifadeye_bitisik_hizalanmayan_satir_reddedilir(beklenen, okunan):
    nedenler = denetim.denetle([(0, 0.9, okunan, ICERIDE)], {0: 0}, [beklenen], {"metin": (0, 0, 1, 1)}, [])
    assert [neden["metin"] for neden in nedenler if neden["tur"] == "onaysiz"] == [okunan]


@pytest.mark.parametrize("beklenen,okunan", [
    ("The İstanbul television towers", "Istanbl televison"),
    ("Don’t stop", "dont stop"),
    ("ürün A01L", "aO1l"),
    ("ürün A01L", "a0ll"),
    ("işaret 12345", "12345"),
])
def test_izinli_ifadenin_bitisik_parcasi_kabul_edilir(beklenen, okunan):
    assert denetim.denetle([(0, 0.9, okunan, ICERIDE)], {0: 0}, [beklenen], {"metin": (0, 0, 1, 1)}, []) == []


@pytest.mark.parametrize("kanaldan", [True, False])
def test_turkce_olumsuzluk_bulanik_eslesmez(girdiler, monkeypatch, capsys, kanaldan):
    argv, _ = girdiler
    izinli = Path(argv[3])
    izinli.write_text(json.dumps(["Kapak başlığı", "geliyor"]))
    if kanaldan:
        yol = Path(argv[-1])
        kanal = json.loads(yol.read_text())
        yol.write_text(json.dumps({**kanal, "dil": "tr"}))
    else:
        argv += ["--dil", "tr"]
    okuma(monkeypatch, (30, [(0.9, "Günün Programı", ROZET)]),
          (135, [(0.9, "gelmiyor", ICERIDE)]))
    assert denetim.main(argv) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert (neden["tur"], neden["metin"]) == ("onaysiz", "gelmiyor")


@pytest.mark.parametrize("satirlar", [["Öykü başlar", "İkinci kısım"], ["Öykü", "İkinci"]])
def test_ayni_karede_farkli_cumlelerden_parcalar_reddedilir(girdiler, monkeypatch, capsys, satirlar):
    okuma(monkeypatch, (135, [(0.9, satirlar[1], (0.2, 0.3, 0.5, 0.05)), (0.9, satirlar[0], ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert (neden["tur"], neden["ayrinti"], neden["metin"]) == (
        "onaysiz", "Farklı cümlelerden birleşik yazı", " ".join(satirlar))


def test_tek_ocr_satirinda_farkli_cumlelerden_parcalar_reddedilir(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, (135, [(0.9, "Öykü ikinci", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["ayrinti"] == "Farklı cümlelerden birleşik yazı"


def test_ayri_bolgelerdeki_marka_ve_anlatim_birlikte_kabul_edilir(girdiler, monkeypatch):
    okuma(monkeypatch, (15, [(0.9, "Öykü başlar", ICERIDE), (0.9, "Günün", ROZET),
                             (0.9, "Programı", (0.2, 0.86, 0.5, 0.03))]), (30, []),
          (210, [(0.9, "Gece Sinyali", ICERIDE), (0.9, "Günün Programı", ROZET)]))
    assert denetim.main(girdiler[0]) == 0


def test_onayli_cumlenin_markayla_ortak_satiri_anlatimdan_silinmez(girdiler, monkeypatch):
    argv, _ = girdiler
    yol = Path(argv[-1])
    kanal = json.loads(yol.read_text())
    yol.write_text(json.dumps({**kanal, "kunye_satirlari": ["Öykü"]}))
    okuma(monkeypatch, (15, [(0.9, "başlar", (0.5, 0.2, 0.2, 0.05)),
                            (0.9, "Öykü", (0.2, 0.2, 0.2, 0.05))]))
    assert denetim.main(argv) == 0


def test_anlatimla_cakisan_satir_marka_olarak_ayrilmaz(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, (135, [(0.9, "Öykü başlar", ICERIDE), (0.9, "Günün Programı", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "onaysiz"


@pytest.mark.parametrize("kutu,turler", [(ICERIDE, ["onaysiz"]), ((0.05, 0.13, 0.1, 0.05), ["onaysiz", "alan_disi"]),
                                        ((0.2, 0.76, 0.5, 0.04), ["alan_disi"])])
def test_dort_harfli_cok_dusuk_guvenli_satir_reddedilir(girdiler, monkeypatch, capsys, kutu, turler):
    okuma(monkeypatch, (135, [(0.29, "Öykü", kutu)]))
    assert denetim.main(girdiler[0]) == 1
    nedenler = json.loads(capsys.readouterr().out)["nedenler"]
    assert [neden["tur"] for neden in nedenler] == turler
    if "onaysiz" in turler:
        assert nedenler[0]["ayrinti"] == "Belirsiz yazı"


@pytest.mark.parametrize("satirlar", [
    [(60, [(0.9, "Straße ikinci kısım burada", ICERIDE)]), (90, [])],
    [(60, [(0.9, "burada başlıyor", ICERIDE), (0.9, "Straße ikinci kısım", (0.2, 0.27, 0.5, 0.05))]), (90, [])],
    [(60, [(0.9, "burada başlıyor", ICERIDE)]), (90, [(0.9, "Straße ikinci kısım", ICERIDE)])],
])
def test_cumlenin_tum_sozcukleri_kendi_araliginda_sirasiyla_okunmali(girdiler, monkeypatch, capsys, satirlar):
    okuma(monkeypatch, *satirlar, (135, [(0.9, "Straße ikinci kısım burada başlıyor", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = [neden for neden in json.loads(capsys.readouterr().out)["nedenler"] if neden["tur"] == "eksik_cumle"]
    assert neden["t"] == 2
    assert neden["metin"] == "Straße, ikinci kısım burada başlıyor"


def test_video_zamanlamadan_uzunsa_son_kare_de_denetlenir(girdiler, monkeypatch, capsys):
    monkeypatch.setattr(denetim, "video_bilgisi", lambda _: (8.5, [i / 30 for i in range(255)]))
    okuma(monkeypatch, (240, [(0.9, "REKLAM", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "onaysiz"
    assert neden["t"] == 8


def test_gecersiz_kutu_satir_bazinda_reddedilir(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, (135, [(0.9, "İstanbul", None)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "alan_disi"
    assert neden["ayrinti"] == "OCR kutusu geçersiz"


def test_guvenli_alan_profildeki_tam_kutuyu_denetler(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, ("kapak", [(0.9, "kapak başlığı", (0.1, 0.15, 0.81, 0.6))]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "alan_disi"
    assert neden["metin"] == "kapak başlığı"
    assert neden["t"] == 0


@pytest.mark.parametrize("kunye", ["Gece Sinyali", "Kayıt Odası", "@aydefteri"])
def test_kunye_kanal_json_alternatifleri(girdiler, monkeypatch, kunye):
    okuma(monkeypatch, (210, [(0.9, kunye, ICERIDE)]))
    assert denetim.main(girdiler[0]) == 0


@pytest.mark.parametrize("sira,beklenen", [(30, "Günün Programı"), (210, "Gece Sinyali")])
def test_kunye_ve_program_kendi_araliginda_aranir(girdiler, monkeypatch, capsys, sira, beklenen):
    okuma(monkeypatch, (sira, []), (135, [(0.9, beklenen, ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "kunye_yok"
    assert neden["metin"] == beklenen


def test_acik_logo_verisi_yalniz_kapanista_izinli_ve_tam_kunye_gerekli(girdiler, monkeypatch, capsys):
    argv, _ = girdiler
    yol = Path(argv[-1])
    kanal = json.loads(yol.read_text())
    kanal["marka_paleti"] = {"zemin": "#000000"}
    yol.write_text(json.dumps(kanal))
    Path(argv[3]).write_text(json.dumps({"metin": ["Kapak Başlığı"], "marka": ["AY"]}))
    okuma(monkeypatch, (195, [(0.9, "AY", ICERIDE)]))
    assert denetim.main(argv) == 0
    capsys.readouterr()
    okuma(monkeypatch, (195, [(0.9, "GS", ICERIDE)]))
    assert denetim.main(argv) == 1
    assert [neden["tur"] for neden in json.loads(capsys.readouterr().out)["nedenler"]] == ["onaysiz"]
    okuma(monkeypatch, (0, [(0.9, "AY", ICERIDE)]), (210, [(0.9, "AY", ICERIDE)]))
    assert denetim.main(argv) == 1
    assert [neden["tur"] for neden in json.loads(capsys.readouterr().out)["nedenler"]] == ["onaysiz", "kunye_yok"]


@pytest.mark.parametrize("kare,kutu,metin,gecti", [
    (33, ROZET, "BEPORF TNE PREMIFRE", True),
    (33, ICERIDE, "BEPORF TNE PREMIFRE", False),
    (33, (0.05, 0.81, 0.5, 0.04), "BEPORF TNE PREMIFRE", False),
    (45, ROZET, "BEPORF TNE PREMIFRE", False),
    (45, ROZET, "BEFORE THE PREMIERX", False),
    (33, ROZET, "DERUDE DIE NIEMIRDS", False),
    (33, ROZET, "BEFORE ABCDE THE PREMIERE", False),  # Altı ekleme: uzaklık tutar, uzunluk tutmaz.
    (33, ROZET, "BEFORE THE PR", False),  # Altı silme: uzaklık tutar, uzunluk tutmaz.
    (33, ROZET, "BEFORE TH3 PREMIERE", False),
    (33, ROZET, "SEQUEL CONFIRMED 2027", False),
    (33, ROZET, "KAPAK BAŞLIĞI", False),
    (33, ROZET, "BEFORE THE PREMIERE", True),
    (33, ROZET, "BEFORE THE PREMIERE REKLAM", False),
])
def test_rozet_izni_marka_konumu_ve_gecisle_sinirli(girdiler, monkeypatch, capsys, kare, kutu, metin, gecti):
    argv, _ = girdiler
    yol = Path(argv[-1])
    kanal = json.loads(yol.read_text())
    kanal["program_adi"] = "Before the Premiere"
    kanal["profil"]["ocr_gecis"] = {"rozet": [1, 1.4]}
    yol.write_text(json.dumps(kanal))
    okuma(monkeypatch, (30, [(0.9, "Before the Premiere", ROZET)]), (kare, [(0.9, metin, kutu)]))
    assert denetim.main(argv) == (0 if gecti else 1)
    if metin == "KAPAK BAŞLIĞI":
        assert [neden["tur"] for neden in json.loads(capsys.readouterr().out)["nedenler"]] == ["alan_disi"]


def test_kunye_gecisindeki_bozulma_kunye_kapsamasi_yerine_gecmez(girdiler, monkeypatch, capsys):
    argv, _ = girdiler
    yol = Path(argv[-1])
    kanal = json.loads(yol.read_text())
    kanal["profil"].update(kunye=kanal["profil"]["rozet"], ocr_gecis={"kunye_sn": 0.5})
    yol.write_text(json.dumps(kanal))
    okuma(monkeypatch, (183, [(0.9, "Gege Zinalli", ROZET)]), (210, []))
    assert denetim.main(argv) == 1
    assert [neden["tur"] for neden in json.loads(capsys.readouterr().out)["nedenler"]] == ["kunye_yok"]


@pytest.fixture
def pa_bolumu(girdiler, tmp_path):
    argv, _ = girdiler
    kanal_dizini = tmp_path / "kanallar" / "plak"
    bolum = kanal_dizini / "bolumler" / "ornek"
    script = bolum / "script"
    script.mkdir(parents=True)
    profil = {"kare": {"w": 1000, "h": 2000}, "metin": {"x0": 100, "x1": 900, "y0": 300, "y1": 1500},
              "anlatim": {"x0": 100, "x1": 900, "y0": 850, "y1": 1390},
              "kunye": {"x0": 100, "x1": 900, "y0": 1100, "y1": 1300},
              "kapak_metin": {"x0": 100, "x1": 960, "y0": 300, "y1": 850}}
    (tmp_path / "profil.json").write_text(json.dumps(profil))
    (kanal_dizini / "kanal.json").write_text(json.dumps({
        "ad": "Plak Arkası", "kullanici_adi": "@plak.arkasi", "dil": "tr", "animasyon_profili": "profil.json",
    }))
    (script / "series.json").write_text(json.dumps({
        "header": {"place": "block-bottom", "block": [100, 850, 800, 680], "size": 40, "inset": 50},
    }))
    kisa = {"kind": "header", "text": "PLAK ARKASI · No. 002", "t0": -1, "t1": 4}
    afis = {"id": "title1", "kind": "title", "text": "BOHEMIAN", "t0": -1, "t1": 2}
    (script / "texts.json").write_text(json.dumps({"texts": [kisa, afis]}))
    (script / "narration.json").write_text("{}")
    zamanlama = json.loads(Path(argv[1]).read_text())
    zamanlama["lines"] = [kisa, afis, *[{**satir, "kind": "narration"} for satir in zamanlama["lines"]]]
    (script / "lines.json").write_text(json.dumps(zamanlama))
    (bolum / "publish").mkdir()
    (bolum / "publish" / "final.mp4").touch()
    (bolum / "publish" / "cover.jpg").touch()
    baslik, anlatim = ICERIDE, (0.2, 0.47, 0.5, 0.05)
    kapanis = (0.2, 0.56, 0.5, 0.05)
    kunye = (0.2, 0.73, 0.5, 0.018)
    okumalar = [
        (15, [(0.9, "Öykü başlar", anlatim), (0.9, "BOHEMIAN", baslik), (0.9, kisa["text"], kunye)]),
        (30, []),
        (60, [(0.9, "Straße ikinci kısım", anlatim)]),
        (90, [(0.9, "burada başlıyor", anlatim)]),
        (210, [(0.9, "@plak.arkasi", kapanis)]),
        ("kapak", [(0.9, "BOHEMIAN", (0.1, 0.2, 0.85, 0.05))]),
    ]
    return bolum, okumalar, anlatim, kunye, kisa


def test_pa_bolumu_ayri_ekran_yazisi_ve_anlatimi_denetler(pa_bolumu, monkeypatch, capsys):
    bolum, okumalar, anlatim, kunye, kisa = pa_bolumu
    okuma(monkeypatch, *okumalar)
    assert denetim.main(["--bolum", str(bolum)]) == 0
    capsys.readouterr()
    okuma(monkeypatch, *okumalar, (15, [(0.9, "Öykü BOHEMIAN başlar", anlatim), (0.9, kisa["text"], kunye)]))
    assert denetim.main(["--bolum", str(bolum)]) == 1
    assert any(neden["tur"] == "onaysiz" for neden in json.loads(capsys.readouterr().out)["nedenler"])
    okuma(monkeypatch, *okumalar, (3, [(0.9, "BOHEMIAN", (0.1, 0.2, 0.88, 0.05))]))
    assert denetim.main(["--bolum", str(bolum)]) == 1
    assert [neden["tur"] for neden in json.loads(capsys.readouterr().out)["nedenler"]] == ["onaysiz", "alan_disi"]


def test_pa_plak_etiketi_kapanista_ayri_kutularda_okunur(pa_bolumu, monkeypatch):
    bolum, okumalar, *_ = pa_bolumu
    plak = (0.9, "PLAK", (0.45, 0.37, 0.1, 0.01))
    arkasi = (0.9, "ARKASI", (0.45, 0.39, 0.1, 0.01))
    okuma(monkeypatch, *okumalar, (210, [plak, arkasi]), (213, [plak]), (216, [arkasi]))
    assert denetim.main(["--bolum", str(bolum)]) == 0


def test_pa_ayri_karelerdeki_logo_parcalari_kunye_kapsamasini_doldurmaz(pa_bolumu, monkeypatch, capsys):
    bolum, okumalar, *_ = pa_bolumu
    okuma(monkeypatch, *okumalar, (210, [(0.9, "PLAK", (0.45, 0.37, 0.1, 0.01))]),
          (213, [(0.9, "ARKASI", (0.45, 0.39, 0.1, 0.01))]))
    assert denetim.main(["--bolum", str(bolum)]) == 1
    assert [n["tur"] for n in json.loads(capsys.readouterr().out)["nedenler"]] == ["kunye_yok"]


@pytest.mark.parametrize("metin,kutu,gecti", [
    ("PLAK", None, True), ("ARKASI", None, True), ("ARKASI · No.", None, True),
    ("No. 002", None, True), ("002", None, True), ("No. 2", None, True),
    ("No. 003", None, False), ("PLAK No. 002", None, False),
    ("PLAK", ICERIDE, False), ("ARKASI", (0.2, 0.47, 0.5, 0.05), False),
    ("PLAK", (0.45, 0.37, 0.1, 0.01), False),
])
def test_pa_seri_kunyesi_bitisik_parca_ve_numara(pa_bolumu, monkeypatch, capsys, metin, kutu, gecti):
    bolum, okumalar, _, kunye, _ = pa_bolumu
    okuma(monkeypatch, *okumalar, (36, [(0.9, metin, kutu or kunye)]))
    assert denetim.main(["--bolum", str(bolum)]) == (0 if gecti else 1)
    nedenler = json.loads(capsys.readouterr().out)["nedenler"]
    assert [neden["metin"] for neden in nedenler if neden["tur"] == "onaysiz"] == ([] if gecti else [metin])


def test_pa_series_jsondaki_numara_eski_metinleri_gecersiz_kilar(pa_bolumu, monkeypatch, capsys):
    bolum, okumalar, _, kunye, _ = pa_bolumu
    dosya = bolum / "script" / "series.json"
    seri = json.loads(dosya.read_text())
    seri["header"]["text"] = "PLAK ARKASI · No. 003"
    dosya.write_text(json.dumps(seri))
    kare, satirlar = okumalar[0]
    okuma(monkeypatch, *okumalar, (kare, [*satirlar[:-1], (0.9, "PLAK ARKASI · No. 003", kunye)]),
          (36, [(0.9, "No. 002", kunye)]))
    assert denetim.main(["--bolum", str(bolum)]) == 1
    assert [(n["tur"], n["metin"]) for n in json.loads(capsys.readouterr().out)["nedenler"]] == [
        ("onaysiz", "No. 002"),
    ]


def test_pa_uretilmis_lines_json_kunye_icin_yeni_numara_ekleyemez(pa_bolumu, monkeypatch, capsys):
    bolum, okumalar, _, kunye, _ = pa_bolumu
    dosya = bolum / "script" / "lines.json"
    zamanlama = json.loads(dosya.read_text())
    zamanlama["lines"][0]["text"] = "PLAK ARKASI · No. 003"
    dosya.write_text(json.dumps(zamanlama))
    okuma(monkeypatch, *okumalar, (36, [(0.9, "No. 003", kunye)]))
    assert denetim.main(["--bolum", str(bolum)]) == 1
    assert [(n["tur"], n["metin"]) for n in json.loads(capsys.readouterr().out)["nedenler"]] == [
        ("onaysiz", "No. 003"),
    ]


@pytest.mark.parametrize("okuma_sonucu", [None, subprocess.TimeoutExpired("ocr", 120)])
def test_ocr_yapilamazsa_cikis_2(girdiler, monkeypatch, capsys, okuma_sonucu):
    def oku(_, **__):
        if isinstance(okuma_sonucu, Exception):
            raise okuma_sonucu
        return okuma_sonucu

    monkeypatch.setattr(denetim, "kareleri_oku", oku)
    assert denetim.main(girdiler[0]) == 2
    cikti = capsys.readouterr()
    assert "OCR yapılamadı" in cikti.err
    assert json.loads(cikti.out)["gecti"] is False


def test_bozuk_zamanlama_cikis_2(girdiler):
    argv, cagrilar = girdiler
    Path(argv[1]).write_text('{"dur": 7, "lines": [{"t0": 4, "t1": 2, "text": "örnek"}]}')
    assert denetim.main(argv) == 2
    assert cagrilar == []


def test_ocr_zaman_asiminda_ayni_ornekler_540_px_ile_okunur(girdiler, monkeypatch, capsys):
    okuma(monkeypatch)
    oku = denetim.kareleri_oku
    denemeler = []

    def sureli_oku(resimler, **kwargs):
        denemeler.append((resimler[0].parent.name, [resim.name for resim in resimler], kwargs["timeout"]))
        if len(denemeler) == 1:
            raise subprocess.TimeoutExpired("ocr", kwargs["timeout"])
        return oku(resimler, **kwargs)

    monkeypatch.setattr(denetim, "kareleri_oku", sureli_oku)
    assert denetim.main(girdiler[0]) == 0
    assert [boyut for boyut, *_ in denemeler] == ["1080", "540"]
    assert denemeler[0][1] == denemeler[1][1]
    assert json.loads(capsys.readouterr().out)["kare_sayisi"] == 82


@pytest.mark.parametrize("video_sure,gecen,ilk,kalan", [(8, 20, 120 * 8 / 59, 340), (75, 155, 120 * 75 / 59, 295)])
def test_ocr_sure_butcesi_ve_zaman_asimi_video_suresiyle_olceklenir(
    girdiler, monkeypatch, video_sure, gecen, ilk, kalan,
):
    monkeypatch.setattr(denetim, "video_bilgisi", lambda _: (video_sure, [i / 30 for i in range(video_sure * 30)]))
    saat = iter((0, 0, gecen, gecen + 1))
    monkeypatch.setattr(denetim, "perf_counter", lambda: next(saat))
    okuma(monkeypatch)
    asil_oku = denetim.kareleri_oku
    sureler = []

    def oku(resimler, **kwargs):
        sureler.append(kwargs["timeout"])
        if len(sureler) == 1:
            raise subprocess.TimeoutExpired("ocr", kwargs["timeout"])
        return asil_oku(resimler, **kwargs)

    monkeypatch.setattr(denetim, "kareleri_oku", oku)
    assert denetim.main(girdiler[0]) == 0
    assert sureler == pytest.approx([ilk, kalan])


@pytest.mark.skipif(not shutil.which("ffmpeg") or not shutil.which("ffprobe"), reason="ffmpeg/ffprobe kurulu değil")
def test_59_saniye_ornek_sayisi_ve_cumle_ortasi_ffmpeg_ile_dogrulanir(tmp_path, monkeypatch):
    from PIL import Image

    video = tmp_path / "final.mp4"
    subprocess.run([
        "ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i", "color=black:s=32x32:r=30:d=59",
        "-vf", "drawbox=color=white:t=fill:enable='eq(n,4)+eq(n,602)'", "-c:v", "libx264", str(video),
    ], check=True, timeout=15)
    sure, zamanlar = denetim.video_bilgisi(video)
    monkeypatch.setattr("secrets.randbelow", lambda _: 0)
    zamanlama = {"dur": 59, "fade": {"t0": 40, "t1": 55},
                 "lines": [{"t0": 0.13, "t1": 40, "text": "Açılış"}]}
    secilen, cumleler, *_ = denetim.ornekler(zamanlama, sure, zamanlar)
    assert sure == 59 and len(secilen) == 592  # 590 düzenli örnek, bir son kare, bir cümle ortası; kapak ayrıca.
    assert 4 not in secilen and 602 in cumleler[0]
    yollar = denetim.video_kareleri_cikar(video, secilen, tmp_path, 32)
    with Image.open(yollar[secilen.index(602)]) as kare:
        assert min(kare.convert("RGB").getpixel((16, 16))) > 240
    with Image.open(yollar[secilen.index(3)]) as kare:
        assert max(kare.convert("RGB").getpixel((16, 16))) < 16


def test_kabul_betigi_tam_raporlari_dosyaya_ve_ilk_15_sayimi_ekrana_yazar(tmp_path):
    sahte_python = tmp_path / "ocr-python"
    sahte_python.write_text('''#!/usr/bin/env python3
import json
import os
import sys

if sys.argv[1] == "-":
    os.execv(sys.executable, [sys.executable, *sys.argv[1:]])
ad = os.path.basename(sys.argv[-1])
nedenler = [{"tur": "onaysiz", "metin": "PLAK", "t": 72, "ayrinti": "x" * 300}] * 600
nedenler += [{"tur": "alan_disi", "metin": "PLAK", "t": 72, "ayrinti": "x"}] * 3
nedenler += [{"tur": "onaysiz", "metin": f"tek-{i:02}", "t": 72, "ayrinti": "x"} for i in range(14)]
print(json.dumps({"gecti": False, "sure_sn": 112.5, "kare_sayisi": 601, "nedenler": nedenler}))
sys.exit(2 if ad == "s004-stairway-to-heaven" else 1)
''')
    sahte_python.chmod(0o755)
    sonuc = subprocess.run(
        ["sh", str(Path(__file__).with_name("kabul_ocr.sh"))], capture_output=True, text=True, check=False,
        env={**os.environ, "TMPDIR": str(tmp_path), "OCR_PYTHON": str(sahte_python)},
    )
    assert sonuc.returncode == 2, sonuc.stderr
    raporlar = list((tmp_path / "ocr-kabul").glob("*.json"))
    assert {yol.stem for yol in raporlar} == {
        "deneme-kabul", "s002-bohemian-rhapsody", "s003-hotel-california", "s004-stairway-to-heaven",
    }
    assert all(len(json.loads(yol.read_text())["nedenler"]) == 617 for yol in raporlar)
    satirlar = sonuc.stdout.splitlines()
    assert len(satirlar) == 4 * 16
    assert satirlar[1].split() == ["600", "onaysiz", "'PLAK'"]
    assert satirlar[2].split() == ["3", "alan_disi", "'PLAK'"]
    assert "koşulamadı" in satirlar[-16]


def test_vision_kutu_ciktisi_ve_mevcut_kutudan_bagimsiz_cagri(monkeypatch, tmp_path):
    import ocr

    kare = tmp_path / "kare.jpg"
    sonuc = subprocess.CompletedProcess([], 0, f"{kare}\t0.6\t0.1\t0.2\t0.3\t0.4\tBir\tik i\n".encode())
    monkeypatch.setattr(ocr, "ocr_ikili", lambda: tmp_path / "ocr")
    monkeypatch.setattr(ocr.subprocess, "run", lambda *_, **__: sonuc)
    yol, guven, metin, kutu = ocr.kareleri_oku([kare], kutulu=True)[0]
    assert (yol, guven, metin) == (kare, 0.6, "Bir\tik i")
    assert kutu == pytest.approx((0.1, 0.2, 0.3, 0.4))
    assert ocr.kareleri_oku([kare]) == [(kare, 0.6, "Bir\tik i")]


@pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg kurulu değil")
def test_kapak_jpeg_ilk_ve_tek_kareyi_verir(tmp_path):
    from PIL import Image

    kapak = tmp_path / "cover.jpg"
    hedef = tmp_path / "ornek.jpg"
    Image.new("RGB", (1080, 1920), "white").save(kapak)
    denetim.kare_cikar(kapak, 0, hedef)
    with Image.open(hedef) as resim:
        assert resim.height == 1080

def test_kutular_toleransla_kirpilir_gecersiz_satir_digerlerini_dusurmez(monkeypatch, tmp_path):
    import ocr

    kare = tmp_path / "kare.jpg"
    sonuc = subprocess.CompletedProcess([], 0, (
        f"{kare}\t0.6\t-0.02\t0.98\t1.04\t0.04\tKenar\n"
        f"{kare}\t0.7\t-0.021\t0.2\t0.3\t0.4\tGeçersiz\n"
        f"{kare}\t0.8\t0.1\t0.2\t0.3\t0.4\tİçeride\n"
    ).encode())
    monkeypatch.setattr(ocr, "ocr_ikili", lambda: tmp_path / "ocr")
    monkeypatch.setattr(ocr.subprocess, "run", lambda *_, **__: sonuc)
    kenar, gecersiz, iceride = ocr.kareleri_oku([kare], kutulu=True)
    assert kenar[3] == pytest.approx((0, 0.98, 1, 0.02))
    assert gecersiz == (kare, 0.7, "Geçersiz", None)
    assert iceride[3] == pytest.approx((0.1, 0.2, 0.3, 0.4))


@pytest.mark.parametrize("beklenen,okunan,dil,gecti", [
    ("itiraf eden bir gencin hikâyesi.", "itiraf eden bir gencin hikäyesi.", "tr", True),
    ("hâlâ mümkün olduğunu sezdirir.", "hålå mümkün olduğunu sezdirir.", "tr", True),
    ("Davul ancak dördüncü dakikayı", "Davıl ancak dördüncü dakikayı", "tr", True),
    ("Davul", "Davıl", "en", False),
    ("STAIRWAY", "SIAIRWAY", "tr", True),
    ("STAIRWAY", "siairway", "tr", False),
    ("SOUND", "5OUND", "tr", True),
    ("COLD", "C0LD", "tr", True),
    ("LATE", "|ATE", "tr", True),
    ("modern", "rnodern", "tr", True),
    ("Led Zeppelin bu şarkıyı 1971'de,", "Led Zeppelin bu şarkıyı 197l'de,", "tr", True),
    ("LED ZEPPELIN • 1971", "LED ZEPPELIN : 197!", "tr", True),
    ("1971", "1981", "tr", False),
    ("1971", "l97!", "tr", False),
    ("1971", "19!71", "tr", False),
    ("gelmiyor", "gelml yor", "tr", False),
    ("gelmiyor", "gelmlyor", "tr", False),
])
def test_ocr8_aksan_ve_sabit_glif_karisimlari(beklenen, okunan, dil, gecti):
    bulgular = denetim.denetle([(0, 0.9, okunan, ICERIDE)], {0: 0}, [beklenen],
                              {"metin": (0, 0, 1, 1)}, [], dil=dil)
    assert (bulgular == []) is gecti


@pytest.mark.parametrize("okunan,kare,kutu,gecti", [
    ("BID", 30, (0.3, 0.32, 0.3, 0.12), True),
    ("BID", 195, (0.3, 0.32, 0.3, 0.12), True),
    ("B1D", 195, (0.3, 0.32, 0.3, 0.12), False),
    ("bid", 195, (0.3, 0.32, 0.3, 0.12), False),
    ("BID", 195, ICERIDE, False),
])
def test_ocr8_bolum_kanalindan_statik_logo(girdiler, tmp_path, monkeypatch, okunan, kare, kutu, gecti):
    argv, _ = girdiler
    kanal_dizini = tmp_path / "kanallar" / "bid"
    bolum = kanal_dizini / "bolumler" / "deneme-kabul"
    script = bolum / "script"
    script.mkdir(parents=True)
    kanal = json.loads(Path(argv[-1]).read_text())
    profil = kanal.pop("profil")
    profil["logo"] = {"x0": 200, "x1": 800, "y0": 600, "y1": 900}
    kanal.update(animasyon_profili="profil.json", marka={"logo_yazisi": "BID"})
    (tmp_path / "profil.json").write_text(json.dumps(profil))
    (kanal_dizini / "kanal.json").write_text(json.dumps(kanal))
    (script / "kanal.json").write_text(json.dumps({"marka": {"logo": "bolum.svg"}}))
    shutil.copyfile(argv[1], script / "lines.json")
    (script / "narration.json").write_text(json.dumps({"baslik": "KAPAK BAŞLIĞI"}))
    (bolum / "publish").mkdir()
    (bolum / "publish" / "cover.jpg").touch()
    ek = [(0.9, "GÜNÜN PROGRAMI", ROZET)] if kare == 30 else []
    okuma(monkeypatch, (kare, [*ek, (0.9, okunan, kutu)]))
    assert denetim.main(["--bolum", str(bolum)]) == (0 if gecti else 1)


@pytest.mark.parametrize("okunan,t,kutu,gecti", [
    ("HAPSODY", 0.5, (0.1, 0.2, 0.85, 0.05), True),
    ("HAPSOD", 0.5, ICERIDE, True),
    ("OHEMIA", 0.5, ICERIDE, True),
    ("ALIFORNI", 0.5, ICERIDE, True),
    ("L", 0.5, ICERIDE, True),
    ("HAPSODY", 3, ICERIDE, False),
    ("HAPSODY", 0.5, (0.2, 0.47, 0.5, 0.05), False),
    ("HOTEL 197", 0.5, ICERIDE, False),
    ("SEQUEL CONFIRMED 2027", 0.5, ICERIDE, False),
])
def test_ocr8_baslik_parcalari_kendi_bolgesi_ve_zamaninda(pa_bolumu, monkeypatch, okunan, t, kutu, gecti):
    bolum, okumalar, *_ = pa_bolumu
    script = bolum / "script"
    for ad, alan in (("texts", "texts"), ("lines", "lines")):
        yol = script / f"{ad}.json"
        veri = json.loads(yol.read_text())
        veri[alan].extend(dict(id=str(i), kind="title", text=metin, t0=-1, t1=2)
                          for i, metin in enumerate(("RHAPSODY", "HOTEL CALIFORNIA", "HOTEL 1976")))
        yol.write_text(json.dumps(veri))
    kare = round(t * 30)
    ek = okumalar[0][1] if kare == 15 else []
    okuma(monkeypatch, *okumalar, (kare, [*ek, (0.9, okunan, kutu)]))
    assert denetim.main(["--bolum", str(bolum)]) == (0 if gecti else 1)


@pytest.mark.parametrize("okunan,kare,gecti", [
    ("Rock tarihinin en ü", 18, True),
    ("ck tarihinin en ünlü", 18, True),
    ("Rock tari en ünlü", 18, False),
    ("Rock tarihinin en ü", 135, False),
    ("Led Zeppelin 197", 18, False),
])
def test_ocr8_anlatim_satirinin_yalniz_uclari_kismi_okunur(pa_bolumu, monkeypatch, okunan, kare, gecti):
    bolum, okumalar, anlatim, _kunye, _kisa = pa_bolumu
    yol = bolum / "script" / "lines.json"
    veri = json.loads(yol.read_text())
    satir = next(s for s in veri["lines"] if s["kind"] == "narration")
    satir["text"] = "Rock tarihinin en ünlü şarkısı Led Zeppelin 1971"
    satir["rows"] = [{"text": metin, "t0": satir["t0"]}
                     for metin in ("Rock tarihinin en ünlü", "şarkısı Led Zeppelin 1971")]
    yol.write_text(json.dumps(veri))
    ilk = [(0.9, satir["text"], anlatim), *okumalar[0][1][1:]]
    okuma(monkeypatch, *okumalar, (15, ilk), (kare, [(0.9, okunan, anlatim)]))
    assert denetim.main(["--bolum", str(bolum)]) == (0 if gecti else 1)


@pytest.mark.parametrize("beklenen,okunan,gecti", [
    ("001", "PLAK ARKASIN NO. 001", True),
    ("001", "PLAK ARKASIY", True),
    ("001", "PLAK ARKASI C No. 1", True),
    ("001", "PLAK ARKASI : NO 001", True),
    ("003", "PLAE ARKASI NO 003", True),
    ("003", "NO 003", True),
    ("003", "PLAK ARKASI NO-002", False),
    ("003", "PLAK ARKASINY NO 003", False),
    ("003", "PLAKN ARKASI NO 003", False),
    ("003", "PLAK ARKASI 1993 NO 003", False),
    ("003", "PLAM ARKASI NO 003", False),
    ("003", "PLAK ARKASI NO 00!3", False),
])
def test_ocr8_seri_kunyesi_ayraci_ve_yayin_numarasi(pa_bolumu, monkeypatch, beklenen, okunan, gecti):
    bolum, okumalar, _anlatim, kunye, _kisa = pa_bolumu
    yol = bolum / "script" / "texts.json"
    veri = json.loads(yol.read_text())
    metin = f"PLAK ARKASI · No. {beklenen}"
    veri["texts"][0]["text"] = metin
    yol.write_text(json.dumps(veri))
    ilk = [*okumalar[0][1][:-1], (0.9, metin, kunye)]
    okuma(monkeypatch, *okumalar, (15, ilk), (36, [(0.9, okunan, kunye)]))
    assert denetim.main(["--bolum", str(bolum)]) == (0 if gecti else 1)


@pytest.mark.parametrize("kutu,gecti", [
    ((0.04, 0.46, 0.92, 0.05), True),
    (ICERIDE, False),
])
def test_ocr8_pa_anlatim_alani_seri_blogundan_gelir(pa_bolumu, monkeypatch, kutu, gecti):
    bolum, okumalar, *_ = pa_bolumu
    yol = bolum / "script" / "series.json"
    veri = json.loads(yol.read_text())
    veri["header"]["block"] = [40, 850, 920, 680]
    yol.write_text(json.dumps(veri))
    metin = "yorgun bir yolcu uzakta bir ışık görür."
    yol = bolum / "script" / "lines.json"
    veri = json.loads(yol.read_text())
    veri["lines"][-1]["text"] = metin
    yol.write_text(json.dumps(veri))
    okuma(monkeypatch, *okumalar, (60, [(0.9, metin, kutu)]), (90, []))
    assert denetim.main(["--bolum", str(bolum)]) == (0 if gecti else 1)


@pytest.mark.parametrize("sahne,baslik,okunan,t,gecti", [
    ("perde", "RHAPSODY", "HAPSODY", 17.333333, True),
    ("perde", "BOHEMIAN", "OHEMIA", 23.233333, True),
    ("perde", "RHAPSODY", "HAPSODY", 40, False),
    ("perde", "RHAPSODY", "HAPSODY", 59.433333, True),
    ("otel", "CALIFORNIA", "ALIFORNI", 6.433333, True),
    ("otel", "CALIFORNIA", "L", 42.633333, True),
    ("otel", "CALIFORNIA", "L", 34, False),
    ("merdiven", "STAIRWAY", "SIAIRWAY", 4.1, True),
    ("merdiven", "STAIRWAY", "SIAIRWAY", 70.3, True),
    ("merdiven", "STAIRWAY", "SIAIRWAY", 10, False),
])
def test_ocr8_kamerada_gorunen_metin_olay_zamanlarina_bagli(tmp_path, sahne, baslik, okunan, t, gecti):
    satirlar = [{"id": "title", "kind": "title", "text": baslik, "t0": -1, "t1": 3.157914}]
    pencere = {"dur": 75.116553, "fade": {"t0": 70.995011, "t1": 72.655238}, "lines": satirlar[:]}
    olaylar = {
        "perde": [("curtain_end", 23.336054), ("cam", 55.379592), ("cam_end", 56.25034)],
        "otel": [],
        "merdiven": [("descend", 3.157914), ("descend_end", 5.596009), ("rise", 67.326258)],
    }
    if sahne == "perde":
        satirlar.append(dict(satirlar[0], id="title_b", t0=56.25034, t1=58.746485))
        pencere["lines"].append(satirlar[-1])
    if sahne == "otel":
        satirlar.insert(0, dict(satirlar[0], id="hotel", text="HOTEL"))
        pencere["lines"].append(satirlar[0])
        satirlar.append({"id": "sign0", "kind": "sign", "text": "HOTEL CALIFORNIA",
                         "t0": -1, "t1": 9.752381})
        pencere["lines"].extend([satirlar[-1], {"id": "s5a", "kind": "narration", "t0": 39.491338},
                                {"id": "s5b", "kind": "narration", "t0": 45.992925}])
    (tmp_path / "events.json").write_text(json.dumps({
        "dur": pencere["dur"], "ev": [{"type": tur, "t": zaman} for tur, zaman in olaylar[sahne]],
    }))
    yazilar = denetim.pa_ekran_yazilari(tmp_path, satirlar, pencere)
    bulgular = denetim.denetle([(0, 0.9, okunan, (0.05, 0.08, 0.4, 0.05))], {0: t}, [],
                              {"metin": (0.1, 0.15, 0.9, 0.75), "sahne_metin": (0, 0, 1, 0.7)},
                              [], ekran_yazilari=yazilar, dil="tr")
    assert (bulgular == []) is gecti


def test_ocr8_kismi_anlatim_tam_sozcuk_kapsamasinin_yerine_gecmez():
    metin = "Rock tarihinin en ünlü"
    bulgular = denetim.denetle(
        [(0, 0.9, "Rock tarihinin en ü", ICERIDE)], {0: 0.5}, [metin],
        {"metin": (0, 0, 1, 1), "seri_kunyesi": (0, 0.7, 1, 0.8)},
        [("eksik_cumle", [0], [metin], "Cümle ekranda okunmadı")],
        anlatim_satirlari=[denetim.EkranMetni(metin, (0.4, 1), "narration")], dil="tr",
    )
    assert [bulgu["tur"] for bulgu in bulgular] == ["eksik_cumle"]


def test_ana_oturum_saldiri_rakam_yer_degistirme_ve_rakam_degisimi():
    from ocr_metin_denetle import sozcuk_eslesir
    assert not sozcuk_eslesir("1971", "1917", "en")
    assert not sozcuk_eslesir("1971", "1981", "en")
    assert not sozcuk_eslesir("1971", "1917", "tr")


def test_ana_oturum_saldiri_satir_ortasindan_eksik_sozcuk():
    from ocr_metin_denetle import cumle_okundu_mu, bitisik_parca_mi
    beklenen = "the vault was never opened again"
    assert not cumle_okundu_mu(beklenen, ["the vault was opened again"], "en")
    assert not bitisik_parca_mi("the vault opened again", [beklenen], "en")
