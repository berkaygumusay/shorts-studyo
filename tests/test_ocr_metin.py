import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

import ocr_metin_denetle as denetim


PROGRAM_SONU = (0.22, 0.34, 0.5, 0.05)


ICERIDE = (0.2, 0.2, 0.5, 0.05)
DISARIDA = (0.2, 0.74, 0.5, 0.04)
ROZET = (0.2, 0.81, 0.5, 0.04)


@pytest.mark.parametrize("okunan,t,gecti", [
    ("HOTEL CALIFORNIA", 2, True),
    ("ALIFORNI", 1.1, True),
    ("HOTEL CALIFOR", 3.1, True),
    ("FAIL", 1.1, False),
    ("FAIL", 2, False),
    ("NOT", 1.1, False),
    ("NOT", 2, False),
    ("HOTCAR", 1.1, False),
    ("HOTCAR", 2, False),
    ("HOTEL ALIFORNI", 1.1, False),
    ("ALIFORNI", 2, False),
    ("ALIFORNI", 3.5, False),
    ("REKLAM", 2, False),
    ("HOTEL CALIFORNIA REKLAM", 2, False),
])
def test_ocr9_beklenen_ekran_durumu(okunan, t, gecti):
    oge = denetim.BeklenenOge("HOTEL CALIFORNIA", (0, 0, 1, 1), (1, 1.4), (1.4, 3), (3, 3.4))
    nedenler = denetim.denetle([(0, 0.9, okunan, ICERIDE)], {0: t}, [oge], {"metin": (0, 0, 1, 1)})
    assert (not nedenler) is gecti
    if okunan == "ALIFORNI" and t == 2:
        assert [n["tur"] for n in nedenler] == ["eksik_cumle"]
    elif not gecti:
        assert any(n["tur"] == "onaysiz" for n in nedenler)


@pytest.mark.parametrize("okunan", ["No. 003", "NO 02", "NO O02", "NO 2"])
def test_ocr9_geciste_yayin_numarasi_birebir(okunan):
    oge = denetim.BeklenenOge("PLAK ARKASI · No. 002", (0, 0, 1, 1), (1, 1.4), (1.4, 3), (3, 3.4))
    nedenler = denetim.denetle([(0, 0.9, okunan, ICERIDE)], {0: 1.2}, [oge], {"metin": (0, 0, 1, 1)})
    assert [n["tur"] for n in nedenler] == ["onaysiz"]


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
    izinli.write_text(json.dumps(["KAPAK BAŞLIĞI"]))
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
    monkeypatch.setattr(denetim, "video_kareleri_cikar", video_kareleri, raising=False)
    monkeypatch.setattr("secrets.randbelow", lambda _: 0)
    return [str(video), str(lines), "--izinli", str(izinli), "--kanal", str(kanal)], cagrilar


def okuma(monkeypatch, girdiler, *degisiklikler):
    zamanlama = json.loads(Path(girdiler[0][1]).read_text())
    degisen = dict(degisiklikler)

    def karedeki_satirlar(kare):
        if kare in degisen:
            return degisen[kare]
        if kare == "kapak":
            return [(0.92, "kapak başlığı", ICERIDE), (0.29, "ab", DISARIDA)]
        t = kare / 30
        if t >= 6:
            return [(0.9, "Gece Sinyali ©", ICERIDE), (0.9, "GÜNÜN PROGRAMI", PROGRAM_SONU)]
        if t >= 4:
            return []
        return [(0.9, "GÜNÜN PROGRAMI", ROZET), *(
            (0.9, s["text"], ICERIDE) for s in zamanlama["lines"] if s["t0"] <= t < s["t1"]
        )]

    monkeypatch.setattr(denetim, "kareleri_oku", lambda resimler, **_: [
        (resim, guven, metin, kutu) for resim in resimler
        for guven, metin, kutu in karedeki_satirlar(int(resim.stem) if resim.stem.isdecimal() else resim.stem)
    ])


@pytest.mark.parametrize("bir,iki", [
    ("İstanbul,  IŞIK!", "istanbul isik"),
    ("ÖYKU\u0308 · Çeşme", "oyku cesme"),
    ("Straße  Güzel", "strasse guzel"),
    ("Don’t — stop!", "don't stop"),
])
def test_normalizasyon(bir, iki):
    assert denetim.sozcukler(bir) == denetim.sozcukler(iki)


def test_tum_video_ve_kapak_orneklenir(girdiler, monkeypatch, capsys):
    argv, cagrilar = girdiler
    okuma(monkeypatch, girdiler)
    assert denetim.main(argv) == 0
    rapor = json.loads(capsys.readouterr().out)
    assert rapor == {"gecti": True, "nedenler": [], "kare_sayisi": 82,
                     "dusuk_guven_sayisi": 1, "sure_sn": pytest.approx(0, abs=2)}
    assert cagrilar == [("final.mp4", i / 10) for i in range(80)] + [("final.mp4", 239 / 30), ("cover.jpg", 0)]


def test_rastgele_baslangic_ornek_karelerini_kaydirir(girdiler, monkeypatch):
    argv, cagrilar = girdiler
    monkeypatch.setattr("secrets.randbelow", lambda _: 40_000)
    okuma(monkeypatch, girdiler)
    okuma(monkeypatch, girdiler)
    assert denetim.main(argv) == 0
    assert cagrilar[:4] == [("final.mp4", t) for t in (0, 2 / 30, 5 / 30, 8 / 30)]


def test_piksel_farki_planlanmamis_ara_kareleri_ocr_listesine_eklemez(girdiler, monkeypatch, capsys):
    monkeypatch.setattr(denetim, "piksel_farki_var", lambda *_: True, raising=False)
    okuma(monkeypatch, girdiler, (136, [(0.9, "REKLAM", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 0
    rapor = json.loads(capsys.readouterr().out)
    assert rapor["kare_sayisi"] == 82


def test_kisa_cumle_orneksiz_kalmaz(girdiler, monkeypatch, capsys):
    argv, cagrilar = girdiler
    yol = Path(argv[1])
    zamanlama = json.loads(yol.read_text())
    zamanlama["lines"][0].update(t0=0.14, t1=0.19)
    yol.write_text(json.dumps(zamanlama))
    okuma(monkeypatch, girdiler)
    assert denetim.main(argv) == 0
    assert ("final.mp4", 5 / 30) in cagrilar
    assert json.loads(capsys.readouterr().out)["kare_sayisi"] == 83


def kare_denetle(beklenen, okunan, *, t=0.8, dil="en"):
    alan = (0, 0, 1, 1)
    oge = denetim.BeklenenOge(beklenen, alan, (0, 0.8), (0.8, 2), (2, 2))
    return denetim.denetle([(0, 0.9, okunan, ICERIDE)], {0: t}, [oge], {"metin": alan}, dil=dil)


@pytest.mark.parametrize("beklenen,okunan,dil", [
    ("the vault was opened", "the vault was not opened", "en"),
    ("the vault was opened", "the vault opened was", "en"),
    ("the vault was opened", "the opened", "en"),
    ("the vault was opened", "the vault was opened opened", "en"),
    ("the vault was never opened again", "the vault was opened again", "en"),
    ("the vault was never opened again", "the vault opened again", "en"),
    ("billion", "million", "en"),
    ("millions", "billions", "en"),
    ("thousands", "thousends", "en"),
    ("couldn't", "couldnxt", "en"),
    ("million", "zillion", "en"),
    ("nothing", "northing", "en"),
    ("12345", "12346", "en"),
    ("1971", "1917", "en"),
    ("1971", "1981", "tr"),
    ("QUEEN · 1975", "QUEEN · 1976", "tr"),
    ("1971", "19!71", "tr"),
    ("1971", "l97!", "tr"),
    ("1971", "197!", "tr"),
    ("1971'de", "197l'de", "tr"),
    ("is", "15", "en"),
    ("O15", "O1S", "en"),
    ("L10N", "LTON", "en"),
    ("A01L", "aO1l", "en"),
    ("BID", "B1D", "en"),
    ("SOUND", "5OUND", "tr"),
    ("COLD", "C0LD", "tr"),
    ("kısım", "ksım", "tr"),
    ("the İstanbul vault", "Istanbl the vault", "en"),
    ("vault", "vaults", "en"),
    ("işaret 12345", "12346", "tr"),
    ("işaret", "5saret", "tr"),
    ("geliyor", "gelmiyor", "tr"),
    ("gelecek", "gelmeyecek", "tr"),
    ("değil", "degil", "tr"),
    ("değildi", "degildi", "tr"),
    ("hiç", "hic", "tr"),
    ("gelmiyor", "gelml yor", "tr"),
    ("gelmiyor", "gelmlyor", "tr"),
    ("gelmiyor", "geimiyor", "tr"),
    ("1917I", "1917l", "tr"),
    ("Günün Programı", "Günün Programı REKLAM", "tr"),
    ("BEFORE THE PREMIERE", "BEPORF TNE PREMIFRE", "en"),
    ("BEFORE THE PREMIERE", "DERUDE DIE NIEMIRDS", "en"),
    ("BEFORE THE PREMIERE", "BEFORE ABCDE THE PREMIERE", "en"),
    ("BEFORE THE PREMIERE", "BEFORE THE PREMIERX", "en"),
    ("BEFORE THE PREMIERE", "BEFORE TH3 PREMIERE", "en"),
    ("BEFORE THE PREMIERE", "SEQUEL CONFIRMED 2027", "en"),
    ("GECE SİNYALİ", "Gege Zinalli", "tr"),
])
@pytest.mark.parametrize("t", [0.4, 0.8])
def test_sozcuk_degisiklikleri_reddedilir(beklenen, okunan, dil, t):
    assert [n["metin"] for n in kare_denetle(beklenen, okunan, t=t, dil=dil) if n["tur"] == "onaysiz"] == [okunan]


@pytest.mark.parametrize("beklenen,okunan,dil", [
    ("Bohemian Rhapsody'nin", "ＢＯＨＥＭＩＡＮ RHAPSODY’NIN", "tr"),
    ("IŞIK, hikâye; ÇAĞ", "isik hikaye cag", "tr"),
    ("yapmamış", "YAPMAMIS", "tr"),
    ("değil, yok, hiç", "DEĞİL YOK HİÇ", "tr"),
    ("itiraf eden bir gencin hikâyesi.", "itiraf eden bir gencin hikäyesi.", "tr"),
    ("hâlâ mümkün olduğunu sezdirir.", "hålå mümkün olduğunu sezdirir.", "tr"),
    ("Davul ancak dördüncü dakikayı", "Davıl ancak dördüncü dakikayı", "tr"),
    ("STAIRWAY", "SIAIRWAY", "tr"),
    ("LATE", "|ATE", "tr"),
    ("modern", "rnodern", "tr"),
    ("Don’t stop", "dont stop", "en"),
    ("Led Zeppelin · 1971", "Led Zeppelin • 1971", "tr"),
])
def test_tam_okuma_aksan_ve_sabit_glif_karisimlari(beklenen, okunan, dil):
    assert not kare_denetle(beklenen, okunan, dil=dil)


@pytest.mark.parametrize("beklenen,okunan,gecti", [
    ("RHAPSODY", "HAPSODY", True),
    ("BOHEMIAN", "OHEMIA", True),
    ("Bu şarkı, annesine bir cinayeti", "Bu şarkı, ar", False),
    ("Bu şarkı, arkadaşına yazıldı", "Bu şarkı, ar", True),
    ("Rock tarihinin en ünlü", "ck tarihinin en ü", True),
    ("Rock tarihinin en ünlü", "Rock tari en ü", False),
    ("STAIRWAY", "SIAIRWAY", True),
    ("plak arkası değil", "plak arkası degil", False),
    ("plak arkası gelmiyor", "plak arkası gelmiy", False),
])
def test_animasyonda_yalniz_uclar_kirpilir(beklenen, okunan, gecti):
    assert (not kare_denetle(beklenen, okunan, t=0.4, dil="tr")) is gecti


@pytest.mark.parametrize("anlatim", [True, False])
def test_kararli_parcalar_farkli_karelerden_tamamlanir(anlatim):
    oge = denetim.BeklenenOge("Gece Sinyali", (0, 0, 1, 1), (0, 0), (0, 2), (2, 2), anlatim=anlatim)
    bulgular = denetim.denetle(
        [(0, 0.9, "Gece", ICERIDE), (1, 0.9, "Sinyali", ICERIDE)], {0: 0.5, 1: 1}, [oge],
        {"metin": (0, 0, 1, 1)},
    )
    assert not bulgular


@pytest.mark.parametrize("satirlar,gecti", [
    (("Every story starts with a", "choice."), True),
    (("Every story starts", "choice."), False),
    (("Every story starts with a", "choice. REKLAM"), False),
])
def test_kaydirilan_anlatim_okuma_sirasinda_birlesir(satirlar, gecti):
    alan = (0, 0, 1, 1)
    oge = denetim.BeklenenOge("Every story starts with a choice.", alan, (0, 0.4), (0.4, 2), (2, 2), anlatim=True)
    # Vision okuma sırasını ters verebilir ve satır kutuları birkaç piksel çakışabilir.
    okunan = [(kare, 0.9, satir, kutu) for kare in (0, 1) for satir, kutu in
              zip(reversed(satirlar), ((0.2, 0.24, 0.25, 0.05), ICERIDE))]
    bulgular = denetim.denetle(okunan, {0: 0.2, 1: 0.5}, [oge], {"metin": alan})
    assert (not bulgular) is gecti
    if not gecti:
        assert [(b["t"], b["metin"]) for b in bulgular if b["tur"] == "onaysiz"] == [
            (0.2, " ".join(satirlar)), (0.5, " ".join(satirlar)),
        ]


@pytest.mark.parametrize("kararli", [("The artist", "confirmed the date"), ("The artist reportedl", "confirmed the date")])
def test_anlatimda_gecis_ve_kirpilan_sozcuk_kapsama_sayilmaz(kararli):
    alan = (0, 0, 1, 1)
    metin = "The artist reportedly confirmed the date"
    oge = denetim.BeklenenOge(metin, alan, (0, 0.4), (0.4, 2), (2, 2), anlatim=True)
    okunan = [(kare, 0.9, yazi, ICERIDE) for kare, yazi in enumerate((metin, *kararli))]
    neden, = denetim.denetle(okunan, {0: 0.2, 1: 0.5, 2: 1}, [oge], {"metin": alan})
    assert neden["tur"] == "eksik_cumle" and neden["metin"] == metin
    assert "reportedly" in neden["ayrinti"]


@pytest.mark.parametrize("metin,okumalar,retler", [
    ("RHAPSODY", ("HAPSODY",), set()),
    ("ABCDE", ("ABCD",), set()),
    ("ABCDE", ("ABC", "BCD"), set()),
    ("ABCDE", ("ABC", "ABC"), {"eksik_cumle"}),
    ("ABCDE", ("ABC", "CDE"), set()),
    ("RHAPSODY 1971", ("RHAPSODY 1917", "RHAPSODY 1971"), {"onaysiz"}),
    ("RHAPSODY 7", ("RHAPSODY",), {"eksik_cumle"}),
    ("RHAPSODY NO", ("RHAPSODY",), {"eksik_cumle"}),
])
def test_stilize_yazida_karakter_kapsamasi_ve_korumali_sozcukler(metin, okumalar, retler):
    alan = (0, 0, 1, 1)
    oge = denetim.BeklenenOge(metin, alan, (0, 0), (0, 2), (2, 2))
    okunan = [(kare, 0.9, metin, ICERIDE) for kare, metin in enumerate(okumalar)]
    nedenler = denetim.denetle(okunan, {kare: kare for kare in range(len(okumalar))}, [oge], {"metin": alan})
    assert {n["tur"] for n in nedenler} == retler


def test_ayri_ocr_kutulari_ayni_kararli_karede_birlesir():
    oge = denetim.BeklenenOge("PLAK ARKASI · No. 002", (0, 0, 1, 1), (0, 0), (0, 2), (2, 2))
    # Sağ kutu birkaç piksel daha yukarıda, okuma sırasını x belirler.
    bulgular = denetim.denetle(
        [(0, 0.9, "No. 002", (0.5, 0.19, 0.2, 0.04)), (0, 0.9, "PLAK ARKASI", (0.2, 0.2, 0.3, 0.04))],
        {0: 1}, [oge], {"metin": (0, 0, 1, 1)},
    )
    assert not bulgular


def test_ust_uste_ayni_ocr_kutulari_okuma_sirasi_olusturmaz():
    alan = (0, 0, 1, 1)
    oge = denetim.BeklenenOge("CAT DOG", alan, (0, 0), (0, 2), (2, 2), anlatim=True)
    okunan = [(0, 0.9, yazi, ICERIDE) for yazi in ("CAT", "DOG")]
    assert "onaysiz" in {b["tur"] for b in denetim.denetle(okunan, {0: 1}, [oge], {"metin": alan})}


@pytest.mark.parametrize("metinler,satirlar", [
    (("ALPHA BETA", "BRAND"), ("ALPHA", "BRAND", "BETA")),
    (("BETA GAMMA", "ALPHA BETA GAMMA DELTA"), ("ALPHA", "BETA", "GAMMA", "DELTA", "BETA", "GAMMA")),
])
def test_ortak_bolgedeki_ogelerin_satirlari_ayri_birlesir(metinler, satirlar):
    alan = (0, 0, 1, 1)
    ogeler = [denetim.BeklenenOge(metin, alan, (0, 0), (0, 2), (2, 2)) for metin in metinler]
    okunan = [(0, 0.9, yazi, (0.2, 0.2 + i * 0.07, 0.5, 0.05)) for i, yazi in enumerate(satirlar)]
    assert not denetim.denetle(okunan, {0: 1}, ogeler, {"metin": alan})


@pytest.mark.parametrize("kutu", [None, DISARIDA, ROZET])
def test_anlatim_kendi_bolgesinde_olmali(girdiler, monkeypatch, capsys, kutu):
    okuma(monkeypatch, girdiler, (15, [(0.9, "Günün Programı", ROZET), (0.9, "Öykü başlar.", kutu)]))
    assert denetim.main(girdiler[0]) == 1
    nedenler = json.loads(capsys.readouterr().out)["nedenler"]
    assert {n["tur"] for n in nedenler} == {"alan_disi", "onaysiz"}


@pytest.mark.parametrize("metin,kare", [
    ("Gece Sinyali", 3), ("Günün Programı", 135), ("KAPAK BAŞLIĞI", 33), ("Öykü başlar.", 120),
    ("Straße ikinci Öykü başlar", 81), ("Öykü başlar", 81), ("REKLAM", 239),
])
def test_onayli_metin_de_kendi_zamanina_bagli(girdiler, monkeypatch, capsys, metin, kare):
    okuma(monkeypatch, girdiler, (kare, [(0.9, metin, ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    nedenler = json.loads(capsys.readouterr().out)["nedenler"]
    assert any(n["tur"] == "onaysiz" and n["metin"] == metin for n in nedenler)


@pytest.mark.parametrize("guven", [0.29, 0.3, 0.4, 0.5, 0.9])
def test_belirsiz_yazi_esikleri(girdiler, monkeypatch, capsys, guven):
    okuma(monkeypatch, girdiler, (135, [(guven, "REKLAM", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "onaysiz" and neden["t"] == 4.5
    assert ("belirsiz" in neden["ayrinti"].lower()) == (guven < 0.5)


def test_video_zamanlamadan_uzunsa_son_kare_de_denetlenir(girdiler, monkeypatch, capsys):
    monkeypatch.setattr(denetim, "video_bilgisi", lambda _: (8.5, [i / 30 for i in range(255)]))
    okuma(monkeypatch, girdiler, (254, [(0.9, "REKLAM", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    assert any(n["tur"] == "onaysiz" and n["t"] == 254 / 30
               for n in json.loads(capsys.readouterr().out)["nedenler"])


def test_kararli_anlatim_kutusuna_tasinan_marka_reddedilir(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, girdiler, (15, [(0.9, "Öykü başlar", ICERIDE), (0.9, "Günün Programı", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    nedenler = json.loads(capsys.readouterr().out)["nedenler"]
    assert {n["tur"] for n in nedenler} == {"onaysiz", "alan_disi"}
    assert all(n["metin"] == "Günün Programı" for n in nedenler)


def test_ayni_geciste_giden_ve_gelen_anlatim_parcalari():
    alan = (0, 0, 1, 1)
    giden = denetim.BeklenenOge("Bu şarkı, arkadaşına yazıldı", alan, (0, 0), (0, 1), (1, 1.4))
    gelen = denetim.BeklenenOge("İtiraf eden bir gencin hikâyesi", alan, (1, 1.4), (1.4, 3), (3, 3))
    okunan = [(0, 0.9, "Bu şarkı, ar", ICERIDE),
              (0, 0.9, "İtiraf eden bir ge", (0.2, 0.24, 0.5, 0.05))]
    assert not denetim.denetle(okunan, {0: 1.2}, [giden, gelen], {"metin": alan}, dil="tr")
    birlesik = [(0, 0.9, "Bu şarkı, itiraf eden bir ge", ICERIDE)]
    bulgular = denetim.denetle(birlesik, {0: 1.2}, [giden, gelen], {"metin": alan}, dil="tr")
    assert [b["tur"] for b in bulgular] == ["onaysiz"]


@pytest.mark.parametrize("kunye", ["Gece Sinyali", "Kayıt Odası", "@aydefteri"])
def test_kunye_kanal_json_alternatifleri(girdiler, monkeypatch, kunye):
    okuma(monkeypatch, girdiler, (210, [(0.9, kunye, ICERIDE), (0.9, "Gunun Programi", PROGRAM_SONU)]))
    assert denetim.main(girdiler[0]) == 0


def test_eski_izinli_logo_metinleri_profilde_logo_alani_olmadan_okunur(girdiler, monkeypatch):
    argv, _ = girdiler
    Path(argv[3]).write_text(json.dumps({"metin": ["KAPAK BAŞLIĞI"], "marka": ["LOGO"]}))
    okuma(monkeypatch, girdiler, (210, [
        (0.9, "Gece Sinyali", ICERIDE), (0.9, "GÜNÜN PROGRAMI", PROGRAM_SONU),
        (0.9, "LOGO", (0.22, 0.45, 0.3, 0.05)),
    ]))
    assert denetim.main(argv) == 0


@pytest.mark.parametrize("kare", [15, 30, 210])
def test_bir_kararli_video_karesinde_yazi_okunmayabilir(girdiler, monkeypatch, kare):
    okuma(monkeypatch, girdiler, (kare, []))
    assert denetim.main(girdiler[0]) == 0


def test_kapakta_yazi_okunmali(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, girdiler, ("kapak", []))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "eksik_cumle"


def test_oge_ve_video_gecis_sinirlari(girdiler, monkeypatch, capsys):
    argv, cagrilar = girdiler
    kanal_yolu = Path(argv[-1])
    kanal = json.loads(kanal_yolu.read_text())
    kanal["profil"]["ocr_gecis"] = {"anlatim": [1.5, 0.5]}
    zamanlama = json.loads(Path(argv[1]).read_text())
    alanlar = denetim.guvenli_alanlar(kanal["profil"])
    ogeler, _ = denetim.beklenen_ekran(zamanlama, kanal, ["Kapak"], [], None, [], 8, alanlar)
    oge = ogeler[0]
    assert oge.giris_penceresi == pytest.approx((0.2, 0.8))
    assert oge.cikis_penceresi == pytest.approx((2, 2.2))
    # Birbirine binen ilk çıkış ve ikinci giriş yalnız bir kez sayılır.
    denetim.gecis_butcesi(ogeler, 8)
    kanal["profil"]["ocr_gecis"].update(rozet=[1, 2.5], kunye_sn=0.5)
    kanal_yolu.write_text(json.dumps(kanal))
    okuma(monkeypatch, girdiler)
    assert denetim.main(argv) == 2
    rapor = json.loads(capsys.readouterr().out)
    assert not rapor["gecti"] and "%20" in rapor["hata"]
    assert cagrilar == []


PA_KOK = Path(os.environ.get("OCR_PA_KOK", str(
    Path.home() / "Developer/Easter Egg Lab/.claude/worktrees/bid-asama1-83180a/kanallar/plak-arkasi/bolumler"
)))
BID_ORNEK = denetim.DEPO / "kanallar/before-it-drops/bolumler/deneme-kabul"


@pytest.mark.parametrize("bolum_adi", [
    "s002-bohemian-rhapsody", "s003-hotel-california", "s004-stairway-to-heaven",
])
def test_pa_eski_bolum_izinlileri_onayli_ekran_yazilarindan_gelir(bolum_adi):
    bolum = PA_KOK / bolum_adi
    if not bolum.is_dir():
        pytest.skip("salt okunur PA kabul bölümü yok")
    video, zamanlama, _, _, metinler = denetim.bolum_girdileri(bolum)
    onayli = json.loads((bolum / "script/texts.json").read_text())["texts"]
    assert video == bolum / "publish/final.mp4"
    assert metinler and any(s["kapak"] for s in metinler)
    assert {s["text"] for s in metinler} <= {s["text"] for s in onayli if s["kind"] != "header"}
    assert all(s["kind"] == "narration" for s in zamanlama["lines"])
    assert denetim.kip_sec(bolum) == "texts"


def test_pa_events_json_kaynak_olarak_okunmaz(monkeypatch):
    bolum = PA_KOK / "s002-bohemian-rhapsody"
    if not bolum.is_dir():
        pytest.skip("salt okunur PA kabul bölümü yok")
    asil = denetim.json_oku

    def json_oku(yol):
        assert yol.name != "events.json"
        return asil(yol)

    monkeypatch.setattr(denetim, "json_oku", json_oku)
    denetim.bolum_girdileri(bolum)


@pytest.mark.parametrize("okunan,gecti", [
    ("PLAK ARKASI : NO 001", True),
    ("PLAK ARKASIN NO. 001", False),
    ("PLAK ARKASIY", False),
    ("PLAK ARKASI C No. 1", False),
    ("PLAE ARKASI NO 001", False),
    ("NO 001", False),  # Kararlı karede künye tek başına bu parçayla tamamlanamaz.
    ("PLAK ARKASI NO-002", False),
    ("PLAK ARKASINY NO 001", False),
    ("PLAKN ARKASI NO 001", False),
    ("PLAK ARKASI 1993 NO 001", False),
    ("PLAM ARKASI NO 001", False),
    ("PLAK ARKASI NO 00!1", False),
])
def test_seri_kunyesinde_yalniz_normal_ayraclar_katlanir(okunan, gecti):
    assert (not kare_denetle("PLAK ARKASI · No. 001", okunan, dil="tr")) is gecti


@pytest.mark.parametrize("zaman,kutu,gecti", [
    (12.8, (0.22, 0.38, 0.48, 0.13), True),
    (14.166667, (0.22, 0.38, 0.48, 0.13), True),
    (14.166667, (0.22, 0.52, 0.48, 0.05), False),
    (1.2, (0.22, 0.38, 0.48, 0.13), False),
])
def test_bid_gercek_kanal_logosu_ve_kapanis(zaman, kutu, gecti):
    if not BID_ORNEK.is_dir():
        pytest.skip("BID kabul bölümü yok")
    _, zamanlama, kanal, baslik, metinler = denetim.bolum_girdileri(BID_ORNEK)
    alanlar = denetim.guvenli_alanlar(kanal["profil"])
    ogeler, kapak = denetim.beklenen_ekran(zamanlama, kanal, baslik, [], None, metinler, zamanlama["dur"], alanlar)
    markalar = [o for o in ogeler if o.metin in ("BID", "Before It Drops", "Before the Premiere")
                and o.kararli[1] == zamanlama["dur"]]
    assert {o.metin for o in markalar} == {"BID", "Before It Drops", "Before the Premiere"}
    bid, = [o for o in markalar if o.metin == kanal["marka"]["logo_yazisi"]]
    assert bid.bolge == alanlar["logo"] and bid.eksik_turu != "kunye_yok"
    assert [o.metin for o in kapak] == ["PLACEHOLDER"]
    okunan = [
        (0, 0.9, "BID", kutu),
        (0, 0.9, "BEFORE IT DROPS", (0.21, 0.516, 0.51, 0.023)),
        (0, 0.9, "BEFORE THE PREMIERE", (0.29, 0.554, 0.35, 0.014)),
    ]
    assert (not denetim.denetle(okunan, {0: zaman}, markalar, alanlar)) is gecti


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
    okuma(monkeypatch, girdiler)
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
    okuma(monkeypatch, girdiler)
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
    secilen = denetim.ornekler(zamanlama, sure, zamanlar, [])
    assert sure == 59 and len(secilen) == 592  # 590 düzenli örnek, bir son kare, bir cümle ortası; kapak ayrıca.
    assert 4 not in secilen and 602 in secilen
    yollar = denetim.video_kareleri_cikar(video, secilen, tmp_path, 32)
    with Image.open(yollar[secilen.index(602)]) as kare:
        assert min(kare.convert("RGB").getpixel((16, 16))) > 240
    with Image.open(yollar[secilen.index(3)]) as kare:
        assert max(kare.convert("RGB").getpixel((16, 16))) < 16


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
    assert ocr.kareleri_oku([kare], kutulu=True, yazi_kutulu=True) == [(yol, guven, metin, kutu, None)]


def test_vision_yazi_kutusu_istege_bagli_ve_metin_sekmeleri_korunur(monkeypatch, tmp_path):
    import ocr

    kare = tmp_path / "kare.jpg"
    metin = "›\tIMPOSSIBLE ROUTE 7"
    sonuc = subprocess.CompletedProcess([], 0, (
        f"OCR\t2\n{kare}\t0.6\t0.1\t0.2\t0.3\t0.4\t0.15\t0.2\t0.24\t0.4\t{metin}\n"
    ).encode())
    monkeypatch.setattr(ocr, "ocr_ikili", lambda: tmp_path / "ocr")
    monkeypatch.setattr(ocr.subprocess, "run", lambda *_, **__: sonuc)

    yol, guven, okuma, satir_kutusu, yazi_kutusu = ocr.kareleri_oku([kare], kutulu=True, yazi_kutulu=True)[0]
    assert (yol, guven, okuma) == (kare, 0.6, metin)
    assert satir_kutusu == pytest.approx((0.1, 0.2, 0.3, 0.4))
    assert yazi_kutusu == pytest.approx((0.15, 0.2, 0.24, 0.4))
    assert ocr.kareleri_oku([kare], kutulu=True) == [(yol, guven, metin, satir_kutusu)]
    assert ocr.kareleri_oku([kare]) == [(yol, guven, metin)]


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


def test_ocr11_texts_bulgulari_gecit_degildir(tmp_path, monkeypatch, capsys):
    bolum, publish = tmp_path, tmp_path / "publish"
    publish.mkdir()
    (publish / "cover.jpg").touch()
    video = publish / "final.mp4"
    zamanlama = {"lines": [{"t0": 0, "t1": 0.5}]}
    kanal = {"profil": {"kare": {"w": 100, "h": 100}, "metin": {"x0": 0, "y0": 0, "x1": 100, "y1": 100}}}
    monkeypatch.setattr(denetim, "bolum_girdileri", lambda _: (video, zamanlama, kanal, ["COVER"], []))
    monkeypatch.setattr(denetim, "video_bilgisi", lambda *_a, **_k: (1, [i / 30 for i in range(30)], 30))
    monkeypatch.setattr(denetim, "texts_kayitlari", lambda *_a, **_k: [[] for _ in _a[1]])
    monkeypatch.setattr(denetim, "ocr_dosyalarini_hazirla",
                        lambda _v, _k, secilen, dizin, _b: ({i: dizin / str(i) for i in secilen}, dizin / "kapak"))
    monkeypatch.setattr(denetim, "kareleri_oku", lambda kareler, **_: [
        (kareler[0], 0.95, "ONAYSIZ", ICERIDE), (kareler[-1], 0.95, "COVER", ICERIDE),
    ])
    assert denetim.main(["--bolum", str(bolum)]) == 0
    rapor = json.loads(capsys.readouterr().out)
    assert rapor["kip"] == "texts" and rapor["gecit"] is False and rapor["bilgi"] is True
    assert [n["tur"] for n in rapor["nedenler"]] == ["onaysiz"]


def test_ocr11_konumsal_arayuz_ajanli_bolumu_reddeder(tmp_path, capsys):
    (tmp_path / ".ajan-kodu").touch()
    yollar = [str(tmp_path / ad) for ad in ("publish/final.mp4", "script/lines.json", "izinli.json", "kanal.json")]
    assert denetim.main([*yollar[:2], "--izinli", yollar[2], "--kanal", yollar[3]]) == 2
    assert "--bolum" in json.loads(capsys.readouterr().out)["hata"]


@pytest.fixture
def katman_girdileri(tmp_path, monkeypatch):
    import numpy as np
    from PIL import Image

    (tmp_path / ".ajan-kodu").touch()
    review = tmp_path / "review"
    ret = review / "ocr-ret"
    ret.mkdir(parents=True)
    (ret / "eski.jpg").touch()
    video = review / "sahne.mp4"
    video.write_bytes(b"sahne")
    kapak = review / "kapak-sahne.png"
    Image.new("RGB", (100, 200), "white").save(kapak)
    script = tmp_path / "script"
    script.mkdir()
    profil = {"kare": {"w": 100, "h": 200, "fps": 30}, "metin": {"x0": 10, "y0": 20, "x1": 90, "y1": 120}}
    for ad, veri in {
        "kanal": {"profil": profil},
        "lines": {"lines": []},
        "texts": {"texts": [{"id": "sign", "kind": "sign", "text": "THE SEQUEL IS NOT CONFIRMED 2028"}]},
        "narration": {"baslik": "APPROVED OVERLAY ONLY"},
    }.items():
        (script / f"{ad}.json").write_text(json.dumps(veri))

    def kareler(kaynak, kapak_yolu, secilen, dizin, boyut, **_):
        assert (kaynak, kapak_yolu) == (video, kapak)
        dizin.mkdir()
        yollar = {i: dizin / f"{i}.jpg" for i in secilen}
        for yol in yollar.values():
            Image.new("RGB", (100, 200), "white").save(yol)
        return yollar, kapak

    monkeypatch.setattr(denetim, "video_bilgisi", lambda yol, *, fps_ile: (1, [i / 30 for i in range(7)], 30))
    monkeypatch.setattr(denetim, "katman_kucuk_kareler", lambda *_, **__: np.zeros((7, 25, 12), dtype=np.uint8))
    monkeypatch.setattr(denetim, "ocr_dosyalarini_hazirla", kareler)
    return tmp_path, video


def test_katman_gecidi_kare_secimi_sha_ve_ret_kaniti(katman_girdileri, monkeypatch, capsys):
    import hashlib
    from PIL import Image

    bolum, video = katman_girdileri
    monkeypatch.setattr(denetim.secrets, "randbelow", lambda n: 1)

    def vision(yollar, **_):
        assert [yol.stem for yol in yollar] == ["1", "4", "6", "kapak-sahne"]
        return [
            (yollar[0], 0.95, "NOT CONFIRMED 2028", ICERIDE),
            (yollar[1], 0.25, "UFO", ICERIDE),
            (yollar[2], 0.99, "CONFIRMED 2027", DISARIDA),
            (yollar[3], 0.98, "APPROVED OVERLAY ONLY", ICERIDE),
        ]

    monkeypatch.setattr(denetim, "kareleri_oku", vision)
    assert denetim.main(["--bolum", str(bolum)]) == 1
    rapor = json.loads(capsys.readouterr().out)
    assert (rapor["kip"], rapor["gecit"], rapor["kare_sayisi"]) == ("katman", True, 4)
    assert rapor["sahne_sha256"] == hashlib.sha256(video.read_bytes()).hexdigest()
    assert [(n["tur"], n["metin"]) for n in rapor["nedenler"]] == [
        ("onaysiz", "UFO"), ("onaysiz", "CONFIRMED 2027"), ("alan_disi", "CONFIRMED 2027"),
        ("onaysiz", "APPROVED OVERLAY ONLY"),
    ]
    assert rapor["nedenler"][-1]["t"] is None
    assert not (bolum / "review/ocr-ret/eski.jpg").exists()
    for bulgu in rapor["nedenler"]:
        with Image.open(bolum / bulgu["kare"]) as resim:
            assert resim.format == "JPEG"
            assert any(r > 170 and g < 100 and b < 100 for _, (r, g, b) in resim.getcolors(64_000))
    assert "secilen" not in rapor


@pytest.mark.parametrize("kapak", [False, True], ids=["sahne", "kapak"])
@pytest.mark.parametrize(("metin", "yazi_kutusu", "turler", "kenar"), [
    pytest.param("IMPOSSIBLE ROUTE ›", "0.12\t0.2\t0.798\t0.1", [], None, id="t0"),
    pytest.param("IMPOSSIBLE ROUTE", "0.12\t0.2\t0.821\t0.1", ["alan_disi"], 12, id="yazi-siniri-asiyor"),
    pytest.param("IMPOSSIBLE ROUTE X", "0.12\t0.2\t0.825\t0.1", ["onaysiz", "alan_disi"], 12, id="son-harf"),
    pytest.param("IMPOSSIBLE ROUTE 7", "0.12\t0.2\t0.825\t0.1", ["onaysiz", "alan_disi"], 12, id="son-rakam"),
    pytest.param("IMPOSSIBLE ROUTE ›", None, ["alan_disi"], 7, id="eski-bicim"),
    pytest.param("IMPOSSIBLE ROUTE ›", "0.12\t0.2\t0\t0.1", ["alan_disi"], 7, id="gecersiz-yazi-kutusu"),
])
def test_katman_guvenli_alan_yazi_kutusuna_bakar(
    katman_girdileri, monkeypatch, capsys, kapak, metin, yazi_kutusu, turler, kenar,
):
    import ocr
    from PIL import Image

    bolum, _ = katman_girdileri
    (bolum / "script/texts.json").write_text(json.dumps({
        "texts": [{"id": "sign", "kind": "sign", "text": "IMPOSSIBLE ROUTE"}],
    }))
    kanal_yolu = bolum / "script/kanal.json"
    kanal = json.loads(kanal_yolu.read_text())
    profil = kanal["profil"]
    profil["sahne_metin"] = {**profil["metin"], "x0": 6, "x1": 100 if kapak else 94}
    profil["kapak_metin"] = {**profil["metin"], "x0": 6, "x1": 94 if kapak else 100}
    kanal_yolu.write_text(json.dumps(kanal))

    def vision(komut, **_):
        kare = komut[-1] if kapak else komut[1]
        satir = f"{kare}\t0.95\t0.078\t0.2\t0.867\t0.1\t"
        if yazi_kutusu is not None:
            satir = f"OCR\t2\n{satir}{yazi_kutusu}\t"
        return subprocess.CompletedProcess(komut, 0, f"{satir}{metin}\n".encode())

    monkeypatch.setattr(ocr, "ocr_ikili", lambda: bolum / "ocr")
    monkeypatch.setattr(ocr.subprocess, "run", vision)
    assert denetim.main(["--bolum", str(bolum)]) == int(bool(turler))
    nedenler = json.loads(capsys.readouterr().out)["nedenler"]
    assert [n["tur"] for n in nedenler] == turler
    if nedenler:
        assert all((n["t"] is None) == kapak for n in nedenler)
        with Image.open(bolum / nedenler[0]["kare"]) as resim:
            r, g, b = resim.getpixel((kenar + 1, 50))
            assert r > 170 and g < 100 and b < 100
            if kenar == 12:
                assert min(resim.getpixel((8, 50))) > 200


@pytest.mark.parametrize(("onayli", "okuma", "dil", "gecti"), [
    ("IMPOSSIBLE ROUTE", "POSSIBLE ROUTE", "en", False),
    ("IMPOSSIBLE ROUTE", "IMPOSSIBLE ROUT", "en", False),
    ("UNCONFIRMED", "CONFIRMED", "en", False),
    ("Kanıtsız", "Kanıt", "tr", False),
    ("THE SEQUEL IS NOT CONFIRMED", "CONFIRMED", "en", False),
    ("THE SEQUEL IS NOT CONFIRMED", "SEQUEL", "en", True),
    ("THE SEQUEL IS NOT CONFIRMED", "IS", "en", False),
    ("THE SEQUEL IS NOT CONFIRMED", "NOT CONFIRMED", "en", True),
    ("THE SEQUEL IS NOT CONFIRMED", "IS NOT", "en", True),
    ("THE SEQUEL IS NOT CONFIRMED", "THE SEQUEL IS NOT CONFIRMED", "en", True),
    ("BURN THE MAP", "BUM THE MAP", "en", False),
    ("CLOUD", "DOUD", "en", False),
    ("FILM", "FLLM", "en", False),
    ("FILM", "F1LM", "en", False),
    ("IMPOSSIBLE ROUTE", "IMPOSSIBLE R0UTE", "en", False),
    ("ROUTE 2028", "ROUTE 2027", "en", False),
    ("ROUTE 2028", "Route, 2028!", "en", True),
    ("ÇAĞLA, KANIT!", "cagla kanit", "tr", True),
    ("geliyor", "gelmiyor", "tr", False),
    ("gelmiyor", "geliyor", "tr", False),
    ("bakacak", "bakmayacak", "tr", False),
    ("bakmayacak", "bakacak", "tr", False),
])
def test_katman_sahne_sozcukleri(tmp_path, onayli, okuma, dil, gecti):
    assert (not _sahne_bulgulari(tmp_path, [onayli], [okuma], dil)) == gecti


@pytest.mark.parametrize("yon", ["once", "sonra"])
@pytest.mark.parametrize(("olumsuz", "dil"), [
    ("not", "en"), ("no", "en"), ("never", "en"), ("doesn’t", "en"),
    ("none", "en"), ("nobody", "en"), ("nothing", "en"), ("neither", "en"),
    ("nor", "en"), ("without", "en"), ("değil", "tr"), ("yok", "tr"),
    ("hiç", "tr"), ("asla", "tr"), ("olmayan", "tr"), ("olmadan", "tr"),
    ("gelmiyor", "tr"), ("bakmayacak", "tr"),
])
def test_katman_olumsuzlugun_iki_komsulugunu_korur(tmp_path, olumsuz, dil, yon):
    kayit = f"{olumsuz} FILM" if yon == "once" else f"FILM {olumsuz}"
    assert _sahne_bulgulari(tmp_path, [kayit], ["FILM"], dil)


def _sahne_bulgulari(tmp_path, onayli, satirlar, dil="en"):
    from PIL import Image

    kare = tmp_path / "sahne.jpg"
    Image.new("RGB", (100, 200), "white").save(kare)
    okunan = [(kare, 0.99, metin, (0.2, 0.2 + sira * 0.1, 0.5, 0.07))
              for sira, metin in enumerate(satirlar)]
    return denetim.sahne_denetle(okunan[::-1], {kare: 0.5}, None, {"metin": (0, 0, 1, 1)},
                                 onayli, dil, tmp_path / "ret")


def test_katman_ayri_izinli_parcalar_ayni_karede_yeni_ifade_kuramaz(tmp_path):
    bulgular = _sahne_bulgulari(tmp_path, ["THE SEQUEL IS NOT CONFIRMED"], ["SEQUEL", "CONFIRMED"])
    assert [(b["tur"], b["metin"], b["ayrinti"], b["kare"]) for b in bulgular] == [
        ("onaysiz", "SEQUEL CONFIRMED", "Satırlar birlikte onaysız okunuyor", "review/ocr-ret/1.jpg"),
    ]


@pytest.mark.parametrize(("onayli", "satirlar", "gecti"), [
    (["THE SEQUEL IS NOT CONFIRMED"], ["THE SEQUEL IS", "NOT CONFIRMED"], True),
    (["THE SEQUEL IS NOT CONFIRMED"], ["IS NOT", "CONFIRMED"], True),
    (["THE SEQUEL", "IMPOSSIBLE ROUTE"], ["THE SEQUEL", "IMPOSSIBLE", "ROUTE"], True),
    (["THE SEQUEL", "IMPOSSIBLE ROUTE"], ["SEQUEL", "IMPOSSIBLE ROUTE"], False),
    (["IMPOSSIBLE ROUTE", "THE SEQUEL"], ["ROUTE", "IMPOSSIBLE", "THE SEQUEL"], False),
    (["THE SEQUEL", "IMPOSSIBLE ROUTE"], ["THE SEQUEL", "THE SEQUEL"], False),
    (["SEQUEL", "THE SEQUEL IS CONFIRMED"], ["SEQUEL", "CONFIRMED"], False),
    (["NEW", "NEW GAME", "GAME NIGHT"], ["NEW", "GAME", "NIGHT"], True),
])
def test_katman_satir_gruplari_okuma_sirasinda_eslesir(tmp_path, onayli, satirlar, gecti):
    assert (not _sahne_bulgulari(tmp_path, onayli, satirlar)) == gecti


@pytest.mark.parametrize("fps", [1, 10, 23.976, 24, 29.97, 30, 50, 59.94, 60, 120])
def test_katman_iki_saniye_ondaligi_her_baslangic_ve_kaymada_orneklenir(monkeypatch, fps):
    import math

    adim = max(1, math.floor(fps / 10))
    gorunme = math.ceil(fps / 5)
    for adet in range(1, 4 * gorunme + 2):
        for kayma in range(adim):
            monkeypatch.setattr(denetim.secrets, "randbelow", lambda n: kayma)
            ornekler = denetim.katman_ornekleri(adet, fps)
            assert ornekler == sorted(set([*range(kayma, adet, adim), adet - 1]))
            for bas in range(adet - gorunme + 1):
                assert any(bas <= i < bas + gorunme for i in ornekler)


def test_katman_ara_kare_degisiminde_araligin_tumu_okunur():
    import numpy as np

    kareler = np.zeros((7, 33, 33), dtype=np.uint8)
    kareler[2, 32, 32] = 1
    kareler[5, :3, :16] = 1
    kareler[5, 3, :11] = 1  # 59 / 256: eşik değeri aralığı genişletmez.
    assert denetim.katman_degisen_ornekler(kareler, [0, 3, 6]) == [0, 1, 2, 3, 6]


def test_katman_ocr_ek_kareleri_sayar_ve_kanal_dilini_kullanir(katman_girdileri, monkeypatch, capsys):
    import numpy as np

    bolum, _ = katman_girdileri
    yol = bolum / "script/kanal.json"
    yol.write_text(json.dumps({**json.loads(yol.read_text()), "dil": "tr"}))
    kucuk = np.zeros((7, 25, 12), dtype=np.uint8)
    kucuk[2] = 16
    monkeypatch.setattr(denetim.secrets, "randbelow", lambda _: 0)
    monkeypatch.setattr(denetim, "katman_kucuk_kareler", lambda *_, **__: kucuk)

    def vision(yollar, *, dil, **_):
        assert dil == "tr"
        assert [yol.stem for yol in yollar] == ["0", "1", "2", "3", "6", "kapak-sahne"]
        return []

    monkeypatch.setattr(denetim, "kareleri_oku", vision)
    assert denetim.main(["--bolum", str(bolum)]) == 0
    assert json.loads(capsys.readouterr().out)["kare_sayisi"] == 6


@pytest.mark.parametrize("sure_asimi", ["degisim", "vision"])
def test_katman_zaman_asiminda_gecit_kapali_kalir(katman_girdileri, monkeypatch, capsys, sure_asimi):
    bolum, _ = katman_girdileri
    cagrilar = []

    def zaman_asimi(*_, **__):
        cagrilar.append(sure_asimi)
        raise subprocess.TimeoutExpired(sure_asimi, 1)

    monkeypatch.setattr(denetim, "kareleri_oku",
                        zaman_asimi if sure_asimi == "vision" else lambda *_, **__: pytest.fail("Vision çağrıldı"))
    if sure_asimi == "degisim":
        monkeypatch.setattr(denetim, "katman_kucuk_kareler", zaman_asimi)
    assert denetim.main(["--bolum", str(bolum)]) == 2
    assert cagrilar == [sure_asimi]
    rapor = json.loads(capsys.readouterr().out)
    assert rapor["gecti"] is False and rapor["kare_sayisi"] == 0


@pytest.mark.parametrize("kip", ["fark", "texts"])
def test_sablon_katman_kipini_zorunlu_kilar(katman_girdileri, capsys, kip):
    bolum, _ = katman_girdileri
    assert denetim.main(["--bolum", str(bolum), "--kip", kip]) == 2
    assert "katman" in json.loads(capsys.readouterr().out)["hata"]


def test_katman_sahne_videosu_olmadan_kosulamaz(katman_girdileri, capsys):
    bolum, video = katman_girdileri
    video.unlink()
    assert denetim.main(["--bolum", str(bolum)]) == 2
    assert "review/sahne.mp4" in json.loads(capsys.readouterr().out)["hata"]
    assert not (bolum / "review/ocr-ret").exists()


def test_bindirme_uyarisi_sahne_gecidini_etkilemez(katman_girdileri, monkeypatch, capsys):
    from PIL import Image

    bolum, _ = katman_girdileri
    (bolum / "script/lines.json").write_text(json.dumps({
        "lines": [{"id": "hook", "text": "Bring the light back", "t0": 0, "t1": 1}],
    }))
    (bolum / "review/bindirme-texts.json").write_text(json.dumps({
        "w": 100, "h": 200, "fps": 30, "ornekler": [{"kare": 15, "kutular": [
            {"id": "narration-hook", "text": "Bring the light back", "x0": 15, "y0": 90, "x1": 85, "y1": 140},
            {"id": "prog", "text": "PREMIERE", "x0": 10, "y0": 20, "x1": 80, "y1": 45},
        ]}],
    }))
    ornekler = bolum / "review/bindirme-ocr"
    ornekler.mkdir()
    Image.new("RGBA", (100, 200), (0, 0, 0, 0)).save(ornekler / "kare-15.png")

    def vision(yollar, **_):
        if not yollar[0].name.startswith("kutu-"):
            return []
        with Image.open(yollar[0]) as kirpim:
            assert kirpim.size == (98, 78)
            assert kirpim.getpixel((0, 0)) == (24, 35, 56)
        return [(yollar[0], 0.99, "Bring the light", ICERIDE),
                (yollar[1], 0.99, "PREMIER", ICERIDE)]

    monkeypatch.setattr(denetim, "kareleri_oku", vision)
    assert denetim.main(["--bolum", str(bolum)]) == 0
    rapor = json.loads(capsys.readouterr().out)
    assert rapor["gecti"] and not rapor["nedenler"]
    assert rapor["uyarilar"] == [
        {"tur": "bindirme_ocr", "id": "narration-hook", "eksik": "Okunmayan sözcükler: back"},
    ]


def test_katman_ret_kanitlari_yirmi_kareyle_sinirli(tmp_path):
    from PIL import Image

    kareler = [tmp_path / f"{i}.jpg" for i in range(22)]
    for kare in kareler:
        Image.new("RGB", (100, 200)).save(kare)
    kapak = kareler[-1]
    okunan = [(kare, 1, "UFO", ICERIDE) for kare in kareler]
    zamanlar = {kare: i / 30 for i, kare in enumerate(kareler[:-1])}
    ret = tmp_path / "ocr-ret"
    nedenler = denetim.sahne_denetle(okunan, zamanlar, kapak, {"metin": (0, 0, 1, 1)}, [], "en", ret)
    assert len(nedenler) == 22 and len(list(ret.glob("*.jpg"))) == 20
    assert nedenler[-1]["kare"] == "review/ocr-ret/1.jpg"
    assert sum(n["kare"] is None for n in nedenler) == 2


@pytest.mark.parametrize("sapma", [None, "s0", "s5-final", "s7-chromium", "s7-ffmpeg", "s8", "s9", "t0", "t5"])
def test_kabul_betigi_senaryolari_ve_final_kirpmalarini_zorunlu_tutar(tmp_path, sapma):
    depo = tmp_path / "depo"
    tests = depo / "tests"
    tests.mkdir(parents=True)
    shutil.copyfile(Path(__file__).with_name("kabul_ocr.sh"), tests / "kabul_ocr.sh")
    sablon = depo / "animasyon/sablon"
    sablon.mkdir(parents=True)
    (sablon / "build.sh").write_text('''
test "$DENEME" = 1 || exit 9
case "${PWD##*/}" in
  .ocr-kabul-s7.*)
    case "$OCR_SAPMA" in
      s7-chromium) echo 'render stopped: browserType.launch: Failed to launch chromium' ;;
      s7-ffmpeg) echo 'ffmpeg failed for worker 0: ffmpeg is not installed (or not on PATH)' ;;
      *) echo 'hata: sahne.mp4: nb_read_frames: beklenen 432, ölçülen 30' ;;
    esac
    exit 1 ;;
esac
''')
    for ad in ("sahne.html", "kapak-sahne.html"):
        (sablon / ad).touch()
    bid = depo / "kanallar/before-it-drops/bolumler/deneme-kabul"
    for ad in ("src", "script", "research", "stil", "fonts", "tools"):
        (bid / ad).mkdir(parents=True)
    (bid / "bolum.json").write_text("{}")
    (bid / "src/sahne.js").write_text("export function drawScene() {}")
    (bid / "src/kapak.js").write_text("export function drawCover() {}")
    (bid / "script/narration.json").write_text('{"lines":[{"text":"One two three."}]}')
    sahte_python = tmp_path / "ocr-python"
    sahte_python.write_text('#!/bin/sh\nexec "$OCR_TEST_PYTHON" "$OCR_TEST_SHIM" "$@"\n')
    shim = tmp_path / "ocr-shim.py"
    shim.write_text('''
import json
import os
from pathlib import Path
import sys

args = sys.argv[1:]
sapma = os.environ["OCR_SAPMA"]
if args[0] == "-":
    if len(args) == 3 and Path(args[1]).name == "depo":
        ad = Path(args[2]).name.split(".")[1][len("ocr-kabul-"):]
        print(json.dumps({"gecti": sapma != ad + "-final"}))
        sys.exit(sapma == ad + "-final")
    os.execv(sys.executable, [sys.executable, *args])
if len(args) == 4:
    assert args[3] == "--kip=texts"
    print(json.dumps({"kip": "texts", "nedenler": [], "kare_sayisi": 0}))
    sys.exit(2)
bolum = Path(args[2])
ad = bolum.name.split(".")[1][len("ocr-kabul-"):]
assert (bolum / ".ajan-kodu").is_file() == (ad != "deneme-kabul")
if ad.startswith("t"):
    texts = json.loads((bolum / "script/texts.json").read_text())["texts"]
    assert [s["text"] for s in texts] == ["THE SEQUEL IS NOT CONFIRMED", "IMPOSSIBLE ROUTE"]
    assert all(s["kind"] == "sign" for s in texts)
if ad in ("s8", "t5"):
    sahne = (bolum / "src/sahne.js").read_text()
    assert "kare < 151 || kare >= 157" in sahne and "SEQUEL CONFIRMED 2027" in sahne
kod = int(ad in ("s1", "s2", "s3", "s4", "s5", "s8", "s9", "t1", "t2", "t3", "t4", "t5"))
if sapma == ad and ad in ("s0", "t0"):
    kod = 1
tur = "alan_disi" if sapma == ad == "s8" else "onaysiz"
if ad in ("s8", "t5") and sapma != "t5":
    zaman = 151 / 30
else:
    zaman = None if ad == "s9" and sapma != "s9" else 0.3
kare = "review/ocr-ret/1.jpg"
if kod:
    (bolum / kare).parent.mkdir(parents=True)
    (bolum / kare).touch()
print(json.dumps({"kip": "katman", "gecit": True, "gecti": not kod, "sahne_sha256": "a" * 64,
                  "nedenler": [{"tur": tur, "metin": "UFO", "t": zaman, "kare": kare}] if kod else [],
                  "kare_sayisi": 10}))
sys.exit(kod)
''')
    sahte_python.chmod(0o755)
    sonuc = subprocess.run(["sh", str(tests / "kabul_ocr.sh")], capture_output=True, text=True, timeout=30,
                           env={**os.environ, "TMPDIR": str(tmp_path), "OCR_PYTHON": str(sahte_python),
                                "OCR_PA_KOK": str(tmp_path / "pa"), "OCR_SAPMA": sapma or "",
                                "OCR_TEST_PYTHON": sys.executable, "OCR_TEST_SHIM": str(shim)})
    assert sonuc.returncode == int(sapma is not None), (sonuc.stdout, sonuc.stderr)
    cikti = Path(sonuc.stdout.splitlines()[0])
    assert cikti.parent == tmp_path
    assert (cikti / "s9/review/ocr-ret/1.jpg").is_file()
    if sapma in ("s7-chromium", "s7-ffmpeg"):
        assert not (cikti / "s7.json").exists()
    else:
        assert json.loads((cikti / "s7.json").read_text())["yapim_kodu"] == 1
    assert (cikti / "deneme-kabul-final.json").is_file()
    assert not list(bid.parent.glob(".ocr-kabul-*"))
    assert not (bid / ".ajan-kodu").exists()


@pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg kurulu değil")
def test_final_duman_testi_bindirme_pngsi_yerine_finalin_asil_karesini_kirpar(tmp_path, monkeypatch):
    from PIL import Image

    review = tmp_path / "review"
    review.mkdir()
    video = review / "final.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=black:s=64x64:r=30:d=0.1",
                    "-vf", "drawbox=c=white:t=fill:enable='eq(n,1)'", "-c:v", "libx264",
                    "-threads", "1", str(video)], check=True, timeout=15)
    (review / "bindirme-texts.json").write_text(json.dumps({
        "w": 64, "h": 64, "fps": 30, "ornekler": [{"kare": 1, "kutular": [
            {"id": "narration-hook", "text": "The pilot", "x0": 20, "y0": 25, "x1": 44, "y1": 32},
            {"id": "prog", "text": "Before", "x0": 0, "y0": 0, "x1": 64, "y1": 11},
        ]}],
    }))

    def vision(yollar, **_):
        assert len(yollar) == 1  # Final only measures narration, not the program badge.
        with Image.open(yollar[0]) as resim:
            assert resim.size == (52, 35)
            assert all(min(kanallar) > 240 for _, kanallar in resim.getcolors())
        return [(yollar[0], 1, "The pilot", ICERIDE)]

    monkeypatch.setattr(denetim, "kareleri_oku", vision)
    zamanlama = {"lines": [{"id": "hook", "text": "The pilot", "t0": 0, "t1": 0.1}]}
    assert denetim.bindirme_denetle(tmp_path, zamanlama, "en", tmp_path / "kirpim", final=video) == []
